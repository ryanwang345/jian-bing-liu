"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  PoundSterling,
  Scale,
  Ticket,
} from "lucide-react";
import { phoneToTelHref, useSiteContent } from "@/components/SiteContentProvider";
import { useLocale } from "@/lib/i18n";

export function TermsView() {
  const { isTraditional, zhText, pick } = useLocale();
  const { store, loyaltyStampCard } = useSiteContent();
  const phoneHref = phoneToTelHref(store.phoneDisplay);

  return (
    <div className="pb-20">
      <section className="kraft-grain border-b border-kraft-deep/80">
        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-cinnabar hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {pick("返回首页", "Back to Home")}
          </Link>
          <p className="mt-4 inline-flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-cinnabar uppercase">
            <span>{pick("消费者条款、过敏原与活动规则", "Terms, Allergens & Offer Rules")}</span>
            <span aria-hidden="true" className="text-kraft-deep">
              ·
            </span>
            <span
              lang={isTraditional ? "zh-Hant" : "zh-Hans"}
              className="font-calligraphy text-lg font-normal tracking-normal text-ink"
            >
              {zhText("公平透明")}
            </span>
          </p>
          <h1 className="mt-2 font-display text-3xl font-medium tracking-[-0.02em] text-ink sm:text-4xl">
            {pick(
              "服务条款、过敏原提示与优惠规则",
              "Terms of Use, Food Allergens & Promotion Rules"
            )}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
            {pick(
              "本页遵循英国《2014 年食品信息条例》（FSA 14 类过敏原规范）、《2015 年消费者权益法》及《2024 年数字市场、竞争与消费者法》（DMCC Act）制定，旨在确保菜品价格清晰、促销公平、食品安全告知充分。",
              "Published in line with UK Food Information Regulations 2014 (FSA 14 Allergens), the Consumer Rights Act 2015, the UK CAP Code, and the Digital Markets, Competition and Consumers Act 2024."
            )}
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-6 px-4 pt-10 sm:px-6 lg:px-8">
        {/* 1. Food Allergens, Cross-Contamination & Halal Notice */}
        <section className="rounded-3xl border-2 border-[#f59e0b]/45 bg-[#fffbeb]/70 p-6 shadow-xs sm:p-8">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#b45309]" aria-hidden="true" />
            <div className="space-y-3 text-sm leading-relaxed text-ink-muted">
              <h2 className="font-display text-lg font-bold text-ink">
                {pick(
                  "1. 食品过敏原、交叉接触与清真/素食说明（FSA 14 类标准）",
                  "1. Allergens, Cross-Contamination & Dietary Preparation (UK FSA)"
                )}
              </h2>
              <p>
                {pick(
                  "本店后厨日常现制餐品时使用或存放多种常见致敏食材，主要包括：含麸质谷物（小麦）、鸡蛋、芝麻、大豆、奶类及乳制品、甲壳类（鲜虾）、树坚果（如开心果、榛子酱 Nutella）；部分复合酱汁与卤料亦可能含有微量花生、芥末、芹菜、软体动物或二氧化硫（亚硫酸盐）。",
                  "Our Camden Road kitchen freshly prepares dishes containing or handling multiple regulated UK allergens, including cereals containing gluten (wheat), eggs, sesame, soya, milk/dairy, crustaceans (king prawns), and tree nuts (pistachio & hazelnut spread), and ingredients that may contain traces of peanuts, mustard, celery, molluscs, or sulphites."
                )}
              </p>
              <p className="font-medium text-ink">
                {pick(
                  "⚠️ 共用厨具与防交叉接触提示：本店操作间面积紧凑，铁板、煎锅及备餐台面为日常共用。尽管我们注重常规清洁与原料分放，但仍无法保证任何餐品 100% 不含微量过敏原残留。",
                  "⚠️ Shared kitchen notice: Because all food is prepared in a compact kitchen using shared cast-iron griddles, fryers, and preparation surfaces, while we take reasonable care, we cannot guarantee any dish is 100% free from allergen traces."
                )}
              </p>
              <p>
                {pick(
                  `清真与素食提示：本店清真牛肉及鸡肉产品均选用清真认证肉类食材，但同一厨房亦会制作烤鸭及猪肉卤肉等非清真菜品，纯素（Vegan）菜品亦处于共用厨房环境。如您对任何食材过敏或对分厨隔离有严格要求，点餐前请务必致电 ${store.phoneDisplay} 或当面告知柜台店员。`,
                  `Halal & vegan note: Our Halal beef and chicken items use Halal-certified meat suppliers, but our kitchen also prepares non-Halal dishes such as roast duck and braised pork. Please speak to our counter team or call ${store.phoneDisplay} before ordering if you have a food allergy or strict separation requirement.`
                )}
              </p>
            </div>
          </div>
        </section>

        {/* 2. UK Pricing Transparency */}
        <section className="rounded-3xl border border-kraft-deep bg-white p-6 shadow-xs sm:p-8">
          <div className="flex items-start gap-3">
            <PoundSterling className="mt-0.5 h-5 w-5 shrink-0 text-cinnabar" aria-hidden="true" />
            <div className="space-y-2.5 text-sm leading-relaxed text-ink-muted">
              <h2 className="font-display text-lg font-bold text-ink">
                {pick("2. 明码标价、外带服务属性与外卖平台说明", "2. Pricing Transparency, Takeaway Service & Delivery Platforms")}
              </h2>
              <p>
                {pick(
                  `官网菜单价格均以英镑（GBP £）标示并已包含适用增值税（VAT），到店柜台点餐自取无任何隐形附加费。${store.nameZh} 仅提供到店自取外带（Takeaway）与第三方无接触配送，暂不设堂食座位。`,
                  `All in-store counter prices are displayed in Pounds Sterling (£ GBP), inclusive of VAT where applicable, with no hidden counter surcharges. ${store.nameEn} operates takeaway collection and no-contact delivery only (no dine-in seating).`
                )}
              </p>
              <p>
                {pick(
                  "若您选择饭团外卖（Fantuan）等第三方平台下单，商品平台价、配送费与服务费均由对应平台独立制定并收取；官网电子优惠券及门店现场促销均不适用于第三方外卖订单。",
                  "When ordering via third-party delivery apps (such as Fantuan), platform menu pricing, delivery fees, and service charges are set and collected separately by that platform."
                )}
              </p>
            </div>
          </div>
        </section>

        {/* 3. Digital Coupons, Stamp Card & In-Store Promos Rules */}
        <section className="rounded-3xl border border-kraft-deep bg-white p-6 shadow-xs sm:p-8">
          <div className="flex items-start gap-3">
            <Ticket className="mt-0.5 h-5 w-5 shrink-0 text-cinnabar" aria-hidden="true" />
            <div className="space-y-2.5 text-sm leading-relaxed text-ink-muted">
              <h2 className="font-display text-lg font-bold text-ink">
                {pick("3. 电子优惠券、15 格集点卡及门店活动规则", "3. Vouchers, 15-Stamp Card & Promotional Offer Terms")}
              </h2>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  {pick(
                    `仅限到店柜台自取：官网新客立减券、${loyaltyStampCard.milestones.length > 0 ? "15 格集点卡奖品券" : "集点卡"}以及门店展示的各项专享福利（包括学生 / Blue Light / NHS 医护换购、周一至周四 14:30–17:00 午后茶歇、满 £10 加购小食、两人同行拼单及 4 份起团购自取），均仅限到 124 Camden Rd 柜台点单自取时享用。`,
                    `Walk-in counter only: Digital welcome vouchers, 15-stamp loyalty rewards, and displayed in-store promotions (Student & Blue Light / NHS Drink Upgrade, Mon–Thu 14:30–17:00 Afternoon Treat, £3 Side Upgrade, Order Together, and Group Pickup 4+) apply exclusively to direct walk-in counter orders at 124 Camden Rd.`
                  )}
                </li>
                <li>
                  {pick(
                    "每单限用 1 项且不可兑现：同一笔订单只能享受一项优惠（电子券不可多张叠加，亦不可与学生换购、午后茶歇或拼单等活动同享）；所有折扣与赠品均不折换现金、不找零、不可转让。",
                    "One offer per order & no cash value: Only one voucher or promotional offer may be applied per transaction. Offers have no cash value, cannot be exchanged for cash, and cannot be combined with other discounts or third-party delivery apps."
                  )}
                </li>
                <li>
                  {pick(
                    "每日现做，售完即止：所有特惠饮品及加购/赠送小食均视当日新鲜备货供应情况而定，当批售罄即止。",
                    "Subject to availability: All discounted sides, drinks, and promotional dishes are prepared fresh daily and offered while daily batches last."
                  )}
                </li>
                <li>
                  {pick(
                    "公平核销原则：新客首单券每位顾客及每台设备限领 1 次；若系统检测到恶意批量刷券或违规转卖行为，门店有权取消对应券码并拒绝核销。",
                    "Fair use: Welcome vouchers are strictly limited to 1 per customer/device. We reserve the right to decline or void vouchers where automated abuse or duplicate claims are detected."
                  )}
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* 4. Honest Reviews & Applicable Law */}
        <section className="rounded-3xl border border-kraft-deep bg-white p-6 shadow-xs sm:p-8">
          <div className="flex items-start gap-3">
            <Scale className="mt-0.5 h-5 w-5 shrink-0 text-cinnabar" aria-hidden="true" />
            <div className="space-y-2 text-sm leading-relaxed text-ink-muted">
              <h2 className="font-display text-lg font-bold text-ink">
                {pick("4. 食客评价真实性与适用法律", "4. Authentic Reviews & Governing Law")}
              </h2>
              <p>
                {pick(
                  "页面中所展示的 Google 地图、Instagram、TikTok 与 Reddit 食客评价均源自真实公开反馈。本店恪守真实评价准则，从不花钱刷单，也绝不要求顾客必须给予好评才换取赠品（现场社交实拍打卡礼仅需自愿分享日常实拍并 @jian_bing_liu，不限评价倾向）。",
                  "Customer reviews quoted on this website come from genuine public posts on Google Maps, Instagram, TikTok, Reddit, and Fantuan. In compliance with the UK DMCC Act 2024, we never buy fake reviews or offer incentives conditional on positive review ratings — our social Story check-in perk rewards authentic meal photo tags (@jian_bing_liu) regardless of opinion."
                )}
              </p>
              <p className="text-xs">
                {pick(
                  "本页面所有条款及与使用本网站相关的争议，均受英格兰与威尔士法律管辖。",
                  "These terms and any dispute arising from your use of this website are governed by the laws of England and Wales."
                )}
              </p>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs font-semibold">
          <Link href="/privacy" className="text-cinnabar hover:underline">
            {pick("← 查看隐私政策与 Cookie 声明", "← Read Privacy & Cookie Notice")}
          </Link>
          <a href={phoneHref} className="text-ink-soft hover:text-cinnabar">
            {pick("如有疑问请致电：", "Questions? Call ")}{store.phoneDisplay}
          </a>
        </div>
      </div>
    </div>
  );
}
