import { NextResponse } from "next/server";
import { getAdminSessionStatus } from "@/lib/admin-auth";
import {
  getCustomerWalletSnapshot,
  issueCustomerVoucherByAdmin,
  listWelcomeCoupons,
  lookupCouponByCode,
  lookupStampCardByIdentifier,
  redeemCouponAtomic,
  stampCustomerCard,
  unredeemCouponByCode,
  voidCouponByCode,
} from "@/lib/coupon-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getAdminSessionStatus();
  if (!session.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim();
  const code = searchParams.get("code")?.trim();
  const stamp = searchParams.get("stamp")?.trim();
  const recordScan = searchParams.get("scan") !== "0";
  const staff = session.identity || "admin";

  if (query) {
    const upper = query.toUpperCase().replace(/\s+/g, "");
    const looksDirectStampOrUser =
      upper.startsWith("STAMP-") ||
      query.includes("@") ||
      query.startsWith("@");

    if (looksDirectStampOrUser) {
      const stampCard = await lookupStampCardByIdentifier(query);
      const wallet = stampCard
        ? await getCustomerWalletSnapshot(stampCard.normalizedEmail)
        : null;
      return NextResponse.json(
        {
          ok: Boolean(stampCard),
          coupon: null,
          stampCard,
          customerCoupons: wallet?.coupons ?? [],
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // Check if it matches an existing coupon without logging invalid prematurely
    const probeCoupon = await lookupCouponByCode(query);
    if (probeCoupon) {
      const [coupon, stampCard, wallet] = await Promise.all([
        recordScan
          ? lookupCouponByCode(query, { recordScanByStaff: staff })
          : Promise.resolve(probeCoupon),
        lookupStampCardByIdentifier(probeCoupon.normalizedEmail),
        getCustomerWalletSnapshot(probeCoupon.normalizedEmail),
      ]);
      return NextResponse.json(
        {
          ok: Boolean(coupon),
          coupon,
          stampCard,
          customerCoupons: wallet?.coupons ?? [],
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // If not explicit JBL- code, try customer username before logging an invalid scan
    if (!upper.startsWith("JBL-")) {
      const stampByUsername = await lookupStampCardByIdentifier(query);
      if (stampByUsername) {
        const wallet = await getCustomerWalletSnapshot(
          stampByUsername.normalizedEmail
        );
        return NextResponse.json(
          {
            ok: true,
            coupon: null,
            stampCard: stampByUsername,
            customerCoupons: wallet?.coupons ?? [],
          },
          { headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    // Otherwise fall through to record an invalid/fake code scan if scan logging enabled
    const coupon = recordScan
      ? await lookupCouponByCode(query, { recordScanByStaff: staff })
      : null;
    return NextResponse.json(
      { ok: false, coupon, stampCard: null, customerCoupons: [] },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  if (stamp) {
    const stampCard = await lookupStampCardByIdentifier(stamp);
    const wallet = stampCard
      ? await getCustomerWalletSnapshot(stampCard.normalizedEmail)
      : null;
    return NextResponse.json(
      {
        ok: Boolean(stampCard),
        stampCard,
        customerCoupons: wallet?.coupons ?? [],
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  if (code) {
    const [coupon, stampCard] = await Promise.all([
      lookupCouponByCode(
        code,
        recordScan ? { recordScanByStaff: staff } : undefined
      ),
      lookupStampCardByIdentifier(code),
    ]);
    const targetEmail = coupon?.normalizedEmail || stampCard?.normalizedEmail;
    const wallet = targetEmail
      ? await getCustomerWalletSnapshot(targetEmail)
      : null;
    return NextResponse.json(
      {
        ok: Boolean(coupon),
        coupon,
        stampCard,
        customerCoupons: wallet?.coupons ?? [],
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const snapshot = await listWelcomeCoupons(200);
  return NextResponse.json(snapshot, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const session = await getAdminSessionStatus();
  if (!session.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      action?: unknown;
      code?: unknown;
      identifier?: unknown;
      bypassCooldown?: unknown;
      email?: unknown;
      customerName?: unknown;
      campaignType?: unknown;
      offerTitleZh?: unknown;
      offerTitleEn?: unknown;
      discountLabelZh?: unknown;
      discountLabelEn?: unknown;
      validDays?: unknown;
      maxUses?: unknown;
    };

    const action = body.action;
    const code = typeof body.code === "string" ? body.code : "";
    const staff = session.identity || "admin";

    if (action === "redeem") {
      const result = await redeemCouponAtomic(code, staff);
      const stampCard = result.coupon
        ? await lookupStampCardByIdentifier(result.coupon.normalizedEmail)
        : null;
      return NextResponse.json(
        { ...result, stampCard },
        {
          status: result.ok ? 200 : 409,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    if (action === "unredeem") {
      const result = await unredeemCouponByCode(code, staff);
      return NextResponse.json(result, {
        status: result.ok ? 200 : 400,
        headers: { "Cache-Control": "no-store" },
      });
    }

    if (action === "void") {
      const result = await voidCouponByCode(code, staff);
      return NextResponse.json(result, {
        status: result.ok ? 200 : 400,
        headers: { "Cache-Control": "no-store" },
      });
    }

    if (action === "stamp_add" || action === "stamp_undo") {
      const identifier =
        typeof body.identifier === "string" ? body.identifier : code;
      const result = await stampCustomerCard({
        identifier,
        delta: action === "stamp_undo" ? -1 : 1,
        staffIdentity: staff,
        bypassCooldown: Boolean(body.bypassCooldown),
      });
      return NextResponse.json(result, {
        status: result.ok ? 200 : 409,
        headers: { "Cache-Control": "no-store" },
      });
    }

    if (action === "issue") {
      const result = await issueCustomerVoucherByAdmin({
        email: typeof body.email === "string" ? body.email : "",
        customerName:
          typeof body.customerName === "string" ? body.customerName : "",
        campaignType:
          typeof body.campaignType === "string" ? body.campaignType : "vip",
        offerTitleZh:
          typeof body.offerTitleZh === "string" ? body.offerTitleZh : "",
        offerTitleEn:
          typeof body.offerTitleEn === "string" ? body.offerTitleEn : "",
        discountLabelZh:
          typeof body.discountLabelZh === "string" ? body.discountLabelZh : "",
        discountLabelEn:
          typeof body.discountLabelEn === "string" ? body.discountLabelEn : "",
        validDays: Number(body.validDays) || 30,
        maxUses: Number(body.maxUses) || 1,
        staffIdentity: staff,
      });
      return NextResponse.json(result, {
        status: result.ok ? 201 : 400,
        headers: { "Cache-Control": "no-store" },
      });
    }

    return NextResponse.json(
      { ok: false, message: "无效的操作类型。" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, message: "请求格式错误。" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
