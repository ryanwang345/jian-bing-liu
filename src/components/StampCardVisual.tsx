"use client";

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Award, Check, Copy, Gift, Sparkles, Stamp } from "lucide-react";
import { useSiteContent } from "@/components/SiteContentProvider";
import type {
  StampActivityLogRecord,
  StampCardRecord,
} from "@/lib/coupon-service";
import { useLocale } from "@/lib/i18n";

interface StampCardVisualProps {
  stampCard: StampCardRecord;
  stampLogs?: StampActivityLogRecord[];
}

const STAMP_TILTS = [
  "-rotate-6",
  "rotate-3",
  "-rotate-3",
  "rotate-6",
  "-rotate-2",
  "rotate-4",
  "-rotate-4",
  "rotate-2",
  "-rotate-5",
  "rotate-5",
  "-rotate-3",
  "rotate-6",
  "-rotate-6",
  "rotate-2",
  "-rotate-2",
];

function RedRoundSealStamp({ rotateClass }: { rotateClass: string }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none relative inline-flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#c8281e]/90 bg-[#fff5f4]/75 shadow-2xs sm:h-12 sm:w-12 ${rotateClass}`}
    >
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-dashed border-[#c8281e]/80 text-[10px] font-black leading-none tracking-tight text-[#b8251c] sm:h-10 sm:w-10">
        煎饼刘
      </span>
    </span>
  );
}

