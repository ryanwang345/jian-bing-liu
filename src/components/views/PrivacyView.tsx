"use client";

import Link from "next/link";
import { ArrowLeft, Cookie, Lock, Mail, Phone, ShieldCheck } from "lucide-react";
import { phoneToTelHref, useSiteContent } from "@/components/SiteContentProvider";
import { useLocale } from "@/lib/i18n";

export function PrivacyView() {
  const { isTraditional, zhText, pick } = useLocale();
  const { store } = useSiteContent();
  const phoneHref = phoneToTelHref(store.phoneDisplay);

  const essentialCookies = [
    {
      name: "jbl_locale",
      purpose: pick(
        "记住您选择的网页语言（简体中文 / 繁體中文 / English）",
        "Remembers your selected language preference (English / Chinese)"
      ),
      duration: pick("最多 1 年（界面偏好）", "Up to 1 year (essential preference)"),
    },
    {
      name: "jbl_customer_wallet",
      purpose: pick(
        "加密签名登录凭证（HttpOnly），用于保持「我的优惠券」卡包与 15 格集点卡的登录状态",
        "Signed HttpOnly session cookie keeping you securely signed in to your My Coupons & loyalty wallet"
      ),
      duration: pick("30 天（退出登录后立即失效）", "30 days (cleared on sign-out)"),
    },
    {
      name: "jbl_coupon_device",
      purpose: pick(
        "同设备防刷券校验标识（HttpOnly），确保新客首单立减券每人、每台设备仅限领取一次",
        "HttpOnly device token used purely to prevent duplicate welcome voucher claims on the same device"
      ),
      duration: pick("90 天", "90 days"),
    },
    {
      name: "jbl_passkey_challenge / jbl_google_oauth_state",
      purpose: pick(
        "仅在 Face ID / 指纹（Passkey）或 Google 一键登录过程中生成的临时防伪校验码",
        "Short-lived anti-CSRF security tokens created strictly during Passkey or Google Sign-In handshakes"
      ),
      duration: pick("5–10 分钟（登录完成后自动失效）", "5–10 minutes (cleared immediately after sign-in)"),
    },
  ];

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
            <span>{pick("隐私政策与 Cookie 声明", "Privacy & Cookie Notice")}</span>
            <span aria-hidden="true" className="text-kraft-deep">
              ·
            </span>
            <span
              lang={isTraditional ? "zh-Hant" : "zh-Hans"}
              className="font-calligraphy text-lg font-normal tracking-normal text-ink"
            >
              {zhText("英国合规")}
            </span>
          </p>
          <h1 className="mt-2 font-display text-3xl font-medium tracking-[-0.02em] text-ink sm:text-4xl">
            {pick(
              "隐私政策与 Cookie 声明（UK GDPR & PECR）",
              "Privacy & Cookie Notice (UK GDPR & PECR)"
            )}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
            {pick(
              `本隐私声明适用于「${store.nameZh}」（${store.nameEn}）官方网站、电子优惠券及集点卡服务，严格依据《英国通用数据保护条例》（UK GDPR）、《2018 年数据保护法》及《隐私与电子通信条例》（PECR）制定。`,
              `This notice explains how ${store.nameEn} handles your personal information and strictly necessary cookies when you browse jianbingliu.uk or use our digital coupon wallet and stamp card, in accordance with UK GDPR, the Data Protection Act 2018, and PECR.`
            )}
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-6 px-4 pt-10 sm:px-6 lg:px-8">
        {/* 1. Data Controller */}
        <section className="rounded-3xl border border-kraft-deep bg-white p-6 shadow-xs sm:p-8">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-cinnabar" aria-hidden="true" />
            <div className="space-y-2 text-sm leading-relaxed text-ink-muted">
              <h2 className="font-display text-lg font-bold text-ink">
                {pick("1. 数据管理方与门店联系信息", "1. Data Controller")}
              </h2>
              <p>
                {pick(
                  `经营主体为 ${store.nameZh}（${store.nameEn}），门店位于 ${store.addressZh}（${store.street}, ${store.locality} ${store.postalCode}, United Kingdom）。如您对个人隐私有任何疑问，或需要查询、修改、注销账号资料，请在营业时间内致电 `,
                  `${store.nameEn}, trading from ${store.street}, ${store.locality} ${store.postalCode}, United Kingdom. If you have any privacy questions or wish to exercise your data rights, please call us during opening hours on `
                )}
                <a
                  href={phoneHref}
                  className="font-semibold text-cinnabar underline underline-offset-2"
                >
                  {store.phoneDisplay}
                </a>
                {pick("，或到店柜台直接联系店主。", " or speak with the owner at the counter.")}
              </p>
            </div>
          </div>
        </section>

        {/* 2. Personal Data & Lawful Basis */}
        <section className="rounded-3xl border border-kraft-deep bg-white p-6 shadow-xs sm:p-8">
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-cinnabar" aria-hidden="true" />
            <div className="space-y-3 text-sm leading-relaxed text-ink-muted">
              <h2 className="font-display text-lg font-bold text-ink">
                {pick("2. 我们收集的信息及合法处理依据", "2. What Personal Data We Collect & Lawful Basis")}
              </h2>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong className="text-ink">
                    {pick("电子优惠券与 15 格集点卡：", "Digital Vouchers & 15-Stamp Loyalty Card:")}
                  </strong>{" "}
                  {pick(
                    "包括您填写的称呼（选填）、电子邮箱、专属券码、集点进度以及到店核销记录。此项处理依据 UK GDPR 第 6(1)(b) 条（为您发放优惠券与兑换集点奖励）及第 6(1)(f) 条正当利益（防止单人恶意重复领券）。",
                    "Your optional display name, email address, voucher codes, stamp card progress, and counter redemption timestamps. Processed under UK GDPR Art. 6(1)(b) (providing the voucher/loyalty service you requested) and Art. 6(1)(f) (legitimate interest in preventing abuse and duplicate voucher claims)."
                  )}
                </li>
                <li>
                  <strong className="text-ink">
                    {pick("会员账号与安全登录凭据：", "Member Account Security:")}
                  </strong>{" "}
                  {pick(
                    "包括您的用户名、经过加盐 PBKDF2-SHA256 单向哈希处理的密码（系统绝不保存明文密码）、手机/电脑绑定的 Passkey（FIDO2 公钥，指纹或面容信息始终保留在您的设备本地），以及在您选用 Google 一键登录时由 Google 提供的已验证邮箱和账号标识。",
                    "Username, salted PBKDF2-SHA256 password hash (plain-text passwords are never stored), device FIDO2 Passkey public keys (biometric data never leaves your device), and if you choose Google Sign-In, the verified email and Google subject identifier."
                  )}
                </li>
                <li>
                  <strong className="text-ink">
                    {pick("新品及老客福利通知（默认不勾选，纯属自愿）：", "Seasonal Offers Email (Strictly Optional Opt-In):")}
                  </strong>{" "}
                  {pick(
                    "依据 UK GDPR 第 6(1)(a) 条及英国 PECR 第 22 条，仅当您主动勾选同意接收时，我们才可能不定期发送新品上市或老客专享券通知。不勾选完全不影响正常领券与集点；您也可随时进入「我的优惠券 → 账号设置」取消勾选并保存，立即退订。",
                    "Under UK GDPR Art. 6(1)(a) and PECR Reg. 22, marketing boxes are never pre-ticked. We only send seasonal Camden specials or loyalty drops if you explicitly opt in. You can still claim vouchers without opting in, and you can withdraw consent at any time inside My Coupons → Settings."
                  )}
                </li>
              </ul>
              <p>
                {pick(
                  "我们承诺绝不向任何第三方出售或出租您的个人信息。网站与数据库托管于 Cloudflare 安全基础设施之上；如启用优惠券邮件凭证发送功能，仅通过加密邮件服务（如 Resend）向您寄送您主动申领的电子券。",
                  "We never sell or rent your personal data. Our website and database are hosted securely on Cloudflare; where transactional voucher emails are enabled, emails are dispatched via encrypted mail infrastructure strictly to deliver your requested coupon."
                )}
              </p>
            </div>
          </div>
        </section>

        {/* 3. Cookies & Local Storage (UK PECR) */}
        <section className="rounded-3xl border border-kraft-deep bg-white p-6 shadow-xs sm:p-8">
          <div className="flex items-start gap-3">
            <Cookie className="mt-0.5 h-5 w-5 shrink-0 text-cinnabar" aria-hidden="true" />
            <div className="w-full space-y-3 text-sm leading-relaxed text-ink-muted">
              <h2 className="font-display text-lg font-bold text-ink">
                {pick("3. Cookie 与本地缓存说明（PECR 合规）", "3. Cookies, Local Storage & Third-Party Embeds")}
              </h2>
              <p>
                {pick(
                  "本网站不使用任何跨站广告追踪、用户画像分析或第三方营销 Cookie，仅使用保证网页语言切换、会员登录及防刷券所必需的第一方 Cookie 与浏览器本地存储（在英国 PECR 法规中属于功能「严格必要类」，因此无需弹出繁琐的广告追踪同意弹窗）。",
                  "We do not use advertising trackers, behavioural analytics, or marketing cookies. Under the UK Privacy and Electronic Communications Regulations (PECR), strictly necessary first-party cookies used solely to deliver the service you request are as follows:"
                )}
              </p>
              <div className="overflow-x-auto rounded-2xl border border-kraft-deep/80">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-kraft/60 text-ink">
                    <tr>
                      <th className="px-4 py-2.5 font-bold">
                        {pick("Cookie 名称", "Cookie Name")}
                      </th>
                      <th className="px-4 py-2.5 font-bold">
                        {pick("用途（功能必需）", "Strictly Necessary Purpose")}
                      </th>
                      <th className="px-4 py-2.5 font-bold">
                        {pick("保存时长", "Retention")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-kraft-deep/60">
                    {essentialCookies.map((c) => (
                      <tr key={c.name}>
                        <td className="px-4 py-2.5 font-mono font-semibold text-ink">
                          {c.name}
                        </td>
                        <td className="px-4 py-2.5">{c.purpose}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap">{c.duration}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs leading-relaxed">
                {pick(
                  "第三方组件说明：「到店导航」页面嵌入了 Google 地图以便查找路线，首页社媒专区可能嵌入 Instagram / TikTok / Threads 的公开帖子组件。加载上述第三方组件或跳转至饭团外卖下单时，相关平台将按照各自隐私与 Cookie 政策处理访问信息。",
                  "Third-party embeds & external links: Our Visit Us page embeds Google Maps for Camden Road directions, and our homepage showcase may display official Instagram/TikTok/Threads embeds. Clicking through to external services such as Fantuan Delivery is governed by those third-party providers' own privacy policies."
                )}
              </p>
            </div>
          </div>
        </section>

        {/* 4. Data Retention & UK GDPR Rights */}
        <section className="rounded-3xl border border-kraft-deep bg-white p-6 shadow-xs sm:p-8">
          <div className="flex items-start gap-3">
            <Mail className="mt-0.5 h-5 w-5 shrink-0 text-cinnabar" aria-hidden="true" />
            <div className="space-y-2.5 text-sm leading-relaxed text-ink-muted">
              <h2 className="font-display text-lg font-bold text-ink">
                {pick("4. 资料保存期限与您的英国 GDPR 权利", "4. Data Retention & Your Rights Under UK GDPR")}
              </h2>
              <p>
                {pick(
                  "在您的会员卡包使用期间，我们会保留相应的电子券与集点进度记录，确保您随时到店都能正常累积印章和兑换奖励；如账号长期停用或您主动提出删除申请，我们将在合理期限内清除您的可识别个人资料。",
                  "Your voucher and stamp card records are retained while your member wallet remains active so you keep your earned stamps and rewards. Expired/unclaimed records may be periodically purged or anonymised."
                )}
              </p>
              <p>
                {pick(
                  `根据 UK GDPR，您享有查阅、更正、删除个人数据以及随时撤回营销同意的权利。您可直接前往「我的优惠券 → 账号设置」修改昵称、退订邮件通知或移除 Passkey；如需注销整个卡包账号，欢迎致电 ${store.phoneDisplay} 与我们联系办理。`,
                  `Under UK GDPR, you have the right to request access to, correction of, or erasure of your personal data, and to withdraw marketing consent at any time. Update preferences or remove Passkeys directly in My Coupons → Settings, or call ${store.phoneDisplay} to request full account erasure.`
                )}
              </p>
              <p className="text-xs">
                {pick(
                  "如对我们处理个人资料的方式仍有疑虑，您有权向英国数据隐私监管机构——信息专员办公室（ICO · ico.org.uk）提出申诉；当然，我们非常欢迎您先直接致电门店，让我们第一时间为您妥善解决。",
                  "You also have the right to lodge a complaint with the UK supervisory authority, the Information Commissioner's Office (ICO, ico.org.uk), though we always welcome the chance to resolve concerns directly first."
                )}
              </p>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs font-semibold">
          <Link href="/terms" className="text-cinnabar hover:underline">
            {pick("查看服务条款、促销规则与过敏原提示 →", "Read Terms, Promotions & Allergen Notice →")}
          </Link>
          <span className="inline-flex items-center gap-1.5 text-ink-soft">
            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
            {store.phoneDisplay} · {store.street}, {store.postalCode}
          </span>
        </div>
      </div>
    </div>
  );
}
