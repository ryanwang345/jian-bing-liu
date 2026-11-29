"use client";

import {
  Clock,
  GraduationCap,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Users,
  Utensils,
} from "lucide-react";
import { useSiteContent } from "@/components/SiteContentProvider";
import { useLocale } from "@/lib/i18n";

interface PromoDealsBandProps {
  compact?: boolean;
}

export function PromoDealsBand({ compact = false }: PromoDealsBandProps) {
  const { t, pick } = useLocale();
  const { storePromos } = useSiteContent();

  if (!storePromos?.bannerEnabled) return null;

  const cards = [
    {
      key: "student",
      data: storePromos.studentAndNhs,
      icon: GraduationCap,
      badge: pick("学生 / NHS / Blue Light", "Student & Blue Light"),
    },
    {
      key: "offpeak",
      data: storePromos.offPeakHappyHour,
      icon: Clock,
      badge: pick("工作日午后错峰", "Afternoon Treat"),
    },
    {
      key: "addon",
      data: storePromos.highMarginAddOn,
      icon: Utensils,
      badge: pick("超值加价购", "£3 Side Upgrade"),
    },
    {
      key: "duo",
      data: storePromos.duoShareDeal,
      icon: Users,
      badge: pick("好友结伴拼单", "Order Together"),
    },
    {
      key: "group",
      data: storePromos.groupPreOrder,
      icon: ShoppingBag,
      badge: pick("4 份起团购自取", "Group Pickup (4+)"),
    },
    {
      key: "checkin",
      data: storePromos.socialCheckInBonus,
      icon: Share2,
      badge: pick("社媒打卡礼", "Social Tag Perk"),
    },
  ].filter((item) => item.data?.enabled);

  if (cards.length === 0) return null;

  const protectionTerms = [
    storePromos.walkInCounterOnly
      ? pick("仅限到店柜台自取", "Walk-in collection only")
      : null,
    storePromos.enforceSinglePromoPerOrder
      ? pick("每单限享 1 项不叠加", "1 offer per order")
      : null,
    storePromos.subjectToAvailability
      ? pick("每日现做售完即止", "While daily batches last")
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section
      aria-label={pick("到店点餐专属福利活动", "In-Store Counter Promotions")}
      className={
        compact
          ? "mt-6 rounded-2xl border border-[#e6d2ae] bg-[#fbf6ec] p-4 sm:p-6"
          : "mt-8 rounded-[26px] border border-[#e6d2ae] bg-[#fbf6ec] p-5 shadow-2xs sm:p-7"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cinnabar text-parchment shadow-2xs">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-ink sm:text-xl">
              {pick("124 Camden 门店现场福利活动", "Camden Counter Special Offers")}
            </h2>
            <p className="text-xs text-ink-soft">
              {pick(
                "柜台现做点餐即可向店员出示或说明参与",
                "Ask at the counter when ordering in person"
              )}
            </p>
          </div>
        </div>

        {protectionTerms && (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-cinnabar/25 bg-white px-3 py-1 text-[11px] font-bold text-cinnabar-dark">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{protectionTerms}</span>
          </div>
        )}
      </div>

      <div
        className={`mt-4 grid gap-3 ${
          compact ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"
        }`}
      >
        {cards.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.key}
              className="flex flex-col justify-between rounded-2xl border border-[#e6d2ae]/90 bg-white p-4 shadow-2xs"
            >
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-cinnabar/10 px-2.5 py-0.5 text-[11px] font-bold text-cinnabar-dark">
                  <Icon className="h-3 w-3" aria-hidden="true" />
                  {item.badge}
                </span>
                <h3 className="mt-2 font-display text-base font-bold text-ink">
                  {t(item.data.title)}
                </h3>
                <p className="mt-1 text-xs leading-relaxed font-semibold text-cinnabar-dark sm:text-sm">
                  {t(item.data.offerText)}
                </p>
              </div>
              <p className="mt-2.5 border-t border-kraft-deep/50 pt-2 text-[11px] text-ink-soft">
                {t(item.data.guardrail)}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
