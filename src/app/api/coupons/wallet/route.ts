import { NextResponse } from "next/server";
import {
  getCustomerWalletSnapshot,
  isGoogleOAuthConfigured,
  updateCustomerWalletProfile,
} from "@/lib/coupon-service";
import { getCustomerWalletSession } from "@/lib/customer-wallet-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const [session, googleOAuthAvailable] = await Promise.all([
    getCustomerWalletSession(),
    isGoogleOAuthConfigured(),
  ]);

  if (session) {
    const wallet = await getCustomerWalletSnapshot(session.normalizedEmail);
    if (wallet) {
      return NextResponse.json(
        { ok: true, authenticated: true, googleOAuthAvailable, wallet },
        { headers: { "Cache-Control": "no-store" } }
      );
    }
  }

  return NextResponse.json(
    { ok: true, authenticated: false, googleOAuthAvailable, wallet: null },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PATCH(request: Request) {
  const session = await getCustomerWalletSession();

  if (!session) {
    return NextResponse.json(
      {
        ok: false,
        messageZh: "请先登录后再管理账户与优惠券。",
        messageEn: "Please sign in to manage your account.",
      },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const body = (await request.json()) as {
      username?: unknown;
      customerName?: unknown;
      marketingOptIn?: unknown;
      newPassword?: unknown;
    };

    const result = await updateCustomerWalletProfile(session.normalizedEmail, {
      username: typeof body.username === "string" ? body.username : undefined,
      customerName:
        typeof body.customerName === "string" ? body.customerName : undefined,
      marketingOptIn:
        typeof body.marketingOptIn === "boolean"
          ? body.marketingOptIn
          : undefined,
      newPassword:
        typeof body.newPassword === "string" ? body.newPassword : undefined,
    });

    if (!result.ok) {
      return NextResponse.json(result, {
        status: 400,
        headers: { "Cache-Control": "no-store" },
      });
    }

    return NextResponse.json(
      { ok: true, wallet: result.wallet },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        messageZh: "请求格式错误。",
        messageEn: "Invalid request payload.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
