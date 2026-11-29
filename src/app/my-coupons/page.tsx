import type { Metadata } from "next";
import { CustomerWalletClient } from "@/components/CustomerWalletClient";
import {
  getCustomerWalletSnapshot,
  isGoogleOAuthConfigured,
} from "@/lib/coupon-service";
import { getCustomerWalletSession } from "@/lib/customer-wallet-auth";

export const metadata: Metadata = {
  title: "会员登录与我的优惠券 · My Coupons",
  description:
    "使用账号密码或 Google 登录煎饼刘（Jian Bing Liu），查看并管理你的专属优惠券与集点卡。",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function MyCouponsPage({
  searchParams,
}: {
  searchParams: Promise<{ auth_error?: string }>;
}) {
  const [session, googleOAuthAvailable, resolvedParams] = await Promise.all([
    getCustomerWalletSession(),
    isGoogleOAuthConfigured(),
    searchParams,
  ]);

  const initialWallet = session
    ? await getCustomerWalletSnapshot(session.normalizedEmail)
    : null;

  const authErrorParam =
    typeof resolvedParams.auth_error === "string"
      ? resolvedParams.auth_error.trim().slice(0, 64)
      : "";

  return (
    <CustomerWalletClient
      initialWallet={initialWallet}
      initialGoogleOAuthAvailable={googleOAuthAvailable}
      initialAuthErrorCode={authErrorParam}
    />
  );
}
