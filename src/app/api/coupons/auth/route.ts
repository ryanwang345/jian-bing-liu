import { headers } from "next/headers";
import { NextResponse } from "next/server";
import {
  authenticateCustomerAccount,
  isGoogleOAuthConfigured,
  registerCustomerAccount,
} from "@/lib/coupon-service";
import {
  createCustomerWalletToken,
  CUSTOMER_WALLET_COOKIE_NAME,
  CUSTOMER_WALLET_MAX_AGE_SEC,
  CUSTOMER_WALLET_SIGNED_OUT_COOKIE,
} from "@/lib/customer-wallet-auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const headerStore = await headers();
    const clientIp =
      headerStore.get("cf-connecting-ip")?.trim() ||
      headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      null;

    const body = (await request.json()) as {
      action?: unknown;
      identifier?: unknown;
      username?: unknown;
      email?: unknown;
      password?: unknown;
      customerName?: unknown;
      marketingOptIn?: unknown;
    };

    const action = typeof body.action === "string" ? body.action : "login";

    const authResult =
      action === "register"
        ? await registerCustomerAccount({
            username: typeof body.username === "string" ? body.username : "",
            email: typeof body.email === "string" ? body.email : "",
            password: typeof body.password === "string" ? body.password : "",
            customerName:
              typeof body.customerName === "string" ? body.customerName : "",
            marketingOptIn: Boolean(body.marketingOptIn),
            clientIp,
          })
        : await authenticateCustomerAccount({
            identifier:
              typeof body.identifier === "string"
                ? body.identifier
                : typeof body.email === "string"
                  ? body.email
                  : "",
            password: typeof body.password === "string" ? body.password : "",
            clientIp,
          });

    if (!authResult.ok) {
      return NextResponse.json(
        {
          ok: false,
          messageZh: authResult.messageZh,
          messageEn: authResult.messageEn,
        },
        {
          status: authResult.status,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    const token = await createCustomerWalletToken({
      email: authResult.wallet.email,
      normalizedEmail: authResult.wallet.normalizedEmail,
    });

    const googleOAuthAvailable = await isGoogleOAuthConfigured();
    const response = NextResponse.json(
      {
        ok: true,
        authenticated: true,
        googleOAuthAvailable,
        wallet: authResult.wallet,
      },
      { headers: { "Cache-Control": "no-store" } }
    );

    const isProd = process.env.NODE_ENV === "production";
    response.cookies.set(CUSTOMER_WALLET_COOKIE_NAME, token, {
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

export async function DELETE() {
  const response = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } }
  );
  const isProd = process.env.NODE_ENV === "production";
  response.cookies.set(CUSTOMER_WALLET_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: 0,
  });
  response.cookies.set(CUSTOMER_WALLET_SIGNED_OUT_COOKIE, "1", {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: CUSTOMER_WALLET_MAX_AGE_SEC,
  });
  return response;
}
