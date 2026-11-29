import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  checkPasskeyAccountEligibility,
  deleteCustomerPasskey,
  findPasskeyRecord,
  getCustomerWalletSnapshot,
  normalizeCustomerEmail,
  recordPasskeyUsageAndLoadWallet,
  registerPasskeyCredentialForAccount,
} from "@/lib/coupon-service";
import {
  createCustomerWalletToken,
  createSignedJsonToken,
  CUSTOMER_WALLET_COOKIE_NAME,
  CUSTOMER_WALLET_MAX_AGE_SEC,
  CUSTOMER_WALLET_SIGNED_OUT_COOKIE,
  getCustomerWalletSession,
  normalizeCustomerUsername,
  PASSKEY_CHALLENGE_COOKIE,
  verifySignedJsonToken,
} from "@/lib/customer-wallet-auth";
import {
  deriveRpAndOrigins,
  generateWebAuthnChallenge,
  parseAndVerifyAttestation,
  verifyAssertionSignature,
  type PasskeyJwk,
} from "@/lib/passkey-webauthn";

export const dynamic = "force-dynamic";

interface SignedChallengePayload extends Record<string, unknown> {
  intent: "login" | "register";
  challenge: string;
  exp: number;
  email?: string;
  normalizedEmail?: string;
  username?: string;
  customerName?: string;
  marketingOptIn?: boolean;
}

function getClientIp(request: Request): string | null {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    null
  );
}

function detectDeviceLabel(userAgent: string | null): string {
  const ua = userAgent || "";
  if (/iPhone/i.test(ua)) return "iPhone Face ID / Touch ID";
  if (/iPad/i.test(ua)) return "iPad Passkey";
  if (/Android/i.test(ua)) return "Android Passkey";
  if (/Macintosh|Mac OS/i.test(ua)) return "Mac Touch ID";
  if (/Windows/i.test(ua)) return "Windows Hello";
  return "Passkey 设备";
}

