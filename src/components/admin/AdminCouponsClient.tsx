"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import jsQR from "jsqr";
import {
  AlertTriangle,
  Ban,
  BookOpen,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  Eraser,
  Gift,
  Loader2,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings2,
  Sparkles,
  Stamp,
  Ticket,
  User,
  X,
  XCircle,
} from "lucide-react";
import type {
  LoyaltyStampCardConfig,
  SiteContentConfig,
  StorePromoRuleItem,
  StorePromotionsConfig,
  WelcomeCouponConfig,
} from "@/data/site-content";
import type {
  CouponActivityLogRecord,
  CouponEffectiveStatus,
  CouponStatsSummary,
  StampActivityLogRecord,
  StampCardRecord,
  WelcomeCouponRecord,
} from "@/lib/coupon-service";

interface AdminCouponsClientProps {
  writable: boolean;
  initialCoupons: WelcomeCouponRecord[];
  initialStats: CouponStatsSummary;
  initialLogs: CouponActivityLogRecord[];
  initialStampCards: StampCardRecord[];
  initialStampLogs: StampActivityLogRecord[];
  initialLookup: WelcomeCouponRecord | null;
  initialStampLookup: StampCardRecord | null;
  initialQueryCode: string;
  initialSiteContent: SiteContentConfig;
}

type WorkspaceMode = "counter" | "records" | "manage";
type RecordsTab = "active" | "stamps" | "used" | "logs";

const STATUS_BADGE: Record<
  CouponEffectiveStatus,
  { label: string; className: string }
> = {
  active: {
    label: "🟢 可用（未核销）",
    className: "bg-[#d1f7c4] text-[#135e18]",
  },
  redeemed: {
    label: "⚪ 已用过",
    className: "bg-[#e5e7eb] text-[#374151]",
  },
  expired: {
    label: "🟠 已过期",
    className: "bg-[#ffebc4] text-[#8a5000]",
  },
  void: {
    label: "⛔ 已作废",
    className: "bg-[#fed3d1] text-[#8e1f0b]",
  },
};

const LOG_EVENT_BADGE: Record<
  string,
  { label: string; className: string }
> = {
  redeemed: {
    label: "✅ 确认减免",
    className: "bg-[#d1f7c4] text-[#135e18]",
  },
  scanned_valid: {
    label: "🟢 扫码验真",
    className: "bg-[#e3fcef] text-[#0f5132]",
  },
  scanned_used: {
    label: "🔴 拦截重复",
    className: "bg-[#fee2e2] text-[#991b1b]",
  },
  scanned_expired: {
    label: "🟠 拦截过期",
    className: "bg-[#ffebc4] text-[#8a5000]",
  },
  scanned_void: {
    label: "⛔ 拦截作废",
    className: "bg-[#fee2e2] text-[#991b1b]",
  },
  scanned_invalid: {
    label: "⛔ 拦截错码",
    className: "bg-[#fee2e2] text-[#991b1b]",
  },
  issued: {
    label: "🎟️ 顾客领券",
    className: "bg-[#e0f2fe] text-[#075985]",
  },
  admin_issued: {
    label: "🎁 店长发券",
    className: "bg-[#f3e8ff] text-[#6b21a8]",
  },
  unredeemed: {
    label: "↩️ 退回核销",
    className: "bg-[#f3f4f6] text-[#374151]",
  },
  voided: {
    label: "🚫 手动作废",
    className: "bg-[#fed3d1] text-[#8e1f0b]",
  },
};

const QUICK_VOUCHER_TEMPLATES = [
  {
    id: "vip2",
    label: "🧧 熟客满£10减£2",
    titleZh: "熟客专属回馈券",
    titleEn: "VIP Loyalty Voucher",
    discountZh: "满 £10 减 £2",
    discountEn: "£2 OFF (£10+ order)",
    validDays: 30,
  },
  {
    id: "free_bing",
    label: "🥞 免费招牌煎饼券",
    titleZh: "店主心意免费煎饼券",
    titleEn: "Complimentary Jian Bing",
    discountZh: "免费任选招牌煎饼 1 份",
    discountEn: "1 Free Signature Jian Bing",
    validDays: 45,
  },
  {
    id: "free_drink",
    label: "🥤 免费豆浆/柠檬茶",
    titleZh: "老客赠饮兑换券",
    titleEn: "Free House Drink Voucher",
    discountZh: "免费豆浆 / 柠檬茶 1 杯",
    discountEn: "1 Free Soya Milk or Lemon Tea",
    validDays: 45,
  },
] as const;

function extractCouponCodeFromScan(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      const parsed = new URL(trimmed);
      const fromStamp = parsed.searchParams.get("stamp")?.trim();
      if (fromStamp) return fromStamp.toUpperCase();
      const fromParam = parsed.searchParams.get("code")?.trim();
      if (fromParam) return fromParam.toUpperCase();
    }
  } catch {
    // Fall through to regex match
  }
  const stampMatch = trimmed.toUpperCase().match(/\bSTAMP-[A-Z0-9]{4,12}\b/);
  if (stampMatch) return stampMatch[0];
  const match = trimmed.toUpperCase().match(/\bJBL-[A-Z0-9]{4,12}\b/);
  if (match) return match[0];
  return trimmed;
}

function getRemainingDays(expiresAt: string): number {
  const iso = expiresAt.includes("T")
    ? expiresAt
    : `${expiresAt.replace(" ", "T")}Z`;
  const diff = Date.parse(iso) - Date.now();
  return Math.max(0, Math.ceil(diff / (24 * 60 * 60 * 1000)));
}

function formatShortTime(raw: string | null | undefined): string {
  if (!raw) return "—";
  return raw.replace("T", " ").slice(0, 16);
}