export function StampCardVisual({
  stampCard,
  stampLogs = [],
}: StampCardVisualProps) {
  const { isZh, zhText, pick } = useLocale();
  const { loyaltyStampCard } = useSiteContent();
  const [stampQrUrl, setStampQrUrl] = useState<string | null>(null);
  const [copiedCardCode, setCopiedCardCode] = useState(false);

  const milestones = loyaltyStampCard.milestones;
  const milestoneBySlot = useMemo(() => {
    const map = new Map<number, (typeof milestones)[number]>();
    for (const m of milestones) {
      map.set(m.slot, m);
    }
    return map;
  }, [milestones]);

  useEffect(() => {
    if (!stampCard.cardCode) return;
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://jianbingliu.uk";
    const stampUrl = `${origin}/admin/coupons?stamp=${encodeURIComponent(stampCard.cardCode)}`;

    let cancelled = false;
    void QRCode.toDataURL(stampUrl, {
      width: 220,
      margin: 2,
      color: { dark: "#1c1816", light: "#ffffff" },
    })
      .then((url) => {
        if (!cancelled) setStampQrUrl(url);
      })
      .catch(() => {
        if (!cancelled) setStampQrUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [stampCard.cardCode]);

  const handleCopyCardCode = async () => {
    try {
      await navigator.clipboard.writeText(stampCard.cardCode);
      setCopiedCardCode(true);
      window.setTimeout(() => setCopiedCardCode(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const nextMilestone = loyaltyStampCard.milestones.find(
    (m) => stampCard.cycleStamps < m.slot
  );
  const stampsNeededForNext = nextMilestone
    ? nextMilestone.slot - stampCard.cycleStamps
    : 0;

  return (
    <div className="space-y-5">
      {/* Main Physical-Paper-Inspired 15-Slot Card */}
      <div className="overflow-hidden rounded-[26px] border-2 border-[#d8c4a0] bg-[#fbf6ec] shadow-[0_14px_38px_-12px_rgba(28,24,22,0.16)]">
        {/* Card Header Band */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#1c1816]/15 bg-[#f4e9d6] px-5 py-4 sm:px-7">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-cinnabar px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                <Stamp className="h-3 w-3" />
                {pick(
                  `集点卡 · 第 ${stampCard.cycleNumber} 轮`,
                  `Stamp Card · Round ${stampCard.cycleNumber}`
                )}
              </span>
              <span className="font-mono text-xs font-bold text-ink-soft">
                {stampCard.cardCode}
              </span>
            </div>
            <h2 className="mt-1.5 font-display text-xl font-extrabold text-ink sm:text-2xl">
              {pick(
                "煎饼刘 · 到店集章换美食（15 格）",
                "Jian Bing Liu · 15-Stamp Food Rewards"
              )}
            </h2>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-[#d8c4a0] bg-white px-4 py-2 text-right shadow-2xs">
            <div>
              <p className="text-[11px] font-semibold text-ink-soft">
                {pick("本轮已集", "Stamps")}
              </p>
              <p className="font-mono text-xl font-black tabular-nums text-cinnabar sm:text-2xl">
                {stampCard.cycleStamps}
                <span className="text-sm font-bold text-ink-soft"> / 15</span>
              </p>
            </div>
            <div className="h-8 w-px bg-[#e8dcc7]" />
            <div>
              <p className="text-[11px] font-semibold text-ink-soft">
                {pick("累计总印章", "Lifetime")}
              </p>
              <p className="font-mono text-lg font-extrabold tabular-nums text-ink">
                {stampCard.totalStamps}
              </p>
            </div>
          </div>
        </div>

        {/* Next Reward Progress Banner */}
        <div className="border-b border-[#e4d5bc] bg-white/80 px-5 py-2.5 text-xs font-semibold text-ink sm:px-7">
          {stampCard.cycleStamps >= 15 ? (
            <span className="inline-flex items-center gap-1.5 text-jade">
              <Sparkles className="h-4 w-4" />
              {pick(
                `🎉 恭喜本轮 15 格已全部集满！全部奖品券已自动发放到你的「未使用过」卡包，下次消费盖章将自动开启第 ${stampCard.cycleNumber + 1} 轮！`,
                `🎉 All 15 stamps collected! Check your Unused vouchers tab — next visit starts Round ${stampCard.cycleNumber + 1}.`
              )}
            </span>
          ) : nextMilestone ? (
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <Gift className="h-4 w-4 text-cinnabar" />
              {pick(
                `再集 ${stampsNeededForNext} 个章（到达第 ${nextMilestone.slot} 格）即可自动解锁：`,
                `${stampsNeededForNext} more stamp${stampsNeededForNext === 1 ? "" : "s"} (Slot ${nextMilestone.slot}) unlocks: `
              )}
              <strong className="text-cinnabar">
                {isZh
                  ? zhText(nextMilestone.discountLabelZh)
                  : nextMilestone.discountLabelEn}
              </strong>
            </span>
          ) : null}
        </div>

        {/* Body: Left 3×5 Grid + Right Rules & QR Code */}
        <div className="grid gap-6 p-5 lg:grid-cols-12 sm:p-7">
          {/* LEFT: Authentic 3 × 5 Physical-Grid Stamp Table */}
          <div className="lg:col-span-7">
            <div className="grid grid-cols-5 overflow-hidden rounded-2xl border-2 border-[#1c1816] bg-white shadow-sm">
              {Array.from({ length: 15 }, (_, idx) => {
                const slotNum = idx + 1;
                const isStamped = slotNum <= stampCard.cycleStamps;
                const isNextSlot = slotNum === stampCard.cycleStamps + 1;
                const milestone = milestoneBySlot.get(slotNum);
                const tiltClass = STAMP_TILTS[idx % STAMP_TILTS.length];

                return (
                  <div
                    key={slotNum}
                    className={`relative flex min-h-[78px] flex-col items-center justify-center border-r border-b border-[#1c1816]/85 p-1.5 text-center transition-colors last:border-r-0 [&:nth-child(5n)]:border-r-0 [&:nth-child(n+11)]:border-b-0 sm:min-h-[92px] ${
                      milestone
                        ? isStamped
                          ? "bg-[#fff4e0]"
                          : "bg-[#fffaf0]"
                        : isNextSlot
                          ? "bg-[#fef2f2]/70"
                          : "bg-white"
                    }`}
                  >
                    {/* Grid Number OR Milestone Reward Title */}
                    {milestone ? (
                      <div className="flex flex-col items-center justify-center px-0.5">
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-cinnabar/12 px-1.5 py-0.5 text-[9px] font-black text-cinnabar uppercase">
                          <Award className="h-2.5 w-2.5" />
                          {slotNum}
                        </span>
                        <span className="mt-1 text-[11px] font-black leading-tight text-ink sm:text-xs">
                          {isZh
                            ? zhText(milestone.shortBadgeZh)
                            : milestone.shortBadgeEn}
                        </span>
                      </div>
                    ) : (
                      <span
                        className={`font-display text-2xl font-black italic tracking-tight sm:text-3xl ${
                          isStamped ? "text-[#1c1816]/35" : "text-[#1c1816]"
                        }`}
                      >
                        {slotNum}
                      </span>
                    )}

                    {/* Stamped Crimson Round Ink Seal Overlay */}
                    {isStamped && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <RedRoundSealStamp rotateClass={tiltClass} />
                      </div>
                    )}

                    {/* Subtle "Next" cue for upcoming empty cell */}
                    {!isStamped && isNextSlot && (
                      <span className="mt-0.5 text-[9px] font-bold tracking-wide text-cinnabar">
                        {pick("下一格", "NEXT")}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            <p className="mt-2.5 text-center text-[11px] text-ink-soft">
              {pick(
                "💡 每逢第 5、10、15 格盖章后，对应免费美食/立减券将自动发放到你上方的「未使用过」列表！",
                "💡 Reaching Slots 5, 10, or 15 automatically unlocks a redeemable voucher in your Unused tab!"
              )}
            </p>
          </div>

          {/* RIGHT: QR Pass for Counter Stamping + Rules Panel */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#dfcfb2] bg-white p-4 sm:p-5 lg:col-span-5">
            <div className="text-center">
              <p className="text-xs font-extrabold tracking-wide text-cinnabar uppercase">
                {pick("到店买单出示此码集章", "Show QR at Counter to Stamp")}
              </p>

              {stampQrUrl && (
                <div className="mx-auto mt-2.5 w-fit rounded-xl border-2 border-dashed border-cinnabar/35 bg-white p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={stampQrUrl}
                    alt={`Stamp Card QR ${stampCard.cardCode}`}
                    width={148}
                    height={148}
                    className="h-36 w-36"
                  />
                </div>
              )}

              <div className="mt-2 flex items-center justify-center gap-1.5">
                <span className="font-mono text-sm font-extrabold tracking-wider text-ink">
                  {stampCard.cardCode}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyCardCode()}
                  className="rounded-md border border-kraft-deep px-2 py-0.5 text-[11px] font-semibold text-ink-soft hover:bg-kraft"
                >
                  {copiedCardCode ? (
                    <Check className="inline h-3 w-3 text-jade" />
                  ) : (
                    <Copy className="inline h-3 w-3" />
                  )}
                </button>
              </div>
            </div>

            {/* Numbered Paper-Card Style Rules */}
            <div className="border-t border-dashed border-[#dfcfb2] pt-3 text-[11px] leading-relaxed text-ink-soft">
              <p className="mb-1.5 font-extrabold text-ink">
                {pick("集点规则说明 / Card Rules：", "Card Rules / 集点规则：")}
              </p>
              <ol className="list-inside list-decimal space-y-1">
                <li>
                  {pick(
                    `到店柜台单笔消费满 £${loyaltyStampCard.minSpendPounds} 可盖 1 枚电子红印章（每单限集 1 枚）。`,
                    `Earn 1 stamp per counter order of £${loyaltyStampCard.minSpendPounds}+.`
                  )}
                </li>
                <li>
                  {pick(
                    "第 5、10、15 格奖品券自动发入卡包，不可同单多张叠加使用。",
                    "Milestones at 5, 10 & 15 unlock vouchers automatically (1 voucher per order)."
                  )}
                </li>
                <li>
                  {pick(
                    "奖品券自解锁起 90 天内有效，超出抵扣额度部分需补差价。",
                    `Reward vouchers stay valid for ${loyaltyStampCard.rewardValidDays} days; pay difference if higher.`
                  )}
                </li>
                <li>
                  {pick(
                    "仅限 Camden 柜台直接点餐，不与外卖平台订单同享。",
                    "Valid for Camden walk-in counter orders only (excludes delivery apps)."
                  )}
                </li>
              </ol>
            </div>
          </div>
        </div>
      </div>

      {/* Stamp Activity Log */}
      {stampLogs.length > 0 && (
        <div className="rounded-2xl border border-kraft-deep bg-white p-5">
          <h3 className="text-xs font-bold tracking-wide text-ink-soft uppercase">
            {pick("最近集点盖章记录", "Recent Stamp History")}
          </h3>
          <div className="mt-3 divide-y divide-kraft-deep/60">
            {stampLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col justify-between gap-1 py-2.5 text-xs sm:flex-row sm:items-center"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-extrabold ${
                      log.delta > 0
                        ? "bg-[#fee2e2] text-[#b91c1c]"
                        : "bg-[#f3f4f6] text-[#4b5563]"
                    }`}
                  >
                    {log.delta > 0 ? "+1 章" : "-1 撤销"}
                  </span>
                  <span className="font-medium text-ink">{log.note}</span>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-ink-soft">
                  {log.createdAt.replace("T", " ").slice(0, 16)} UTC
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