function setWalletSessionCookies(
  response: NextResponse,
  walletToken: string,
  isProd: boolean
) {
  response.cookies.set(CUSTOMER_WALLET_COOKIE_NAME, walletToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: CUSTOMER_WALLET_MAX_AGE_SEC,
  });
  response.cookies.set(CUSTOMER_WALLET_SIGNED_OUT_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: 0,
  });
  response.cookies.set(PASSKEY_CHALLENGE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: 0,
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      step?: string;
      email?: string;
      username?: string;
      customerName?: string;
      marketingOptIn?: boolean;
      credential?: {
        id?: string;
        rawId?: string;
        transports?: string[];
        response?: {
          clientDataJSON?: string;
          attestationObject?: string;
          authenticatorData?: string;
          signature?: string;
        };
      };
    };

    const { rpId, allowedOrigins } = deriveRpAndOrigins(request);
    const isProd = process.env.NODE_ENV === "production";

    /* ── 1. Passkey Login: Generate Challenge ── */
    if (body.step === "login-options") {
      const challenge = generateWebAuthnChallenge();
      const signedChallenge = await createSignedJsonToken({
        intent: "login",
        challenge,
        exp: Math.floor(Date.now() / 1000) + 300,
      } satisfies SignedChallengePayload);

      const response = NextResponse.json(
        {
          ok: true,
          options: {
            challenge,
            rpId,
            timeout: 60000,
            userVerification: "preferred",
          },
        },
        { headers: { "Cache-Control": "no-store" } }
      );
      response.cookies.set(PASSKEY_CHALLENGE_COOKIE, signedChallenge, {
        httpOnly: true,
        sameSite: "lax",
        secure: isProd,
        path: "/",
        maxAge: 300,
      });
      return response;
    }

    /* ── 2. Passkey Login: Verify Assertion ── */
    if (body.step === "login-verify") {
      const cookieStore = await cookies();
      const rawCookie = cookieStore.get(PASSKEY_CHALLENGE_COOKIE)?.value;
      const challengeData = rawCookie
        ? await verifySignedJsonToken<SignedChallengePayload>(rawCookie)
        : null;

      if (!challengeData || challengeData.intent !== "login") {
        return NextResponse.json(
          {
            ok: false,
            messageZh: "验证请求已过期，请重新点击 Passkey 登录。",
            messageEn: "Passkey challenge expired. Please try again.",
          },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      const cred = body.credential;
      const credId = cred?.id || cred?.rawId;
      if (
        !credId ||
        !cred?.response?.clientDataJSON ||
        !cred.response.authenticatorData ||
        !cred.response.signature
      ) {
        return NextResponse.json(
          {
            ok: false,
            messageZh: "Passkey 凭证格式不完整。",
            messageEn: "Incomplete Passkey response.",
          },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      const record = await findPasskeyRecord(credId);
      if (!record) {
        return NextResponse.json(
          {
            ok: false,
            messageZh: "系统未找到这把通行密钥，请先注册或改用 Google / 密码登录。",
            messageEn:
              "Passkey not recognized. Please register first or sign in with Google/password.",
          },
          { status: 401, headers: { "Cache-Control": "no-store" } }
        );
      }

      let parsedJwk: PasskeyJwk;
      try {
        parsedJwk = JSON.parse(record.public_key_jwk) as PasskeyJwk;
      } catch {
        return NextResponse.json(
          {
            ok: false,
            messageZh: "密钥记录异常，请改用其他登录方式。",
            messageEn: "Corrupted key record.",
          },
          { status: 500, headers: { "Cache-Control": "no-store" } }
        );
      }

      let newCounter = record.counter;
      try {
        const verified = await verifyAssertionSignature({
          clientDataJSONB64: cred.response.clientDataJSON,
          authenticatorDataB64: cred.response.authenticatorData,
          signatureB64: cred.response.signature,
          expectedChallenge: challengeData.challenge,
          expectedRpId: rpId,
          allowedOrigins,
          storedPublicKeyJwk: parsedJwk,
          storedAlg: record.alg,
          storedCounter: record.counter,
        });
        newCounter = verified.newCounter;
      } catch {
        return NextResponse.json(
          {
            ok: false,
            messageZh: "Passkey 加密签名校验失败，请重试。",
            messageEn: "Passkey verification failed.",
          },
          { status: 401, headers: { "Cache-Control": "no-store" } }
        );
      }

      const wallet = await recordPasskeyUsageAndLoadWallet(credId, newCounter);
      if (!wallet) {
        return NextResponse.json(
          {
            ok: false,
            messageZh: "关联账号不存在。",
            messageEn: "Associated account not found.",
          },
          { status: 404, headers: { "Cache-Control": "no-store" } }
        );
      }

      const walletToken = await createCustomerWalletToken({
        email: wallet.email,
        normalizedEmail: wallet.normalizedEmail,
      });
      const response = NextResponse.json(
        { ok: true, authenticated: true, wallet },
        { headers: { "Cache-Control": "no-store" } }
      );
      setWalletSessionCookies(response, walletToken, isProd);
      return response;
    }

    /* ── 3. Passkey Registration: Generate Challenge (Existing Logged-In User OR Brand-New User) ── */
    if (body.step === "register-options") {
      const session = await getCustomerWalletSession();
      let targetEmail = "";
      let targetNormalized = "";
      let cleanUsername: string | undefined;
      let cleanName = "";
      let marketingOptIn = false;
      let existingExcludeIds: string[] = [];

      if (session) {
        const wallet = await getCustomerWalletSnapshot(session.normalizedEmail);
        if (!wallet) {
          return NextResponse.json(
            {
              ok: false,
              messageZh: "当前登录会话无效，请重新登录。",
              messageEn: "Invalid session.",
            },
            { status: 401, headers: { "Cache-Control": "no-store" } }
          );
        }
        targetEmail = wallet.email;
        targetNormalized = wallet.normalizedEmail;
        cleanName = wallet.customerName || wallet.username || wallet.email;
        existingExcludeIds = wallet.passkeys.map((p) => p.credentialId);
      } else {
        const parsedEmail = normalizeCustomerEmail(body.email ?? "");
        if (!parsedEmail) {
          return NextResponse.json(
            {
              ok: false,
              messageZh: "请先输入有效的个人电子邮箱（不支持临时邮箱）。",
              messageEn: "Please enter a valid email address first.",
            },
            { status: 400, headers: { "Cache-Control": "no-store" } }
          );
        }

        const rawUsername = (body.username ?? "").trim();
        if (rawUsername) {
          const parsedU = normalizeCustomerUsername(rawUsername);
          if (!parsedU) {
            return NextResponse.json(
              {
                ok: false,
                messageZh: "用户名需为 3-32 位字母、数字、点或下划线。",
                messageEn: "Invalid username format (3–32 chars).",
              },
              { status: 400, headers: { "Cache-Control": "no-store" } }
            );
          }
          cleanUsername = parsedU.username;
        }

        const eligibility = await checkPasskeyAccountEligibility({
          normalizedEmail: parsedEmail.normalized,
          normalizedUsername: cleanUsername?.toLowerCase(),
          clientIp: getClientIp(request),
        });
        if (!eligibility.ok) {
          return NextResponse.json(
            {
              ok: false,
              messageZh: eligibility.messageZh,
              messageEn: eligibility.messageEn,
            },
            { status: eligibility.status, headers: { "Cache-Control": "no-store" } }
          );
        }

        targetEmail = (body.email ?? "").trim().slice(0, 254);
        targetNormalized = parsedEmail.normalized;
        cleanName = (body.customerName ?? "").trim().slice(0, 80);
        marketingOptIn = Boolean(body.marketingOptIn);
      }

      const challenge = generateWebAuthnChallenge();
      const signedChallenge = await createSignedJsonToken({
        intent: "register",
        challenge,
        exp: Math.floor(Date.now() / 1000) + 300,
        email: targetEmail,
        normalizedEmail: targetNormalized,
        username: cleanUsername,
        customerName: cleanName,
        marketingOptIn,
      } satisfies SignedChallengePayload);

      const response = NextResponse.json(
        {
          ok: true,
          options: {
            challenge,
            rp: {
              name: "Jian Bing Liu · 煎饼刘",
              id: rpId,
            },
            user: {
              id: targetNormalized,
              name: targetEmail,
              displayName: cleanName || targetEmail,
            },
            pubKeyCredParams: [
              { type: "public-key", alg: -7 },
              { type: "public-key", alg: -257 },
            ],
            authenticatorSelection: {
              residentKey: "required",
              requireResidentKey: true,
              userVerification: "preferred",
            },
            excludeCredentials: existingExcludeIds.map((id) => ({
              type: "public-key",
              id,
            })),
            timeout: 60000,
            attestation: "none",
          },
        },
        { headers: { "Cache-Control": "no-store" } }
      );
      response.cookies.set(PASSKEY_CHALLENGE_COOKIE, signedChallenge, {
        httpOnly: true,
        sameSite: "lax",
        secure: isProd,
        path: "/",
        maxAge: 300,
      });
      return response;
    }

    /* ── 4. Passkey Registration: Verify Attestation & Persist ── */
    if (body.step === "register-verify") {
      const cookieStore = await cookies();
      const rawCookie = cookieStore.get(PASSKEY_CHALLENGE_COOKIE)?.value;
      const challengeData = rawCookie
        ? await verifySignedJsonToken<SignedChallengePayload>(rawCookie)
        : null;

      if (
        !challengeData ||
        challengeData.intent !== "register" ||
        !challengeData.normalizedEmail ||
        !challengeData.email
      ) {
        return NextResponse.json(
          {
            ok: false,
            messageZh: "Passkey 创建超时，请重新点击创建。",
            messageEn: "Passkey registration challenge expired.",
          },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      const cred = body.credential;
      if (
        !cred?.response?.clientDataJSON ||
        !cred.response.attestationObject
      ) {
        return NextResponse.json(
          {
            ok: false,
            messageZh: "浏览器未返回完整的 Passkey 注册凭证。",
            messageEn: "Incomplete Passkey attestation.",
          },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      let verifiedAtt;
      try {
        verifiedAtt = await parseAndVerifyAttestation({
          attestationObjectB64: cred.response.attestationObject,
          clientDataJSONB64: cred.response.clientDataJSON,
          expectedChallenge: challengeData.challenge,
          expectedRpId: rpId,
          allowedOrigins,
        });
      } catch {
        return NextResponse.json(
          {
            ok: false,
            messageZh: "通行密钥校验未通过，请确认在正规官网域名下操作。",
            messageEn: "Passkey attestation verification failed.",
          },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      const session = await getCustomerWalletSession();
      const result = await registerPasskeyCredentialForAccount({
        requireNewAccount: !session,
        email: challengeData.email,
        normalizedEmail: challengeData.normalizedEmail,
        username: challengeData.username,
        customerName: challengeData.customerName,
        marketingOptIn: Boolean(challengeData.marketingOptIn),
        credentialId: verifiedAtt.credentialId,
        publicKeyJwk: JSON.stringify(verifiedAtt.publicKeyJwk),
        alg: verifiedAtt.alg,
        counter: verifiedAtt.counter,
        transports: Array.isArray(cred.transports) ? cred.transports : [],
        deviceLabel: detectDeviceLabel(request.headers.get("user-agent")),
      });

      if (!result.ok) {
        return NextResponse.json(
          {
            ok: false,
            messageZh: result.messageZh,
            messageEn: result.messageEn,
          },
          { status: result.status, headers: { "Cache-Control": "no-store" } }
        );
      }

      const walletToken = await createCustomerWalletToken({
        email: result.wallet.email,
        normalizedEmail: result.wallet.normalizedEmail,
      });
      const response = NextResponse.json(
        { ok: true, authenticated: true, wallet: result.wallet },
        { status: 201, headers: { "Cache-Control": "no-store" } }
      );
      setWalletSessionCookies(response, walletToken, isProd);
      return response;
    }

    return NextResponse.json(
      {
        ok: false,
        messageZh: "不支持的 Passkey 请求。",
        messageEn: "Unsupported Passkey step.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        messageZh: "请求格式错误，请重试。",
        messageEn: "Invalid request payload.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function DELETE(request: Request) {
  const session = await getCustomerWalletSession();
  if (!session) {
    return NextResponse.json(
      { ok: false, messageZh: "请先登录。", messageEn: "Unauthorized." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const body = (await request.json()) as { credentialId?: string };
    const credentialId = body.credentialId?.trim() || "";
    if (!credentialId) {
      return NextResponse.json(
        {
          ok: false,
          messageZh: "缺少密钥 ID。",
          messageEn: "Missing credential ID.",
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const result = await deleteCustomerPasskey(
      session.normalizedEmail,
      credentialId
    );
    return NextResponse.json(result, {
      status: result.ok ? 200 : 400,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { ok: false, messageZh: "请求格式错误。", messageEn: "Invalid request." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