export function AdminCouponsClient({
  writable,
  initialCoupons,
  initialStats,
  initialLogs,
  initialStampCards,
  initialStampLogs,
  initialLookup,
  initialStampLookup,
  initialQueryCode,
  initialSiteContent,
}: AdminCouponsClientProps) {
  // Primary 3-mode workspace (counter is default & zero-clutter for Mom)
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>("counter");
  const [showGuide, setShowGuide] = useState(true);

  const [coupons, setCoupons] = useState<WelcomeCouponRecord[]>(initialCoupons);
  const [stats, setStats] = useState<CouponStatsSummary>(initialStats);
  const [logs, setLogs] = useState<CouponActivityLogRecord[]>(initialLogs);
  const [stampCards, setStampCards] =
    useState<StampCardRecord[]>(initialStampCards);
  const [stampLogs, setStampLogs] =
    useState<StampActivityLogRecord[]>(initialStampLogs);

  // Active customer state on the Counter workspace
  const [codeInput, setCodeInput] = useState(initialQueryCode);
  const [selectedCoupon, setSelectedCoupon] =
    useState<WelcomeCouponRecord | null>(initialLookup);
  const [selectedStampCard, setSelectedStampCard] =
    useState<StampCardRecord | null>(initialStampLookup);
  const [lookedUpCustomerCoupons, setLookedUpCustomerCoupons] = useState<
    WelcomeCouponRecord[]
  >([]);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(
    initialQueryCode && !initialLookup && !initialStampLookup
      ? initialQueryCode
      : null
  );
  const [justRedeemedCode, setJustRedeemedCode] = useState<string | null>(null);
  const [stampRewardNotice, setStampRewardNotice] = useState<{
    message: string;
    rewardCode?: string | null;
  } | null>(null);
  const [showStampForceConfirm, setShowStampForceConfirm] = useState(false);

  // Loading states
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [isStamping, setIsStamping] = useState(false);
  const [isRefreshingList, setIsRefreshingList] = useState(false);

  // Camera scanner state
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const statusCardRef = useRef<HTMLDivElement | null>(null);

  // Records tab states
  const [recordsTab, setRecordsTab] = useState<RecordsTab>("active");
  const [searchFilter, setSearchFilter] = useState("");

  // Manage tab: manual VIP issuance form
  const [issueEmail, setIssueEmail] = useState("");
  const [issueName, setIssueName] = useState("");
  const [issueTitleZh, setIssueTitleZh] = useState("熟客专属回馈券");
  const [issueTitleEn, setIssueTitleEn] = useState("VIP Loyalty Voucher");
  const [issueDiscountZh, setIssueDiscountZh] = useState("满 £10 减 £2");
  const [issueDiscountEn, setIssueDiscountEn] = useState("£2 OFF (£10+ order)");
  const [issueValidDays, setIssueValidDays] = useState(30);
  const [isIssuing, setIsIssuing] = useState(false);

  // Manage tab: campaign config state
  const [siteContent, setSiteContent] = useState(initialSiteContent);
  const [couponConfig, setCouponConfig] = useState<WelcomeCouponConfig>(() =>
    structuredClone(initialSiteContent.welcomeCoupon)
  );
  const [stampConfig, setStampConfig] = useState<LoyaltyStampCardConfig>(() =>
    structuredClone(initialSiteContent.loyaltyStampCard)
  );
  const [promosConfig, setPromosConfig] = useState<StorePromotionsConfig>(() =>
    structuredClone(initialSiteContent.storePromos)
  );
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const hasResultOnCounter = Boolean(
    selectedCoupon || selectedStampCard || notFoundCode
  );

  // Combine server-returned customer coupons + local coupons snapshot for the current customer
  const activeCustomerVouchers = useMemo(() => {
    const emailKey =
      selectedCoupon?.normalizedEmail ||
      selectedStampCard?.normalizedEmail ||
      null;
    if (!emailKey) return [];
    const merged = new Map<string, WelcomeCouponRecord>();
    for (const c of coupons) {
      if (c.normalizedEmail === emailKey) merged.set(c.couponCode, c);
    }
    for (const c of lookedUpCustomerCoupons) {
      if (c.normalizedEmail === emailKey) merged.set(c.couponCode, c);
    }
    return Array.from(merged.values()).filter(
      (c) =>
        c.effectiveStatus === "active" &&
        c.couponCode !== selectedCoupon?.couponCode
    );
  }, [coupons, lookedUpCustomerCoupons, selectedCoupon, selectedStampCard]);

  const recentActiveCoupons = useMemo(
    () => coupons.filter((c) => c.effectiveStatus === "active"),
    [coupons]
  );

  const handleClearCounter = () => {
    setCodeInput("");
    setSelectedCoupon(null);
    setSelectedStampCard(null);
    setLookedUpCustomerCoupons([]);
    setNotFoundCode(null);
    setJustRedeemedCode(null);
    setStampRewardNotice(null);
    setShowStampForceConfirm(false);
    setFeedback(null);
  };

  const refreshAll = async (focusCode?: string, showSpinner = false) => {
    if (showSpinner) setIsRefreshingList(true);
    try {
      const res = await fetch("/api/admin/coupons", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        coupons: WelcomeCouponRecord[];
        stats: CouponStatsSummary;
        logs?: CouponActivityLogRecord[];
        stampCards?: StampCardRecord[];
        stampLogs?: StampActivityLogRecord[];
      };
      setCoupons(data.coupons);
      setStats(data.stats);
      if (Array.isArray(data.logs)) setLogs(data.logs);
      if (Array.isArray(data.stampCards)) {
        setStampCards(data.stampCards);
        if (selectedStampCard) {
          const updatedCard = data.stampCards.find(
            (sc) => sc.cardCode === selectedStampCard.cardCode
          );
          if (updatedCard) setSelectedStampCard(updatedCard);
        }
      }
      if (Array.isArray(data.stampLogs)) setStampLogs(data.stampLogs);
      if (focusCode) {
        const updated = data.coupons.find((c) => c.couponCode === focusCode);
        if (updated) setSelectedCoupon(updated);
      }
    } finally {
      if (showSpinner) setIsRefreshingList(false);
    }
  };

  const handleLookup = async (
    event?: React.FormEvent,
    overrideQuery?: string
  ) => {
    event?.preventDefault();
    const rawTrimmed = (overrideQuery ?? codeInput).trim();
    if (!rawTrimmed) return;

    setWorkspaceMode("counter");
    setIsLookingUp(true);
    setFeedback(null);
    setNotFoundCode(null);
    setJustRedeemedCode(null);
    setStampRewardNotice(null);
    setShowStampForceConfirm(false);
    setCodeInput(rawTrimmed);

    try {
      const res = await fetch(
        `/api/admin/coupons?q=${encodeURIComponent(rawTrimmed)}&scan=1`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        coupon?: WelcomeCouponRecord | null;
        stampCard?: StampCardRecord | null;
        customerCoupons?: WelcomeCouponRecord[];
      };

      const foundCustomerCoupons = Array.isArray(data.customerCoupons)
        ? data.customerCoupons
        : [];
      setLookedUpCustomerCoupons(foundCustomerCoupons);

      if (!data.coupon && !data.stampCard) {
        setSelectedCoupon(null);
        setSelectedStampCard(null);
        setNotFoundCode(rawTrimmed.toUpperCase());
      } else {
        // If looked up by Stamp Card / Email / Username and they have 1 active coupon, auto-surface it!
        const fallbackActive =
          foundCustomerCoupons.find((c) => c.effectiveStatus === "active") ??
          foundCustomerCoupons[0] ??
          null;
        setSelectedCoupon(data.coupon ?? fallbackActive);
        setSelectedStampCard(data.stampCard ?? null);
      }

      await refreshAll();
      window.setTimeout(() => {
        statusCardRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      }, 60);
    } catch {
      setFeedback({ type: "error", text: "网络查询失败，请重试。" });
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleStamp = async (
    identifier: string,
    action: "stamp_add" | "stamp_undo",
    bypassCooldown = false
  ) => {
    if (
      action === "stamp_undo" &&
      !window.confirm("确定要撤回刚刚给这位顾客盖的 1 个章吗？")
    ) {
      return;
    }

    setIsStamping(true);
    setFeedback(null);
    setStampRewardNotice(null);
    setShowStampForceConfirm(false);

    try {
      const res = await fetch("/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          identifier,
          bypassCooldown,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        stampCard?: StampCardRecord;
        unlockedReward?: WelcomeCouponRecord | null;
        message?: string;
      };

      if (data.stampCard) {
        setSelectedStampCard(data.stampCard);
      }

      if (!res.ok || !data.ok) {
        if (data.message?.includes("8 秒内")) {
          setShowStampForceConfirm(true);
        }
        setFeedback({
          type: "error",
          text: data.message || "盖章操作失败。",
        });
        await refreshAll();
        return;
      }

      try {
        navigator.vibrate?.(data.unlockedReward ? [60, 40, 100] : 70);
      } catch {
        // Ignore vibration unsupported
      }

      setStampRewardNotice({
        message: data.message || "🟥 盖章成功！已给顾客加 1 个章。",
        rewardCode: data.unlockedReward?.couponCode ?? null,
      });
      await refreshAll();
    } catch {
      setFeedback({ type: "error", text: "网络错误，请重试。" });
    } finally {
      setIsStamping(false);
    }
  };

  // Universal in-page QR camera scanner (jsQR canvas decoder + BarcodeDetector fast path)
  useEffect(() => {
    if (!scannerOpen) return;
    let stream: MediaStream | null = null;
    let timerId = 0;
    let stopped = false;

    const startCamera = async () => {
      setScannerError(null);

      if (!navigator.mediaDevices?.getUserMedia) {
        setScannerError(
          "当前网页未开启摄像头权限。您也可以直接用手机自带「相机」扫描顾客二维码，一样会跳回本页面！"
        );
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });

        const BarcodeDetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts: { formats: string[] }) => {
              detect: (
                source: HTMLVideoElement
              ) => Promise<Array<{ rawValue?: string }>>;
            };
          }
        ).BarcodeDetector;
        const nativeDetector = BarcodeDetectorCtor
          ? new BarcodeDetectorCtor({ formats: ["qr_code"] })
          : null;

        const onDetected = (rawValue: string) => {
          const parsedCode = extractCouponCodeFromScan(rawValue);
          if (!parsedCode) return false;
          stopped = true;
          try {
            navigator.vibrate?.(80);
          } catch {
            // Ignore
          }
          setScannerOpen(false);
          void handleLookup(undefined, parsedCode);
          return true;
        };

        const scanFrame = async () => {
          if (stopped) return;
          const video = videoRef.current;
          if (
            video &&
            video.readyState >= 2 &&
            video.videoWidth > 0 &&
            video.videoHeight > 0
          ) {
            if (nativeDetector) {
              try {
                const hits = await nativeDetector.detect(video);
                if (hits[0]?.rawValue && onDetected(hits[0].rawValue)) {
                  return;
                }
              } catch {
                // Fall through to jsQR
              }
            }

            if (ctx) {
              try {
                const scale = Math.min(1, 640 / video.videoWidth);
                canvas.width = Math.max(1, Math.floor(video.videoWidth * scale));
                canvas.height = Math.max(
                  1,
                  Math.floor(video.videoHeight * scale)
                );
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                const imgData = ctx.getImageData(
                  0,
                  0,
                  canvas.width,
                  canvas.height
                );
                const qr = jsQR(imgData.data, imgData.width, imgData.height, {
                  inversionAttempts: "dontInvert",
                });
                if (qr?.data && onDetected(qr.data)) {
                  return;
                }
              } catch {
                // Ignore frame error
              }
            }
          }

          if (!stopped) {
            timerId = window.setTimeout(() => void scanFrame(), 90);
          }
        };

        timerId = window.setTimeout(() => void scanFrame(), 120);
      } catch {
        setScannerError(
          "请点击浏览器上方「允许使用摄像头」，或直接用手机自带「相机 App」对着二维码一扫就能打开。"
        );
      }
    };

    void startCamera();

    return () => {
      stopped = true;
      if (timerId) window.clearTimeout(timerId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scannerOpen]);

  const handleAction = async (
    code: string,
    action: "redeem" | "unredeem" | "void"
  ) => {
    if (
      action === "void" &&
      !window.confirm(`确定要作废券码 ${code} 吗？作废后这张券就不能再用了。`)
    ) {
      return;
    }
    if (
      action === "unredeem" &&
      !window.confirm(
        `确定要撤销对 ${code} 的核销，把它恢复成「还没用过」吗？`
      )
    ) {
      return;
    }

    setIsRedeeming(true);
    setFeedback(null);
    setNotFoundCode(null);
    try {
      const res = await fetch("/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, code }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        coupon?: WelcomeCouponRecord;
        stampCard?: StampCardRecord | null;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        if (data.coupon) setSelectedCoupon(data.coupon);
        setFeedback({
          type: "error",
          text: data.message || "操作失败，请检查优惠券状态。",
        });
        await refreshAll(code);
        return;
      }

      if (data.coupon) setSelectedCoupon(data.coupon);
      if (data.stampCard) setSelectedStampCard(data.stampCard);

      if (action === "redeem") {
        setJustRedeemedCode(code);
        try {
          navigator.vibrate?.([60, 40, 80]);
        } catch {
          // Ignore
        }
      } else {
        setJustRedeemedCode(null);
      }

      setFeedback({
        type: "success",
        text:
          action === "redeem"
            ? `✅ 已确认减免！券码 ${code} 已自动锁死为「已使用过」。`
            : data.message || `操作成功（${code}）。`,
      });
      await refreshAll(code);
    } catch {
      setFeedback({ type: "error", text: "网络错误，请重试。" });
    } finally {
      setIsRedeeming(false);
    }
  };

  const handleApplyTemplate = (
    tpl: (typeof QUICK_VOUCHER_TEMPLATES)[number]
  ) => {
    setIssueTitleZh(tpl.titleZh);
    setIssueTitleEn(tpl.titleEn);
    setIssueDiscountZh(tpl.discountZh);
    setIssueDiscountEn(tpl.discountEn);
    setIssueValidDays(tpl.validDays);
  };

  const handleIssueVoucher = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsIssuing(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "issue",
          email: issueEmail.trim(),
          customerName: issueName.trim(),
          campaignType: "vip",
          offerTitleZh: issueTitleZh.trim(),
          offerTitleEn: issueTitleEn.trim(),
          discountLabelZh: issueDiscountZh.trim(),
          discountLabelEn: issueDiscountEn.trim(),
          validDays: issueValidDays,
          maxUses: 1,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        coupon?: WelcomeCouponRecord;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setFeedback({
          type: "error",
          text: data.message || "派发失败，请检查邮箱格式。",
        });
        return;
      }
      setIssueEmail("");
      setIssueName("");
      setFeedback({
        type: "success",
        text:
          data.message ||
          `✅ 已发券成功（券码 ${data.coupon?.couponCode ?? ""}），已存入顾客卡包！`,
      });
      await refreshAll();
    } catch {
      setFeedback({ type: "error", text: "网络错误，请重试。" });
    } finally {
      setIsIssuing(false);
    }
  };

  const handleExportOptInCsv = () => {
    const optedIn = coupons.filter((c) => c.marketingOptIn);
    const header =
      "email,customer_name,coupon_code,status,created_at,redeemed_at\n";
    const rows = optedIn
      .map((c) =>
        [
          c.email,
          c.customerName,
          c.couponCode,
          c.effectiveStatus,
          c.createdAt,
          c.redeemedAt ?? "",
        ]
          .map((field) => `"${String(field).replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\n");

    const blob = new Blob([`\uFEFF${header}${rows}`], {
      type: "text/csv;charset-utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `jianbingliu-subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveConfig = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSavingConfig(true);
    setFeedback(null);
    try {
      const nextContent: SiteContentConfig = {
        ...siteContent,
        welcomeCoupon: couponConfig,
        loyaltyStampCard: stampConfig,
        storePromos: promosConfig,
      };
      const res = await fetch("/api/admin/site-content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: nextContent }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        content?: SiteContentConfig;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.content) {
        throw new Error(data.error || "保存失败");
      }
      setSiteContent(data.content);
      setCouponConfig(structuredClone(data.content.welcomeCoupon));
      setStampConfig(structuredClone(data.content.loyaltyStampCard));
      setPromosConfig(structuredClone(data.content.storePromos));
      setFeedback({
        type: "success",
        text: "✅ 活动规则已保存并立刻在官网生效！",
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text: error instanceof Error ? error.message : "保存失败，请重试。",
      });
    } finally {
      setIsSavingConfig(false);
    }
  };

  const filteredRecordsCoupons = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return coupons.filter((item) => {
      if (recordsTab === "active" && item.effectiveStatus !== "active") {
        return false;
      }
      if (
        recordsTab === "used" &&
        item.effectiveStatus !== "redeemed" &&
        item.effectiveStatus !== "expired" &&
        item.effectiveStatus !== "void"
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.couponCode.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.customerName.toLowerCase().includes(q)
      );
    });
  }, [coupons, recordsTab, searchFilter]);

  const filteredStampCards = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    if (!q) return stampCards;
    return stampCards.filter(
      (sc) =>
        sc.cardCode.toLowerCase().includes(q) ||
        sc.email.toLowerCase().includes(q) ||
        sc.customerName.toLowerCase().includes(q)
    );
  }, [stampCards, searchFilter]);

  const optInCount = useMemo(
    () => coupons.filter((c) => c.marketingOptIn).length,
    [coupons]
  );

  // Next stamp milestone hint for Mom
  const nextMilestoneHint = useMemo(() => {
    if (!selectedStampCard) return null;
    const nextTarget = stampConfig.milestones.find(
      (m) => m.slot > selectedStampCard.cycleStamps
    );
    if (!nextTarget) return null;
    const remaining = nextTarget.slot - selectedStampCard.cycleStamps;
    if (remaining === 1) {
      return `✨ 再盖 1 个章就满第 ${nextTarget.slot} 格，系统会自动送顾客「${nextTarget.discountLabelZh}」！`;
    }
    return `再盖 ${remaining} 个章可解锁「${nextTarget.discountLabelZh}」`;
  }, [selectedStampCard, stampConfig.milestones]);

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-16">
      {/* ── Top Title & Quick Refresh ── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-[#1a1a1a] sm:text-2xl">
            煎饼刘 · 柜台收银扫码台
          </h1>
          <p className="mt-0.5 text-xs text-[#616161] sm:text-sm">
            界面已为您简化为 3 个板块：平时只看第 1 项「扫码核销与盖章」就够了。
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshAll(selectedCoupon?.couponCode, true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#d4d4d4] bg-white px-4 py-2.5 text-xs font-extrabold text-[#1a1a1a] shadow-2xs hover:bg-[#f5f5f5]"
        >
          <RefreshCw
            className={`h-4 w-4 ${isRefreshingList ? "animate-spin" : ""}`}
          />
          刷新数据
        </button>
      </div>

      {!writable && (
        <p
          role="status"
          className="rounded-xl border border-[#ffd6a4] bg-[#fff5ea] p-3.5 text-xs font-medium text-[#8a5000]"
        >
          当前未检测到 Cloudflare D1 数据库绑定，请先连接 D1 数据库后再使用核销功能。
        </p>
      )}

      {/* ── Simple 3-Mode Top Workspace Tabs ── */}
      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[#e3e3e3] bg-white p-1.5 shadow-2xs">
        <button
          type="button"
          onClick={() => setWorkspaceMode("counter")}
          className={`flex min-h-[50px] items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-black transition-all sm:text-sm ${
            workspaceMode === "counter"
              ? "bg-[#b8251c] text-white shadow-sm"
              : "text-[#4b5563] hover:bg-[#f3f4f6]"
          }`}
        >
          <Camera className="h-4 w-4 shrink-0" />
          <span>1. 扫码核销/盖章</span>
        </button>

        <button
          type="button"
          onClick={() => setWorkspaceMode("records")}
          className={`flex min-h-[50px] items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-black transition-all sm:text-sm ${
            workspaceMode === "records"
              ? "bg-[#1a1a1a] text-white shadow-sm"
              : "text-[#4b5563] hover:bg-[#f3f4f6]"
          }`}
        >
          <ClipboardList className="h-4 w-4 shrink-0" />
          <span>2. 顾客券单账本</span>
          {stats.active > 0 && (
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                workspaceMode === "records"
                  ? "bg-[#f0c26e] text-[#1a1a1a]"
                  : "bg-[#d1f7c4] text-[#135e18]"
              }`}
            >
              {stats.active}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setWorkspaceMode("manage")}
          className={`flex min-h-[50px] items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-black transition-all sm:text-sm ${
            workspaceMode === "manage"
              ? "bg-[#1a1a1a] text-white shadow-sm"
              : "text-[#4b5563] hover:bg-[#f3f4f6]"
          }`}
        >
          <Settings2 className="h-4 w-4 shrink-0" />
          <span>3. 发券与规则设置</span>
        </button>
      </div>

      {/* Global Toast / Feedback Alert */}
      {feedback && !justRedeemedCode && (
        <div
          role="status"
          className={`rounded-2xl border-2 px-4 py-3.5 text-sm font-bold ${
            feedback.type === "success"
              ? "border-[#15803d] bg-[#f0fdf4] text-[#14532d]"
              : "border-[#dc2626] bg-[#fef2f2] text-[#991b1b]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* ═════════════════════ MODE 1: MOM'S COUNTER SCREEN ═════════════════════ */}
      {workspaceMode === "counter" && (
        <div className="space-y-5">
          {/* 3-Step Visual Cheat Sheet */}
          <div className="rounded-2xl border border-[#e6d2ae] bg-[#fbf6ec] px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#78350f] sm:text-sm">
                <BookOpen className="h-4 w-4 shrink-0 text-[#b8251c]" />
                <span>柜台 3 步操作口诀（看一眼就会）</span>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide((v) => !v)}
                className="text-xs font-bold text-[#b8251c] underline underline-offset-2"
              >
                {showGuide ? "收起提示" : "看操作步骤"}
              </button>
            </div>

            {showGuide && (
              <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
                <div className="rounded-xl bg-white p-3 text-xs leading-relaxed shadow-2xs">
                  <span className="inline-block rounded-md bg-[#fee2e2] px-2 py-0.5 font-black text-[#b8251c]">
                    第 1 步 · 扫一扫
                  </span>
                  <p className="mt-1 font-semibold text-[#1a1a1a]">
                    点下方大红按钮扫顾客二维码（不会扫就输 6 位券码或对方邮箱/用户名）。
                  </p>
                </div>
                <div className="rounded-xl bg-white p-3 text-xs leading-relaxed shadow-2xs">
                  <span className="inline-block rounded-md bg-[#d1f7c4] px-2 py-0.5 font-black text-[#135e18]">
                    第 2 步 · 看颜色
                  </span>
                  <p className="mt-1 font-semibold text-[#1a1a1a]">
                    🟢 <strong>绿牌</strong> 才给减钱并点大绿钮确认！🔴{" "}
                    <strong>红牌 / 🟠 橙牌</strong> 说明用过或过期，不要减！
                  </p>
                </div>
                <div className="rounded-xl bg-white p-3 text-xs leading-relaxed shadow-2xs">
                  <span className="inline-block rounded-md bg-[#fef3c7] px-2 py-0.5 font-black text-[#92400e]">
                    第 3 步 · 盖 1 章
                  </span>
                  <p className="mt-1 font-semibold text-[#1a1a1a]">
                    顾客消费满 £{stampConfig.minSpendPounds}，顺手点大红钮{" "}
                    <strong>「盖 1 个章」</strong>，完成后点「换下一位顾客」。
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Primary Scanner + Manual Lookup Card */}
          <div className="rounded-2xl border-2 border-[#e3e3e3] bg-white p-4 shadow-xs sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => setScannerOpen((prev) => !prev)}
                className={`flex min-h-[66px] flex-1 items-center justify-center gap-3 rounded-2xl px-6 py-4 text-lg font-black text-white shadow-md transition-all active:scale-[0.99] sm:text-xl ${
                  scannerOpen
                    ? "bg-[#374151] hover:bg-[#1f2937]"
                    : "bg-[#b8251c] hover:bg-[#991b14]"
                }`}
              >
                {scannerOpen ? (
                  <>
                    <X className="h-7 w-7" />
                    点这里关掉相机
                  </>
                ) : (
                  <>
                    <Camera className="h-7 w-7" />
                    点这里打开相机 · 扫顾客二维码
                  </>
                )}
              </button>

              {hasResultOnCounter && (
                <button
                  type="button"
                  onClick={handleClearCounter}
                  className="inline-flex min-h-[66px] items-center justify-center gap-2 rounded-2xl border-2 border-[#1a1a1a] bg-[#fafafa] px-5 py-3 text-sm font-black text-[#1a1a1a] hover:bg-[#efefef] sm:text-base"
                >
                  <Eraser className="h-5 w-5" />
                  清空 · 换下一位顾客
                </button>
              )}
            </div>

            {scannerOpen && (
              <div className="mt-4 overflow-hidden rounded-2xl border border-[#dcdcdc] bg-[#1a1a1a] p-4 text-white">
                {scannerError ? (
                  <p className="p-2 text-sm font-bold leading-relaxed text-[#ffd6a4]">
                    {scannerError}
                  </p>
                ) : (
                  <div className="space-y-2.5 text-center">
                    <div className="relative mx-auto max-w-sm overflow-hidden rounded-xl border-2 border-[#f0c26e] bg-black">
                      <video
                        ref={videoRef}
                        playsInline
                        muted
                        className="max-h-72 w-full object-cover"
                      />
                    </div>
                    <p className="text-sm font-bold text-[#fef3c7]">
                      请将顾客手机上的二维码对准画面方框，滴一声会自动跳出结果！
                    </p>
                  </div>
                )}
              </div>
            )}

            <form
              onSubmit={(e) => void handleLookup(e)}
              className="mt-4 flex flex-col gap-2.5 sm:flex-row"
            >
              <div className="relative flex-1">
                <QrCode
                  className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-[#737373]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="不会扫码？在这里输 6 位券码（如 7K3M2A）、卡号、邮箱或用户名"
                  className="min-h-[54px] w-full rounded-xl border-2 border-[#c9cccf] bg-[#fafafa] py-3 pr-4 pl-12 text-sm font-bold text-[#1a1a1a] outline-none focus:border-[#1a1a1a] focus:bg-white sm:text-base"
                />
              </div>
              <button
                type="submit"
                disabled={!writable || isLookingUp}
                className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-xl bg-[#1a1a1a] px-7 py-3 text-base font-black text-white hover:bg-[#303030] disabled:opacity-50"
              >
                {isLookingUp ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Search className="h-5 w-5" />
                )}
                查一下
              </button>
            </form>
          </div>

          {/* ── Result Area (Traffic Light + Stamp Card) ── */}
          <div ref={statusCardRef} className="space-y-4">
            {/* Customer identity header when found */}
            {(selectedCoupon || selectedStampCard) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#e3e3e3] bg-white px-5 py-3.5 shadow-2xs">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#fbf6ec] text-[#b8251c]">
                    <User className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-base font-black text-[#1a1a1a]">
                      当前顾客：
                      {selectedCoupon?.customerName ||
                        selectedStampCard?.customerName ||
                        "未填称呼"}
                    </p>
                    <p className="text-xs font-medium text-[#616161]">
                      {selectedCoupon?.email || selectedStampCard?.email}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleClearCounter}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#d4d4d4] bg-[#fafafa] px-3.5 py-2 text-xs font-extrabold text-[#1a1a1a] hover:bg-[#efefef]"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  清空换下一位
                </button>
              </div>
            )}

            {/* 4-State Traffic-Light Voucher Result */}
            {notFoundCode && (
              <div
                role="alert"
                className="rounded-3xl border-4 border-[#dc2626] bg-[#fef2f2] p-6 text-[#7f1d1d] shadow-lg sm:p-8"
              >
                <div className="flex items-start gap-4">
                  <XCircle className="mt-1 h-12 w-12 shrink-0 text-[#dc2626]" />
                  <div className="space-y-2">
                    <span className="inline-block rounded-full bg-[#dc2626] px-3.5 py-1 text-xs font-black text-white">
                      ⛔ 查无此人 / 查无此券
                    </span>
                    <p className="text-2xl font-black text-[#b91c1c] sm:text-3xl">
                      千万不要减钱！系统里找不到（{notFoundCode}）
                    </p>
                    <p className="text-sm font-bold text-[#7f1d1d] sm:text-base">
                      请让顾客重新打开官网「我的优惠券」页面刷新二维码，再扫一次试试。
                    </p>
                  </div>
                </div>
              </div>
            )}

            {selectedCoupon && (
              <div
                className={`rounded-3xl border-4 p-6 shadow-lg sm:p-7 ${
                  selectedCoupon.effectiveStatus === "active"
                    ? "border-[#15803d] bg-[#f0fdf4]"
                    : justRedeemedCode === selectedCoupon.couponCode
                      ? "border-[#047857] bg-[#ecfdf5]"
                      : selectedCoupon.effectiveStatus === "expired"
                        ? "border-[#d97706] bg-[#fffbeb]"
                        : "border-[#dc2626] bg-[#fef2f2]"
                }`}
              >
                {selectedCoupon.effectiveStatus === "active" ? (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <span className="inline-block rounded-full bg-[#15803d] px-4 py-1 text-sm font-black text-white">
                        🟢 绿灯通行 · 这张券可以用！
                      </span>
                      <p className="text-3xl font-black text-[#14532d] sm:text-4xl">
                        可以减免：{selectedCoupon.discountLabelZh}
                      </p>
                      <p className="font-mono text-base font-extrabold text-[#1a1a1a]">
                        券码：{selectedCoupon.couponCode}
                        <span className="ml-2 rounded-md bg-white px-2.5 py-0.5 font-sans text-xs font-bold text-[#15803d]">
                          还有 {getRemainingDays(selectedCoupon.expiresAt)} 天有效
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5 rounded-2xl border-2 border-[#f59e0b]/60 bg-[#fffbeb] px-4 py-3 text-sm font-extrabold text-[#92400e]">
                      <AlertTriangle className="h-5 w-5 shrink-0 text-[#d97706]" />
                      <span>
                        重要提醒：仅限本店柜台点餐且单笔满 £10 可用（外卖 App 不能用）
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={!writable || isRedeeming}
                      onClick={() =>
                        void handleAction(selectedCoupon.couponCode, "redeem")
                      }
                      className="flex min-h-[70px] w-full items-center justify-center gap-3 rounded-2xl bg-[#15803d] px-6 py-4 text-xl font-black text-white shadow-md transition-all hover:bg-[#166534] active:scale-[0.99] disabled:opacity-50 sm:text-2xl"
                    >
                      {isRedeeming ? (
                        <Loader2 className="h-7 w-7 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-7 w-7" />
                      )}
                      点这里确认用掉这张券（已给顾客减钱）
                    </button>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        disabled={!writable || isRedeeming}
                        onClick={() =>
                          void handleAction(selectedCoupon.couponCode, "void")
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#8e1f0b]/80 underline underline-offset-2 hover:text-[#8e1f0b]"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        特殊情况作废此券
                      </button>
                    </div>
                  </div>
                ) : justRedeemedCode === selectedCoupon.couponCode ? (
                  <div className="space-y-4">
                    <span className="inline-block rounded-full bg-[#047857] px-4 py-1 text-sm font-black text-white">
                      🎉 核销已完成 · 本券已作废锁死
                    </span>
                    <p className="text-3xl font-black text-[#064e3b] sm:text-4xl">
                      已减免：{selectedCoupon.discountLabelZh}
                    </p>
                    <p className="text-sm font-bold text-[#1f2937] sm:text-base">
                      这张券已经变成「已使用过」，对方手机也会立刻变灰，不能再用第二次了。
                    </p>

                    <button
                      type="button"
                      disabled={!writable || isRedeeming}
                      onClick={() =>
                        void handleAction(selectedCoupon.couponCode, "unredeem")
                      }
                      className="inline-flex items-center gap-2 rounded-xl border border-[#9ca3af] bg-white px-4 py-2.5 text-xs font-extrabold text-[#374151] hover:bg-[#f3f4f6]"
                    >
                      <RotateCcw className="h-4 w-4" />
                      刚才手滑点错了？点此退回为「未使用」
                    </button>
                  </div>
                ) : selectedCoupon.effectiveStatus === "redeemed" ? (
                  <div className="space-y-4">
                    <div className="flex items-start gap-4">
                      <XCircle className="mt-1 h-12 w-12 shrink-0 text-[#dc2626]" />
                      <div className="space-y-1.5">
                        <span className="inline-block rounded-full bg-[#dc2626] px-3.5 py-1 text-sm font-black text-white">
                          🔴 红灯拦截 · 这张券已经用过了！
                        </span>
                        <p className="text-2xl font-black text-[#b91c1c] sm:text-3xl">
                          不能减钱！上次已于{" "}
                          {formatShortTime(selectedCoupon.redeemedAt)} 用掉
                        </p>
                        <p className="text-sm font-bold text-[#7f1d1d]">
                          券码 {selectedCoupon.couponCode}（已自动记录本次拦截，防止老图重复使用）
                        </p>
                      </div>
                    </div>

                    {selectedCoupon.status === "redeemed" && (
                      <button
                        type="button"
                        disabled={!writable || isRedeeming}
                        onClick={() =>
                          void handleAction(
                            selectedCoupon.couponCode,
                            "unredeem"
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#fca5a5] bg-white px-4 py-2 text-xs font-bold text-[#7f1d1d] hover:bg-[#fef2f2]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        如果真是您刚才误点了核销，点此恢复成可用
                      </button>
                    )}
                  </div>
                ) : selectedCoupon.effectiveStatus === "expired" ? (
                  <div className="flex items-start gap-4">
                    <Clock className="mt-1 h-12 w-12 shrink-0 text-[#d97706]" />
                    <div className="space-y-1.5">
                      <span className="inline-block rounded-full bg-[#d97706] px-3.5 py-1 text-sm font-black text-white">
                        🟠 黄灯拦截 · 这张券已过期
                      </span>
                      <p className="text-2xl font-black text-[#92400e] sm:text-3xl">
                        不能减钱！已在{" "}
                        {selectedCoupon.expiresAt.slice(0, 10)} 过期
                      </p>
                      <p className="text-sm font-bold text-[#78350f]">
                        券码：{selectedCoupon.couponCode}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-4">
                    <Ban className="mt-1 h-12 w-12 shrink-0 text-[#dc2626]" />
                    <div className="space-y-1.5">
                      <span className="inline-block rounded-full bg-[#dc2626] px-3.5 py-1 text-sm font-black text-white">
                        ⛔ 已被管理员作废
                      </span>
                      <p className="text-2xl font-black text-[#b91c1c] sm:text-3xl">
                        这张券已作废，不能减钱！
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* If customer also has other active coupons (e.g., scanned their stamp card!) */}
            {activeCustomerVouchers.length > 0 && (
              <div className="rounded-2xl border-2 border-[#86efac] bg-[#f0fdf4] p-4">
                <p className="text-xs font-black text-[#14532d] sm:text-sm">
                  🎟️ 这位顾客账户里还有 {activeCustomerVouchers.length}{" "}
                  张「未使用」的券（点一下可直接查看并核销）：
                </p>
                <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                  {activeCustomerVouchers.map((vc) => (
                    <button
                      key={vc.couponCode}
                      type="button"
                      onClick={() => {
                        setSelectedCoupon(vc);
                        setJustRedeemedCode(null);
                      }}
                      className="flex items-center justify-between rounded-xl border border-[#15803d]/35 bg-white px-3.5 py-2.5 text-left transition-colors hover:border-[#15803d]"
                    >
                      <div>
                        <p className="text-xs font-black text-[#14532d]">
                          {vc.discountLabelZh}
                        </p>
                        <p className="font-mono text-[11px] text-[#4b5563]">
                          {vc.couponCode}
                        </p>
                      </div>
                      <span className="rounded-lg bg-[#15803d] px-2.5 py-1 text-[11px] font-black text-white">
                        打开核销
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 15-Slot Stamp Card Counter Panel */}
            {selectedStampCard && (
              <div className="rounded-3xl border-2 border-[#d8c4a0] bg-[#fbf6ec] p-5 shadow-md sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#b8251c] px-3.5 py-1 text-xs font-black text-white sm:text-sm">
                      <Stamp className="h-4 w-4" />
                      集点换美食卡（当前第 {selectedStampCard.cycleStamps} / 15
                      格）
                    </span>
                    <p className="mt-1.5 font-mono text-xs font-bold text-[#6e6258]">
                      卡号：{selectedStampCard.cardCode} · 第{" "}
                      {selectedStampCard.cycleNumber} 轮 · 历史一共集过{" "}
                      {selectedStampCard.totalStamps} 个章
                    </p>
                  </div>
                </div>

                {nextMilestoneHint && (
                  <p className="mt-3 rounded-xl border border-[#f59e0b]/45 bg-[#fffbeb] px-3.5 py-2 text-xs font-extrabold text-[#92400e] sm:text-sm">
                    {nextMilestoneHint}
                  </p>
                )}

                {/* 3×5 Grid */}
                <div className="mt-3.5 grid grid-cols-5 overflow-hidden rounded-2xl border-2 border-[#1c1816] bg-white">
                  {Array.from({ length: 15 }, (_, idx) => {
                    const slot = idx + 1;
                    const stamped = slot <= selectedStampCard.cycleStamps;
                    const milestone = stampConfig.milestones.find(
                      (m) => m.slot === slot
                    );
                    return (
                      <div
                        key={slot}
                        className={`flex min-h-[52px] flex-col items-center justify-center border-r border-b border-[#1c1816]/75 p-1 text-center [&:nth-child(5n)]:border-r-0 [&:nth-child(n+11)]:border-b-0 ${
                          stamped
                            ? "bg-[#fee2e2]"
                            : milestone
                              ? "bg-[#fffbeb]"
                              : "bg-white"
                        }`}
                      >
                        <span
                          className={`text-xs font-black sm:text-sm ${
                            stamped ? "text-[#b91c1c]" : "text-[#374151]"
                          }`}
                        >
                          {stamped ? "🟥 " : ""}
                          {milestone ? milestone.shortBadgeZh : slot}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {stampRewardNotice && (
                  <div
                    role="status"
                    className="mt-4 rounded-2xl border-2 border-[#15803d] bg-[#f0fdf4] px-4 py-3.5 text-sm font-black text-[#14532d]"
                  >
                    {stampRewardNotice.message}
                  </div>
                )}

                <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                  <button
                    type="button"
                    disabled={!writable || isStamping}
                    onClick={() =>
                      void handleStamp(selectedStampCard.cardCode, "stamp_add")
                    }
                    className="flex min-h-[68px] flex-1 items-center justify-center gap-2.5 rounded-2xl bg-[#b8251c] px-6 py-4 text-lg font-black text-white shadow-md transition-all hover:bg-[#991b14] active:scale-[0.99] disabled:opacity-50 sm:text-xl"
                  >
                    {isStamping ? (
                      <Loader2 className="h-6 w-6 animate-spin" />
                    ) : (
                      <Stamp className="h-6 w-6" />
                    )}
                    🟥 消费满 £{stampConfig.minSpendPounds}，给顾客盖 1 个章 (+1)
                  </button>

                  {showStampForceConfirm && (
                    <button
                      type="button"
                      disabled={!writable || isStamping}
                      onClick={() =>
                        void handleStamp(
                          selectedStampCard.cardCode,
                          "stamp_add",
                          true
                        )
                      }
                      className="inline-flex min-h-[56px] items-center justify-center gap-1.5 rounded-2xl border-2 border-[#b8251c] bg-white px-4 py-3 text-xs font-black text-[#b8251c] hover:bg-[#fff5f5]"
                    >
                      点错了吗？确认再补盖 1 章
                    </button>
                  )}

                  {selectedStampCard.cycleStamps > 0 && (
                    <button
                      type="button"
                      disabled={!writable || isStamping}
                      onClick={() =>
                        void handleStamp(
                          selectedStampCard.cardCode,
                          "stamp_undo"
                        )
                      }
                      className="inline-flex min-h-[56px] items-center justify-center gap-1.5 rounded-2xl border border-[#d4d4d4] bg-white px-4 py-3 text-xs font-bold text-[#4b5563] hover:bg-[#f3f4f6] disabled:opacity-45"
                    >
                      <RotateCcw className="h-4 w-4" />
                      撤回 1 章 (-1)
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Idle Shortcut List: Active Customers Waiting to Be Redeemed (so Mom doesn't even have to type!) */}
          {!hasResultOnCounter && recentActiveCoupons.length > 0 && (
            <div className="rounded-2xl border border-[#e3e3e3] bg-white p-4 shadow-2xs sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black text-[#1a1a1a] sm:text-base">
                    👇 顾客没打开二维码？也可以直接点下面名字核销（共{" "}
                    {recentActiveCoupons.length} 张可用）
                  </h2>
                  <p className="text-xs text-[#616161]">
                    点最右边的「打开」，就能看到绿牌核销和盖章大按钮。
                  </p>
                </div>
                {recentActiveCoupons.length > 6 && (
                  <button
                    type="button"
                    onClick={() => {
                      setRecordsTab("active");
                      setWorkspaceMode("records");
                    }}
                    className="text-xs font-extrabold text-[#b8251c] underline underline-offset-2"
                  >
                    查看全部 {recentActiveCoupons.length} 张 →
                  </button>
                )}
              </div>

              <div className="mt-3 divide-y divide-[#efefef]">
                {recentActiveCoupons.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-[#1a1a1a]">
                        {item.customerName || "未填称呼"}{" "}
                        <span className="font-normal text-[#616161]">
                          ({item.email})
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-[#15803d]">
                        {item.discountLabelZh} · 券码{" "}
                        <span className="font-mono font-bold">
                          {item.couponCode}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleLookup(undefined, item.couponCode)}
                      className="shrink-0 rounded-xl bg-[#15803d] px-4 py-2.5 text-xs font-black text-white shadow-2xs hover:bg-[#166534]"
                    >
                      打开核销 / 盖章
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Counter Cheat-Sheet: Active In-Store Promos so Mom can answer guests without switching tabs */}
          {promosConfig.bannerEnabled && (
            <div className="rounded-2xl border border-[#e6d2ae] bg-[#fbf6ec]/80 p-4 shadow-2xs sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black text-[#1c1816]">
                    📌 门店当前已开启的现场活动速查（顾客问起直接对照）
                  </h2>
                  <p className="mt-0.5 text-xs font-semibold text-[#6e6258]">
                    {[
                      promosConfig.enforceSinglePromoPerOrder && "每单限 1 项不叠加",
                      promosConfig.walkInCounterOnly && "仅限柜台自取",
                      promosConfig.subjectToAvailability && "每日现做售完即止",
                    ]
                      .filter(Boolean)
                      .join(" · ") || "以下活动当前已对到店顾客开放"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWorkspaceMode("manage")}
                  className="rounded-xl border border-[#d6c29f] bg-white px-3 py-1.5 text-xs font-extrabold text-[#1c1816] hover:bg-[#f4ebd9]"
                >
                  调整活动开关 →
                </button>
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  promosConfig.studentAndNhs,
                  promosConfig.offPeakHappyHour,
                  promosConfig.highMarginAddOn,
                  promosConfig.duoShareDeal,
                  promosConfig.groupPreOrder,
                  promosConfig.socialCheckInBonus,
                ]
                  .filter((rule) => rule.enabled)
                  .map((rule) => (
                    <div
                      key={rule.title.en}
                      className="rounded-xl border border-[#e6d2ae] bg-white px-3.5 py-2.5 text-xs"
                    >
                      <p className="font-black text-[#b8251c]">{rule.title.zh}</p>
                      <p className="mt-0.5 leading-relaxed font-semibold text-[#1a1a1a]">
                        {rule.offerText.zh}
                      </p>
                      <p className="mt-1 text-[11px] text-[#6e6258]">
                        注意：{rule.guardrail.zh}
                      </p>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═════════════════════ MODE 2: LEDGER & CUSTOMER RECORDS ═════════════════════ */}
      {workspaceMode === "records" && (
        <div className="space-y-4">
          {/* Clean Read-Only Daily Stats Strip */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-[#e3e3e3] bg-white p-4">
              <p className="text-xs font-bold text-[#616161]">今日已核销</p>
              <p className="mt-1 text-2xl font-black tabular-nums text-[#1a1a1a]">
                {stats.todayRedeemed ?? 0}{" "}
                <span className="text-xs font-semibold text-[#616161]">张</span>
              </p>
            </div>
            <div className="rounded-2xl border border-[#86efac] bg-[#f0fdf4] p-4">
              <p className="text-xs font-bold text-[#15803d]">目前还能用的券</p>
              <p className="mt-1 text-2xl font-black tabular-nums text-[#14532d]">
                {stats.active}{" "}
                <span className="text-xs font-semibold text-[#15803d]">张</span>
              </p>
            </div>
            <div className="rounded-2xl border border-[#e6d2ae] bg-[#fbf6ec] p-4">
              <p className="text-xs font-bold text-[#b8251c]">集点卡顾客</p>
              <p className="mt-1 text-2xl font-black tabular-nums text-[#1c1816]">
                {stampCards.length}{" "}
                <span className="text-xs font-semibold text-[#6e6258]">位</span>
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#e3e3e3] bg-white p-4 shadow-2xs sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#efefef] pb-3.5">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "active", label: `🟢 可用券 (${stats.active})` },
                    { id: "stamps", label: `🟥 集点卡 (${stampCards.length})` },
                    {
                      id: "used",
                      label: `⚪ 已用/过期 (${stats.redeemed + stats.expired + stats.voided})`,
                    },
                    { id: "logs", label: `📜 操作流水 (${logs.length})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setRecordsTab(t.id)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-black transition-colors ${
                      recordsTab === t.id
                        ? "bg-[#1a1a1a] text-white"
                        : "bg-[#f3f4f6] text-[#4b5563] hover:bg-[#e5e7eb]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {optInCount > 0 && (
                  <button
                    type="button"
                    onClick={handleExportOptInCsv}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#c9cccf] bg-[#fafafa] px-3 py-1.5 text-xs font-bold text-[#303030] hover:bg-[#efefef]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    导出老客邮箱 ({optInCount})
                  </button>
                )}
                {recordsTab !== "logs" && (
                  <input
                    type="search"
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    placeholder="搜名字 / 邮箱 / 券码..."
                    className="w-full max-w-[220px] rounded-xl border border-[#c9cccf] px-3 py-1.5 text-xs font-semibold text-[#1a1a1a]"
                  />
                )}
              </div>
            </div>

            {recordsTab === "stamps" ? (
              <div className="mt-4 space-y-5">
                {filteredStampCards.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#616161]">
                    暂无集点卡记录。顾客领券或注册账号后会自动生成集点卡。
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#e3e3e3] text-[#616161]">
                          <th className="py-2 pr-3 font-semibold">顾客</th>
                          <th className="py-2 pr-3 font-semibold">卡号</th>
                          <th className="py-2 pr-3 font-semibold">本轮格子</th>
                          <th className="py-2 pr-3 font-semibold">累计印章</th>
                          <th className="py-2 text-right font-semibold">操作</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#efefef]">
                        {filteredStampCards.map((sc) => (
                          <tr key={sc.cardCode}>
                            <td className="py-3 pr-3 text-[#303030]">
                              <div className="font-bold text-[#1a1a1a]">
                                {sc.customerName || "未填称呼"}
                              </div>
                              <div className="text-[11px] text-[#616161]">
                                {sc.email}
                              </div>
                            </td>
                            <td className="py-3 pr-3 font-mono font-bold text-[#b8251c]">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleLookup(undefined, sc.cardCode)
                                }
                                className="underline decoration-[#fca5a5] underline-offset-2"
                              >
                                {sc.cardCode}
                              </button>
                            </td>
                            <td className="py-3 pr-3 font-extrabold text-[#1a1a1a]">
                              {sc.cycleStamps} / 15 格
                            </td>
                            <td className="py-3 pr-3 tabular-nums text-[#616161]">
                              共 {sc.totalStamps} 章
                            </td>
                            <td className="py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isStamping}
                                  onClick={() =>
                                    void handleStamp(sc.cardCode, "stamp_add")
                                  }
                                  className="rounded-lg bg-[#b8251c] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#991b14] disabled:opacity-50"
                                >
                                  🟥 盖 1 章
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleLookup(undefined, sc.cardCode)
                                  }
                                  className="rounded-lg border border-[#d4d4d4] px-2.5 py-1.5 text-[11px] font-bold text-[#374151] hover:bg-[#f3f4f6]"
                                >
                                  详情
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {stampLogs.length > 0 && (
                  <div className="border-t border-[#efefef] pt-4">
                    <h3 className="mb-2 text-xs font-bold text-[#616161]">
                      最近盖章记录（{stampLogs.length}）
                    </h3>
                    <div className="divide-y divide-[#efefef] text-xs">
                      {stampLogs.slice(0, 20).map((sl) => (
                        <div
                          key={sl.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2"
                        >
                          <div>
                            <span className="mr-2 font-mono font-bold text-[#b8251c]">
                              {sl.cardCode}
                            </span>
                            <span className="text-[#1a1a1a]">{sl.note}</span>
                          </div>
                          <span className="font-mono text-[11px] text-[#616161]">
                            {formatShortTime(sl.createdAt)} · {sl.actor}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : recordsTab === "logs" ? (
              <div className="mt-4">
                <p className="mb-3 text-xs text-[#616161]">
                  系统自动记录每一次顾客领券、扫码查验、核销减免和拦截重复用券：
                </p>
                {logs.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#616161]">
                    暂无流水记录。
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#e3e3e3] text-[#616161]">
                          <th className="py-2 pr-3 font-semibold">时间</th>
                          <th className="py-2 pr-3 font-semibold">结果</th>
                          <th className="py-2 pr-3 font-semibold">券码</th>
                          <th className="py-2 pr-3 font-semibold">说明</th>
                          <th className="py-2 font-semibold">操作人</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#efefef]">
                        {logs.map((log) => {
                          const badge = LOG_EVENT_BADGE[log.eventType] ?? {
                            label: log.eventType,
                            className: "bg-[#f3f4f6] text-[#374151]",
                          };
                          return (
                            <tr key={log.id}>
                              <td className="py-2.5 pr-3 font-mono whitespace-nowrap text-[#616161]">
                                {formatShortTime(log.createdAt)}
                              </td>
                              <td className="py-2.5 pr-3 whitespace-nowrap">
                                <span
                                  className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.className}`}
                                >
                                  {badge.label}
                                </span>
                              </td>
                              <td className="py-2.5 pr-3 font-mono font-bold text-[#1a1a1a]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleLookup(undefined, log.couponCode)
                                  }
                                  className="underline decoration-[#c9cccf] underline-offset-2 hover:text-[#b8251c]"
                                >
                                  {log.couponCode}
                                </button>
                              </td>
                              <td className="py-2.5 pr-3 text-[#1a1a1a]">
                                <div>{log.detail}</div>
                                {log.customerEmail && (
                                  <div className="text-[11px] text-[#616161]">
                                    {log.customerEmail}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 whitespace-nowrap text-[#616161]">
                                {log.actor}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : filteredRecordsCoupons.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#616161]">
                这个分类下暂时没有优惠券。
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#e3e3e3] text-[#616161]">
                      <th className="py-2 pr-3 font-semibold">顾客</th>
                      <th className="py-2 pr-3 font-semibold">券码 & 状态</th>
                      <th className="py-2 pr-3 font-semibold">优惠金额</th>
                      <th className="py-2 pr-3 font-semibold">时间</th>
                      <th className="py-2 text-right font-semibold">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#efefef]">
                    {filteredRecordsCoupons.map((item) => {
                      const badge = STATUS_BADGE[item.effectiveStatus];
                      return (
                        <tr key={item.id}>
                          <td className="py-3 pr-3 text-[#303030]">
                            <div className="font-bold text-[#1a1a1a]">
                              {item.customerName || "未填称呼"}
                            </div>
                            <div className="text-[11px] text-[#616161]">
                              {item.email}
                            </div>
                          </td>
                          <td className="py-3 pr-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                void handleLookup(undefined, item.couponCode)
                              }
                              className="block font-mono text-sm font-black text-[#1a1a1a] underline decoration-[#c9cccf] underline-offset-2 hover:text-[#b8251c]"
                            >
                              {item.couponCode}
                            </button>
                            <span
                              className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-3 pr-3 font-bold text-[#1a1a1a]">
                            {item.discountLabelZh}
                          </td>
                          <td className="py-3 pr-3 tabular-nums text-[#616161]">
                            {item.effectiveStatus === "redeemed" ? (
                              <span>用券 {formatShortTime(item.redeemedAt)}</span>
                            ) : (
                              <span>截止 {item.expiresAt.slice(0, 10)}</span>
                            )}
                          </td>
                          <td className="py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                void handleLookup(undefined, item.couponCode)
                              }
                              className={`rounded-xl px-3.5 py-2 text-xs font-extrabold ${
                                item.effectiveStatus === "active"
                                  ? "bg-[#15803d] text-white hover:bg-[#166534]"
                                  : "border border-[#d4d4d4] text-[#4b5563] hover:bg-[#f5f5f5]"
                              }`}
                            >
                              {item.effectiveStatus === "active"
                                ? "去核销"
                                : "查看"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ═════════════════════ MODE 3: ISSUE VOUCHERS & PROMO RULES ═════════════════════ */}
      {workspaceMode === "manage" && (
        <div className="space-y-5">
          {/* Section A: Send VIP Voucher with 1-Click Templates */}
          <form
            onSubmit={(e) => void handleIssueVoucher(e)}
            className="space-y-4 rounded-2xl border border-[#e3e3e3] bg-white p-5 shadow-2xs sm:p-6"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#fee2e2] text-[#b8251c]">
                <Gift className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-black text-[#1a1a1a]">
                  给熟客发一张专属优惠券
                </h2>
                <p className="text-xs text-[#616161]">
                  先点下方常用模板填好内容，再输入对方邮箱点「立即发券」，对方登录官网就能看到。
                </p>
              </div>
            </div>

            {/* 1-Click Templates */}
            <div>
              <p className="mb-2 text-xs font-bold text-[#616161]">
                常用福利快捷模板（点一下自动填写）：
              </p>
              <div className="flex flex-wrap gap-2">
                {QUICK_VOUCHER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleApplyTemplate(tpl)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#e6d2ae] bg-[#fbf6ec] px-3.5 py-2 text-xs font-extrabold text-[#1c1816] transition-colors hover:border-[#b8251c] hover:bg-[#fee2e2]/45"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#b8251c]" />
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-[#1a1a1a]">
                  顾客邮箱（必填）
                </label>
                <input
                  type="email"
                  required
                  value={issueEmail}
                  onChange={(e) => setIssueEmail(e.target.value)}
                  placeholder="customer@example.com"
                  className="mt-1 w-full rounded-xl border border-[#c9cccf] px-3.5 py-2.5 text-sm text-[#1a1a1a]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#1a1a1a]">
                  顾客称呼（选填）
                </label>
                <input
                  type="text"
                  value={issueName}
                  onChange={(e) => setIssueName(e.target.value)}
                  placeholder="如：王同学 / Sarah"
                  className="mt-1 w-full rounded-xl border border-[#c9cccf] px-3.5 py-2.5 text-sm text-[#1a1a1a]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#303030]">
                  优惠内容（中文）
                </label>
                <input
                  type="text"
                  required
                  value={issueDiscountZh}
                  onChange={(e) => setIssueDiscountZh(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#c9cccf] px-3.5 py-2 text-xs text-[#1a1a1a]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#303030]">
                  优惠内容（英文显示给外国客人）
                </label>
                <input
                  type="text"
                  required
                  value={issueDiscountEn}
                  onChange={(e) => setIssueDiscountEn(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#c9cccf] px-3.5 py-2 text-xs text-[#1a1a1a]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#303030]">
                  券标题（中文）
                </label>
                <input
                  type="text"
                  required
                  value={issueTitleZh}
                  onChange={(e) => setIssueTitleZh(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#c9cccf] px-3.5 py-2 text-xs text-[#1a1a1a]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#303030]">
                  有效天数（默认 30 天）
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={issueValidDays}
                  onChange={(e) =>
                    setIssueValidDays(Number(e.target.value) || 30)
                  }
                  className="mt-1 w-full rounded-xl border border-[#c9cccf] px-3.5 py-2 text-xs text-[#1a1a1a]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!writable || isIssuing}
              className="inline-flex items-center gap-2 rounded-xl bg-[#b8251c] px-6 py-3 text-sm font-black text-white shadow-sm hover:bg-[#991b14] disabled:opacity-50"
            >
              {isIssuing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              立即发券到顾客卡包
            </button>
          </form>

          {/* Section B: Storewide Promo & Stamp Card Rules */}
          <form
            onSubmit={(e) => void handleSaveConfig(e)}
            className="space-y-4 rounded-2xl border border-[#e3e3e3] bg-white p-5 shadow-2xs sm:p-6"
          >
            <div>
              <h2 className="text-base font-black text-[#1a1a1a]">
                网站优惠活动开关与集点卡规则
              </h2>
              <p className="text-xs text-[#616161]">
                平时设置好就不用动；想暂停送新客券或修改集点奖品时，在这里开关并保存。
              </p>
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#e3e3e3] bg-[#fafafa] p-4">
              <div>
                <p className="text-sm font-extrabold text-[#1a1a1a]">
                  开启全站「新客首单领券」弹窗与横幅
                </p>
                <p className="mt-0.5 text-xs text-[#616161]">
                  关闭后网站不再弹出领券框；已经领过且没过期的券依然可以在柜台正常核销。
                </p>
              </div>
              <input
                type="checkbox"
                checked={couponConfig.enabled}
                onChange={(e) =>
                  setCouponConfig({
                    ...couponConfig,
                    enabled: e.target.checked,
                  })
                }
                className="h-5 w-5 shrink-0 accent-[#1a1a1a]"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-[#303030]">
                  新客优惠金额（中文）
                </label>
                <input
                  type="text"
                  value={couponConfig.discountLabel.zh}
                  onChange={(e) =>
                    setCouponConfig({
                      ...couponConfig,
                      discountLabel: {
                        ...couponConfig.discountLabel,
                        zh: e.target.value,
                      },
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-[#c9cccf] px-3 py-2 text-xs text-[#1a1a1a]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#303030]">
                  新客优惠金额（英文）
                </label>
                <input
                  type="text"
                  value={couponConfig.discountLabel.en}
                  onChange={(e) =>
                    setCouponConfig({
                      ...couponConfig,
                      discountLabel: {
                        ...couponConfig.discountLabel,
                        en: e.target.value,
                      },
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-[#c9cccf] px-3 py-2 text-xs text-[#1a1a1a]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#303030]">
                  领券有效天数
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={couponConfig.validDays}
                  onChange={(e) =>
                    setCouponConfig({
                      ...couponConfig,
                      validDays: Number(e.target.value) || 14,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-[#c9cccf] px-3 py-2 text-xs text-[#1a1a1a]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#303030]">
                  每张券可用次数（建议保持 1 次）
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={couponConfig.maxUses}
                  onChange={(e) =>
                    setCouponConfig({
                      ...couponConfig,
                      maxUses: Number(e.target.value) || 1,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-[#c9cccf] px-3 py-2 text-xs text-[#1a1a1a]"
                />
              </div>
            </div>

            <div className="space-y-3 border-t border-[#efefef] pt-4">
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#e6d2ae] bg-[#fbf6ec] p-4">
                <div>
                  <p className="text-sm font-extrabold text-[#1a1a1a]">
                    开启「15 格集点换美食」盖章活动
                  </p>
                  <p className="mt-0.5 text-xs text-[#616161]">
                    开启后顾客登录卡包可看 15 格集点卡，集满第 5、10、15 格自动发奖品券。
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={stampConfig.enabled}
                  onChange={(e) =>
                    setStampConfig({
                      ...stampConfig,
                      enabled: e.target.checked,
                    })
                  }
                  className="h-5 w-5 shrink-0 accent-[#b8251c]"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-[#303030]">
                    消费满多少镑可盖 1 个章（£）
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={stampConfig.minSpendPounds}
                    onChange={(e) =>
                      setStampConfig({
                        ...stampConfig,
                        minSpendPounds: Number(e.target.value) || 10,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-[#c9cccf] px-3 py-2 text-xs text-[#1a1a1a]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#303030]">
                    集点解锁奖品券有效期（天）
                  </label>
                  <input
                    type="number"
                    min={7}
                    max={365}
                    value={stampConfig.rewardValidDays}
                    onChange={(e) =>
                      setStampConfig({
                        ...stampConfig,
                        rewardValidDays: Number(e.target.value) || 90,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-[#c9cccf] px-3 py-2 text-xs text-[#1a1a1a]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                {stampConfig.milestones.map((m, idx) => (
                  <div
                    key={m.slot}
                    className="grid gap-2 rounded-xl border border-[#efefef] bg-[#fafafa] p-3 sm:grid-cols-3"
                  >
                    <div>
                      <span className="text-[11px] font-bold text-[#b8251c]">
                        第 {m.slot} 格 · 格子短字（中）
                      </span>
                      <input
                        type="text"
                        value={m.shortBadgeZh}
                        onChange={(e) => {
                          const next = [...stampConfig.milestones];
                          next[idx] = { ...m, shortBadgeZh: e.target.value };
                          setStampConfig({ ...stampConfig, milestones: next });
                        }}
                        className="mt-1 w-full rounded-lg border border-[#c9cccf] bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <span className="text-[11px] font-bold text-[#303030]">
                        奖品券说明（中文）
                      </span>
                      <input
                        type="text"
                        value={m.discountLabelZh}
                        onChange={(e) => {
                          const next = [...stampConfig.milestones];
                          next[idx] = { ...m, discountLabelZh: e.target.value };
                          setStampConfig({ ...stampConfig, milestones: next });
                        }}
                        className="mt-1 w-full rounded-lg border border-[#c9cccf] bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <span className="text-[11px] font-bold text-[#303030]">
                        Reward Label (EN)
                      </span>
                      <input
                        type="text"
                        value={m.discountLabelEn}
                        onChange={(e) => {
                          const next = [...stampConfig.milestones];
                          next[idx] = { ...m, discountLabelEn: e.target.value };
                          setStampConfig({ ...stampConfig, milestones: next });
                        }}
                        className="mt-1 w-full rounded-lg border border-[#c9cccf] bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* ── More Margin-Safe Store Promotions & Owner Protection Rules ── */}
            <div className="space-y-4 border-t border-[#efefef] pt-5">
              <div>
                <h3 className="text-sm font-black text-[#1a1a1a] sm:text-base">
                  更多高毛利促销方案（拉销量 + 提客单 + 护利润，可随时独立开关）
                </h3>
                <p className="mt-0.5 text-xs text-[#616161]">
                  以下活动开启后会自动出现在官网「招牌菜单」顶部和顾客登录后的卡包页，关掉即刻下架。
                </p>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#e3e3e3] bg-[#fafafa] p-3.5">
                <div>
                  <p className="text-xs font-extrabold text-[#1a1a1a] sm:text-sm">
                    在前台菜单页 & 会员页展示「到店现场福利活动」板块
                  </p>
                  <p className="mt-0.5 text-xs text-[#616161]">
                    总开关：关闭后隐藏下方所有现场促销展示（不影响已发的个人电子券与集点卡）。
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={promosConfig.bannerEnabled}
                  onChange={(e) =>
                    setPromosConfig({
                      ...promosConfig,
                      bannerEnabled: e.target.checked,
                    })
                  }
                  className="h-5 w-5 shrink-0 accent-[#1a1a1a]"
                />
              </label>

              {/* Shopkeeper Protection Iron Rules */}
              <div className="grid gap-2.5 rounded-2xl border-2 border-[#f59e0b]/45 bg-[#fffbeb] p-4 sm:grid-cols-3">
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={promosConfig.enforceSinglePromoPerOrder}
                    onChange={(e) =>
                      setPromosConfig({
                        ...promosConfig,
                        enforceSinglePromoPerOrder: e.target.checked,
                      })
                    }
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#b8251c]"
                  />
                  <div className="text-xs">
                    <p className="font-black text-[#92400e]">
                      🛡️ 利润防线 1：每单限选 1 项
                    </p>
                    <p className="mt-0.5 text-[#78350f]">
                      用券就不能叠享学生/加购优惠，防止一单反复叠减赔本。
                    </p>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={promosConfig.walkInCounterOnly}
                    onChange={(e) =>
                      setPromosConfig({
                        ...promosConfig,
                        walkInCounterOnly: e.target.checked,
                      })
                    }
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#b8251c]"
                  />
                  <div className="text-xs">
                    <p className="font-black text-[#92400e]">
                      🛡️ 利润防线 2：仅限柜台自取
                    </p>
                    <p className="mt-0.5 text-[#78350f]">
                      只给零抽成的现场自取客，避免外卖高抽成加折扣双亏。
                    </p>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={promosConfig.subjectToAvailability}
                    onChange={(e) =>
                      setPromosConfig({
                        ...promosConfig,
                        subjectToAvailability: e.target.checked,
                      })
                    }
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#b8251c]"
                  />
                  <div className="text-xs">
                    <p className="font-black text-[#92400e]">
                      🛡️ 利润防线 3：每日现做售完即止
                    </p>
                    <p className="mt-0.5 text-[#78350f]">
                      符合英国消法提示：茶叶蛋/卤肉/豆奶当批售完即可暂停，不兜底赔礼。
                    </p>
                  </div>
                </label>
              </div>

              {/* Individual Toggleable High-Margin Promos */}
              {(
                [
                  {
                    key: "studentAndNhs",
                    badge: "🎓 学生证 & Blue Light / NHS 医护专享",
                    whyItHelps:
                      "英国本地最认可 Blue Light Card（医护/警消）与学生证，用高毛利饮品换购引流，主食一分不降。",
                  },
                  {
                    key: "offPeakHappyHour",
                    badge: "☕ 周一至周四 14:30–17:00 午后茶歇",
                    whyItHelps:
                      "英国用 Afternoon Treat 比酒类 Happy Hour 更地道；饭点原价照卖，只填充下午闲时厨房产能。",
                  },
                  {
                    key: "highMarginAddOn",
                    badge: "🥟 满 £10 超值热食加价购",
                    whyItHelps:
                      "把单点 £11–£12 的客人顺手拉高到 £14–£15，煎饺与茶蛋加购人工几乎为零。",
                  },
                  {
                    key: "duoShareDeal",
                    badge: "🤝 两人同行拼单礼（Order Together）",
                    whyItHelps:
                      "老客带新客一单变两份主食（£22+），送 1 杯成本约 £0.6 的饮品，大幅拉升客单价。",
                  },
                  {
                    key: "groupPreOrder",
                    badge: "👥 宿舍 / 办公室 4 份起团购自取礼",
                    whyItHelps:
                      "撬动 UCL 社团/办公室集体自取大单（£50+），比在配送平台被抽 30% 佣金划算得多。",
                  },
                  {
                    key: "socialCheckInBonus",
                    badge: "📸 IG / 小红书 / TikTok 实拍打卡礼",
                    whyItHelps:
                      "严守英国新《DMCC Act》及 Google 政策：不换购 Google 好评，仅鼓励社交实拍 @jian_bing_liu，安全无违规风险。",
                  },
                ] as Array<{
                  key: Exclude<
                    keyof StorePromotionsConfig,
                    | "bannerEnabled"
                    | "enforceSinglePromoPerOrder"
                    | "walkInCounterOnly"
                    | "subjectToAvailability"
                  >;
                  badge: string;
                  whyItHelps: string;
                }>
              ).map((meta) => {
                const rule: StorePromoRuleItem = promosConfig[meta.key];
                const updateRule = (patch: Partial<StorePromoRuleItem>) => {
                  setPromosConfig({
                    ...promosConfig,
                    [meta.key]: { ...rule, ...patch },
                  });
                };
                return (
                  <div
                    key={meta.key}
                    className={`rounded-2xl border p-4 transition-colors ${
                      rule.enabled
                        ? "border-[#86efac] bg-[#f8fff9]"
                        : "border-[#e3e3e3] bg-[#fafafa]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-black text-[#1a1a1a]">
                          {meta.badge}
                        </p>
                        <p className="mt-0.5 text-xs font-medium text-[#616161]">
                          💡 经营原理：{meta.whyItHelps}
                        </p>
                      </div>
                      <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full border border-[#d4d4d4] bg-white px-3 py-1 text-xs font-bold">
                        <input
                          type="checkbox"
                          checked={rule.enabled}
                          onChange={(e) =>
                            updateRule({ enabled: e.target.checked })
                          }
                          className="h-4 w-4 accent-[#15803d]"
                        />
                        <span>{rule.enabled ? "已开启" : "已关闭"}</span>
                      </label>
                    </div>

                    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                      <div>
                        <span className="text-[11px] font-bold text-[#303030]">
                          优惠规则（中文展示给顾客）
                        </span>
                        <input
                          type="text"
                          value={rule.offerText.zh}
                          onChange={(e) =>
                            updateRule({
                              offerText: { ...rule.offerText, zh: e.target.value },
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-[#c9cccf] bg-white px-2.5 py-1.5 text-xs text-[#1a1a1a]"
                        />
                      </div>
                      <div>
                        <span className="text-[11px] font-bold text-[#303030]">
                          Offer Copy (English)
                        </span>
                        <input
                          type="text"
                          value={rule.offerText.en}
                          onChange={(e) =>
                            updateRule({
                              offerText: { ...rule.offerText, en: e.target.value },
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-[#c9cccf] bg-white px-2.5 py-1.5 text-xs text-[#1a1a1a]"
                        />
                      </div>
                      <div>
                        <span className="text-[11px] font-bold text-[#303030]">
                          限制条件 / 防薅条款（中文）
                        </span>
                        <input
                          type="text"
                          value={rule.guardrail.zh}
                          onChange={(e) =>
                            updateRule({
                              guardrail: { ...rule.guardrail, zh: e.target.value },
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-[#c9cccf] bg-white px-2.5 py-1.5 text-xs text-[#1a1a1a]"
                        />
                      </div>
                      <div>
                        <span className="text-[11px] font-bold text-[#303030]">
                          Conditions (English)
                        </span>
                        <input
                          type="text"
                          value={rule.guardrail.en}
                          onChange={(e) =>
                            updateRule({
                              guardrail: { ...rule.guardrail, en: e.target.value },
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-[#c9cccf] bg-white px-2.5 py-1.5 text-xs text-[#1a1a1a]"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="submit"
              disabled={!writable || isSavingConfig}
              className="inline-flex items-center gap-2 rounded-xl bg-[#1a1a1a] px-6 py-3.5 text-sm font-black text-white shadow-sm hover:bg-[#303030] disabled:opacity-50"
            >
              {isSavingConfig ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <Ticket className="h-4 w-4" />
              保存全部活动与保护规则
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
