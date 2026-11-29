import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { upsertCustomerGoogleAccount } from "@/lib/coupon-service";
import {
  createCustomerWalletToken,
  CUSTOMER_WALLET_COOKIE_NAME,
  CUSTOMER_WALLET_MAX_AGE_SEC,
  CUSTOMER_WALLET_SIGNED_OUT_COOKIE,
  GOOGLE_OAUTH_STATE_COOKIE,
  verifySignedJsonToken,
} from "@/lib/customer-wallet-auth";
import { getRuntimeEnv } from "@/lib/runtime-env";

export const dynamic = "force-dynamic";

function redirectWithError(origin: string, code: string) {
  const res = NextResponse.redirect(
    `${origin}/my-coupons?auth_error=${encodeURIComponent(code)}`
  );
  res.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const oauthErr = url.searchParams.get("error");
  if (oauthErr) {
    return redirectWithError(origin, "google_cancelled");
  }

  const code = url.searchParams.get("code")?.trim();
  const state = url.searchParams.get("state")?.trim();
  if (!code || !state) {
    return redirectWithError(origin, "google_invalid_callback");
  }

  const cookieStore = await cookies();
  const stateCookie = cookieStore.get(GOOGLE_OAUTH_STATE_COOKIE)?.value;
  const verifiedState = await verifySignedJsonToken<{
    state?: string;
    verifier?: string;
    redirectUri?: string;
  }>(stateCookie);

  if (
    !verifiedState ||
    verifiedState.state !== state ||
    !verifiedState.verifier ||
    !verifiedState.redirectUri
  ) {
    return redirectWithError(origin, "google_state_mismatch");
  }

  const [clientId, clientSecret] = await Promise.all([
    getRuntimeEnv("GOOGLE_CLIENT_ID"),
    getRuntimeEnv("GOOGLE_CLIENT_SECRET"),
  ]);
  if (!clientId || !clientSecret) {
    return redirectWithError(origin, "google_not_configured");
  }

  try {
    const tokenBody = new URLSearchParams();
    tokenBody.set("code", code);
    tokenBody.set("client_id", clientId);
    tokenBody.set("client_secret", clientSecret);
    tokenBody.set("redirect_uri", verifiedState.redirectUri);
    tokenBody.set("grant_type", "authorization_code");
    tokenBody.set("code_verifier", verifiedState.verifier);

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: tokenBody,
      signal: AbortSignal.timeout(6000),
    });

    if (!tokenRes.ok) {
      return redirectWithError(origin, "google_token_failed");
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return redirectWithError(origin, "google_token_failed");
    }

    const userRes = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
        signal: AbortSignal.timeout(5000),
      }
    );

    if (!userRes.ok) {
      return redirectWithError(origin, "google_userinfo_failed");
    }

    const profile = (await userRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    if (!profile.sub || !profile.email) {
      return redirectWithError(origin, "google_userinfo_failed");
    }

    const linked = await upsertCustomerGoogleAccount({
      googleSub: profile.sub,
      email: profile.email,
      emailVerified: Boolean(profile.email_verified),
      customerName: profile.name ?? "",
    });

    if (!linked.ok) {
      return redirectWithError(origin, "google_email_rejected");
    }

    const sessionToken = await createCustomerWalletToken({
      email: linked.wallet.email,
      normalizedEmail: linked.wallet.normalizedEmail,
    });

    const isProd = process.env.NODE_ENV === "production";
    const response = NextResponse.redirect(`${origin}/my-coupons`);
    response.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: isProd,
      path: "/",
      maxAge: 0,
    });
    response.cookies.set(CUSTOMER_WALLET_COOKIE_NAME, sessionToken, {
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

    return response;
  } catch {
    return redirectWithError(origin, "google_network_error");
  }
}
