"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  Fingerprint,
  History,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Stamp,
  Ticket,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  XCircle,
} from "lucide-react";
import { useSiteContent } from "@/components/SiteContentProvider";
import { PromoDealsBand } from "@/components/PromoDealsBand";
import { StampCardVisual } from "@/components/StampCardVisual";
import { COUPON_LOCAL_STORAGE_KEY } from "@/components/WelcomeCouponSection";
import type {
  CouponActivityLogRecord,
  CustomerWalletSnapshot,
  WelcomeCouponRecord,
} from "@/lib/coupon-service";
import { useLocale } from "@/lib/i18n";

function base64UrlToUint8Array(input: string): Uint8Array<ArrayBuffer> {
  const padded = input
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(input.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function arrayBufferToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

interface CustomerWalletClientProps {
  initialWallet: CustomerWalletSnapshot | null;
  initialGoogleOAuthAvailable: boolean;
  initialAuthErrorCode?: string | null;
}

type WalletTab =
  | "stamps"
  | "active"
  | "redeemed"
  | "expired"
  | "history"
  | "settings";

function getAuthErrorMessage(
  code: string | null | undefined,
  pick: (zh: string, en: string) => string
): string | null {
  if (!code) return null;
  switch (code) {
    case "google_not_configured":
      return pick(
        "Google 登录尚未完成服务端配置（缺少 GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET），请先使用用户名与密码登录，或在后台配置后再试。",
        "Google Sign-In is not configured on the server yet. Please sign in with your username & password."
      );
    case "google_cancelled":
      return pick("你已取消 Google 授权登录。", "Google sign-in was cancelled.");
    case "google_state_mismatch":
    case "google_invalid_callback":
      return pick(
        "Google 登录校验已过期或无效，请重新点击「使用 Google 账号登录」。",
        "Google login verification expired. Please try again."
      );
    case "google_token_failed":
    case "google_userinfo_failed":
    case "google_network_error":
      return pick(
        "连接 Google 验证服务时发生异常，请重试或改用用户名/密码登录。",
        "Could not complete Google authentication. Please try again or use password login."
      );
    case "google_email_rejected":
      return pick(
        "你的 Google 账号缺少已验证的电子邮箱，无法登录卡包。",
        "Your Google account must provide a verified email address."
      );
    default:
      return pick(
        "登录过程发生错误，请重试。",
        "Authentication error. Please try again."
      );
  }
}

function getDaysRemaining(expiresAt: string): number {
  const iso = expiresAt.includes("T")
    ? expiresAt
    : `${expiresAt.replace(" ", "T")}Z`;
  const ms = Date.parse(iso) - Date.now();
  return Math.max(0, Math.ceil(ms / (24 * 60 * 60 * 1000)));
}

function formatDateTimeShort(raw: string | null | undefined): string {
  if (!raw) return "—";
  return raw.replace("T", " ").slice(0, 16);
}

export function CustomerWalletClient({
  initialWallet,
  initialGoogleOAuthAvailable,
  initialAuthErrorCode = null,
}: CustomerWalletClientProps) {
  const { isZh, zhText, pick } = useLocale();
  const { store, welcomeCoupon, loyaltyStampCard } = useSiteContent();

  const [wallet, setWallet] = useState<CustomerWalletSnapshot | null>(
    initialWallet
  );
  const [googleOAuthAvailable, setGoogleOAuthAvailable] = useState(
    initialGoogleOAuthAvailable
  );
  const [activeTab, setActiveTab] = useState<WalletTab>("active");
  const [selectedCode, setSelectedCode] = useState<string | null>(
    initialWallet?.coupons.find((c) => c.effectiveStatus === "active")
      ?.couponCode ??
      initialWallet?.coupons[0]?.couponCode ??
      null
  );

  // Login / Register form states
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  const [regUsername, setRegUsername] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regCustomerName, setRegCustomerName] = useState("");
  const [regMarketingOptIn, setRegMarketingOptIn] = useState(false);

  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(() =>
    getAuthErrorMessage(initialAuthErrorCode, (zh, en) =>
      isZh ? zhText(zh) : en
    )
  );

  // Live QR & clock states
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [liveClock, setLiveClock] = useState<string>("");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [claimingWelcome, setClaimingWelcome] = useState(false);
  const [liveRedeemedBanner, setLiveRedeemedBanner] =
    useState<WelcomeCouponRecord | null>(null);

  // Account & profile settings states
  const [profileUsername, setProfileUsername] = useState(
    initialWallet?.username ?? ""
  );
  const [profileName, setProfileName] = useState(
    initialWallet?.customerName ?? ""
  );
  const [profileOptIn, setProfileOptIn] = useState(
    initialWallet?.marketingOptIn ?? false
  );
  const [profileNewPassword, setProfileNewPassword] = useState("");
  const [showProfilePassword, setShowProfilePassword] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [passkeySupported, setPasskeySupported] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    setPasskeySupported(
      typeof window !== "undefined" &&
        typeof window.PublicKeyCredential !== "undefined" &&
        typeof navigator?.credentials?.create === "function" &&
        typeof navigator?.credentials?.get === "function"
    );
  }, []);

  const prevActiveCodesRef = useRef<Set<string>>(
    new Set(
      (initialWallet?.coupons ?? [])
        .filter((c) => c.effectiveStatus === "active")
        .map((c) => c.couponCode)
    )
  );

  const applyWalletUpdate = useCallback((next: CustomerWalletSnapshot) => {
    // Detect real-time counter redemption so customer's screen celebrates immediately!
    const newlyRedeemed = next.coupons.find(
      (c) =>
        c.effectiveStatus === "redeemed" &&
        prevActiveCodesRef.current.has(c.couponCode)
    );
    if (newlyRedeemed) {
      setLiveRedeemedBanner(newlyRedeemed);
    }

    prevActiveCodesRef.current = new Set(
      next.coupons
        .filter((c) => c.effectiveStatus === "active")
        .map((c) => c.couponCode)
    );

    setWallet(next);
    setProfileUsername(next.username ?? "");
    setProfileName(next.customerName);
    setProfileOptIn(next.marketingOptIn);

    setSelectedCode((prev) => {
      if (prev && next.coupons.some((c) => c.couponCode === prev)) {
        return prev;
      }
      return (
        next.coupons.find((c) => c.effectiveStatus === "active")?.couponCode ??
        next.coupons[0]?.couponCode ??
        null
      );
    });

    // Keep browser localStorage coupon badge in sync
    try {
      const primary =
        next.coupons.find((c) => c.effectiveStatus === "active") ??
        next.coupons[0];
      if (primary) {
        window.localStorage.setItem(
          COUPON_LOCAL_STORAGE_KEY,
          JSON.stringify({
            couponCode: primary.couponCode,
            customerName: primary.customerName,
            offerTitleZh: primary.offerTitleZh,
            offerTitleEn: primary.offerTitleEn,
            discountLabelZh: primary.discountLabelZh,
            discountLabelEn: primary.discountLabelEn,
            maxUses: primary.maxUses,
            usedCount: primary.usedCount,
            remainingUses: primary.remainingUses,
            expiresAt: primary.expiresAt,
            effectiveStatus: primary.effectiveStatus,
          })
        );
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const refreshWallet = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setRefreshing(true);
      try {
        const res = await fetch("/api/coupons/wallet", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          authenticated?: boolean;
          googleOAuthAvailable?: boolean;
          wallet?: CustomerWalletSnapshot | null;
        };
        if (typeof data.googleOAuthAvailable === "boolean") {
          setGoogleOAuthAvailable(data.googleOAuthAvailable);
        }
        if (data.authenticated && data.wallet) {
          applyWalletUpdate(data.wallet);
        } else if (data.authenticated === false) {
          setWallet(null);
        }
      } catch {
        // Ignore background network hiccups
      } finally {
        if (showSpinner) setRefreshing(false);
      }
    },
    [applyWalletUpdate]
  );

  // Automatic 8-second live status polling while logged in so counter scans reflect live!
  useEffect(() => {
    if (!wallet) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshWallet(false);
      }
    }, 8000);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshWallet(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [wallet, refreshWallet]);

  const activeCoupons = useMemo(
    () =>
      (wallet?.coupons ?? []).filter((c) => c.effectiveStatus === "active"),
    [wallet?.coupons]
  );
  const redeemedCoupons = useMemo(
    () =>
      (wallet?.coupons ?? []).filter((c) => c.effectiveStatus === "redeemed"),
    [wallet?.coupons]
  );
  const expiredCoupons = useMemo(
    () =>
      (wallet?.coupons ?? []).filter(
        (c) => c.effectiveStatus === "expired" || c.effectiveStatus === "void"
      ),
    [wallet?.coupons]
  );

  const focusedActiveCoupon = useMemo(() => {
    if (!activeCoupons.length) return null;
    return (
      activeCoupons.find((c) => c.couponCode === selectedCode) ??
      activeCoupons[0]
    );
  }, [activeCoupons, selectedCode]);

  // Generate QR code for currently focused active voucher
  useEffect(() => {
    if (!focusedActiveCoupon?.couponCode) {
      setQrDataUrl(null);
      return;
    }
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://jianbingliu.uk";
    const redeemUrl = `${origin}/admin/coupons?code=${encodeURIComponent(focusedActiveCoupon.couponCode)}`;

    let cancelled = false;
    void QRCode.toDataURL(redeemUrl, {
      width: 280,
      margin: 2,
      color: { dark: "#1c1816", light: "#ffffff" },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });

    return () => {
      cancelled = true;
    };
  }, [focusedActiveCoupon?.couponCode]);

  // Live London clock for active counter voucher
  useEffect(() => {
    if (!focusedActiveCoupon) return;
    const tick = () => {
      try {
        setLiveClock(
          new Intl.DateTimeFormat("en-GB", {
            timeZone: "Europe/London",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false,
          }).format(new Date())
        );
      } catch {
        setLiveClock(new Date().toTimeString().slice(0, 8));
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [focusedActiveCoupon]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);

    try {
      const res = await fetch("/api/coupons/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "login",
          identifier: loginIdentifier.trim(),
          password: loginPassword,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        wallet?: CustomerWalletSnapshot;
        messageZh?: string;
        messageEn?: string;
      };

      if (!res.ok || !data.ok || !data.wallet) {
        setAuthError(
          isZh
            ? zhText(data.messageZh || "登录失败，请检查用户名/邮箱与密码。")
            : data.messageEn || "Sign-in failed. Please check your credentials."
        );
        return;
      }

      setLoginPassword("");
      applyWalletUpdate(data.wallet);
      setActiveTab(
        data.wallet.coupons.some((c) => c.effectiveStatus === "active")
          ? "active"
          : loyaltyStampCard.enabled && data.wallet.stampCard
            ? "stamps"
            : "redeemed"
      );
    } catch {
      setAuthError(
        pick("网络异常，请稍后重试。", "Network error. Please try again.")
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);

    try {
      const res = await fetch("/api/coupons/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "register",
          username: regUsername.trim(),
          email: regEmail.trim(),
          password: regPassword,
          customerName: regCustomerName.trim(),
          marketingOptIn: regMarketingOptIn,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        wallet?: CustomerWalletSnapshot;
        messageZh?: string;
        messageEn?: string;
      };

      if (!res.ok || !data.ok || !data.wallet) {
        setAuthError(
          isZh
            ? zhText(data.messageZh || "注册失败，请检查输入信息。")
            : data.messageEn || "Could not create account."
        );
        return;
      }

      setRegPassword("");
      applyWalletUpdate(data.wallet);
      setActiveTab(
        data.wallet.coupons.some((c) => c.effectiveStatus === "active")
          ? "active"
          : "active"
      );
    } catch {
      setAuthError(
        pick("网络异常，请稍后重试。", "Network error. Please try again.")
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handlePasskeyLogin = async () => {
    if (!passkeySupported) {
      setAuthError(
        pick(
          "当前浏览器暂不支持 Passkey，请改用 Google 或账号密码登录。",
          "Passkeys are not supported in this browser. Use Google or password sign-in."
        )
      );
      return;
    }

    setPasskeyLoading(true);
    setAuthError(null);
    try {
      const optRes = await fetch("/api/coupons/passkey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: "login-options" }),
      });
      const optData = (await optRes.json()) as {
        ok?: boolean;
        options?: {
          challenge: string;
          rpId: string;
          timeout: number;
          userVerification: UserVerificationRequirement;
        };
        messageZh?: string;
        messageEn?: string;
      };
      if (!optRes.ok || !optData.ok || !optData.options) {
        setAuthError(
          isZh
            ? zhText(optData.messageZh || "初始化 Passkey 登录失败。")
            : optData.messageEn || "Could not start Passkey sign-in."
        );
        return;
      }

      const credential = (await navigator.credentials.get({
        publicKey: {
          challenge: base64UrlToUint8Array(optData.options.challenge),
          rpId: optData.options.rpId,
          timeout: optData.options.timeout,
          userVerification: optData.options.userVerification,
        },
      })) as PublicKeyCredential | null;

      if (!credential) {
        setAuthError(
          pick("未获取到生物识别凭证。", "No Passkey credential returned.")
        );
        return;
      }

      const assertion = credential.response as AuthenticatorAssertionResponse;
      const verifyRes = await fetch("/api/coupons/passkey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step: "login-verify",
          credential: {
            id: credential.id,
            rawId: arrayBufferToBase64Url(credential.rawId),
            response: {
              clientDataJSON: arrayBufferToBase64Url(assertion.clientDataJSON),
              authenticatorData: arrayBufferToBase64Url(
                assertion.authenticatorData
              ),
              signature: arrayBufferToBase64Url(assertion.signature),
            },
          },
        }),
      });
      const verifyData = (await verifyRes.json()) as {
        ok?: boolean;
        wallet?: CustomerWalletSnapshot;
        messageZh?: string;
        messageEn?: string;
      };

      if (!verifyRes.ok || !verifyData.ok || !verifyData.wallet) {
        setAuthError(
          isZh
            ? zhText(verifyData.messageZh || "Passkey 登录校验失败。")
            : verifyData.messageEn || "Passkey verification failed."
        );
        return;
      }

      applyWalletUpdate(verifyData.wallet);
      setActiveTab(
        verifyData.wallet.coupons.some((c) => c.effectiveStatus === "active")
          ? "active"
          : loyaltyStampCard.enabled && verifyData.wallet.stampCard
            ? "stamps"
            : "active"
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        setAuthError(
          pick(
            "已取消面容 / 指纹验证，或本设备尚未为本官网保存 Passkey。",
            "Passkey verification cancelled or no Passkey saved on this device."
          )
        );
      } else {
        setAuthError(
          pick("Passkey 登录异常，请重试。", "Passkey sign-in error.")
        );
      }
    } finally {
      setPasskeyLoading(false);
    }
  };

  const handlePasskeyRegister = async (fromSettings = false) => {
    if (!passkeySupported) {
      const msg = pick(
        "当前浏览器暂不支持 Passkey，请使用 Google 或密码登录。",
        "Passkeys are not supported in this browser."
      );
      if (fromSettings) {
        setSettingsMsg({ type: "error", text: msg });
      } else {
        setAuthError(msg);
      }
      return;
    }

    if (!fromSettings && !regEmail.trim()) {
      setAuthError(
        pick("请先填写您的电子邮箱地址。", "Please enter your email address first.")
      );
      return;
    }

    setPasskeyLoading(true);
    if (fromSettings) setSettingsMsg(null);
    else setAuthError(null);

    try {
      const optRes = await fetch("/api/coupons/passkey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          fromSettings
            ? { step: "register-options" }
            : {
                step: "register-options",
                email: regEmail.trim(),
                username: regUsername.trim() || undefined,
                customerName: regCustomerName.trim() || undefined,
                marketingOptIn: regMarketingOptIn,
              }
        ),
      });
      const optData = (await optRes.json()) as {
        ok?: boolean;
        options?: {
          challenge: string;
          rp: { name: string; id: string };
          user: { id: string; name: string; displayName: string };
          pubKeyCredParams: PublicKeyCredentialParameters[];
          authenticatorSelection: AuthenticatorSelectionCriteria;
          excludeCredentials?: Array<{ type: "public-key"; id: string }>;
          timeout: number;
          attestation: AttestationConveyancePreference;
        };
        messageZh?: string;
        messageEn?: string;
      };

      if (!optRes.ok || !optData.ok || !optData.options) {
        const msg = isZh
          ? zhText(optData.messageZh || "创建 Passkey 初始化失败。")
          : optData.messageEn || "Could not start Passkey setup.";
        if (fromSettings) setSettingsMsg({ type: "error", text: msg });
        else setAuthError(msg);
        return;
      }

      const opts = optData.options;
      const credential = (await navigator.credentials.create({
        publicKey: {
          challenge: base64UrlToUint8Array(opts.challenge),
          rp: opts.rp,
          user: {
            id: new TextEncoder().encode(opts.user.id),
            name: opts.user.name,
            displayName: opts.user.displayName,
          },
          pubKeyCredParams: opts.pubKeyCredParams,
          authenticatorSelection: opts.authenticatorSelection,
          excludeCredentials: (opts.excludeCredentials ?? []).map((item) => ({
            type: "public-key",
            id: base64UrlToUint8Array(item.id),
          })),
          timeout: opts.timeout,
          attestation: opts.attestation,
        },
      })) as PublicKeyCredential | null;

      if (!credential) {
        const msg = pick(
          "未能创建面容 / 指纹通行密钥。",
          "Could not create Passkey credential."
        );
        if (fromSettings) setSettingsMsg({ type: "error", text: msg });
        else setAuthError(msg);
        return;
      }

      const attestation =
        credential.response as AuthenticatorAttestationResponse & {
          getTransports?: () => string[];
        };
      const verifyRes = await fetch("/api/coupons/passkey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step: "register-verify",
          credential: {
            id: credential.id,
            rawId: arrayBufferToBase64Url(credential.rawId),
            transports:
              typeof attestation.getTransports === "function"
                ? attestation.getTransports()
                : [],
            response: {
              clientDataJSON: arrayBufferToBase64Url(
                attestation.clientDataJSON
              ),
              attestationObject: arrayBufferToBase64Url(
                attestation.attestationObject
              ),
            },
          },
        }),
      });
      const verifyData = (await verifyRes.json()) as {
        ok?: boolean;
        wallet?: CustomerWalletSnapshot;
        messageZh?: string;
        messageEn?: string;
      };

      if (!verifyRes.ok || !verifyData.ok || !verifyData.wallet) {
        const msg = isZh
          ? zhText(verifyData.messageZh || "Passkey 保存失败。")
          : verifyData.messageEn || "Failed to save Passkey.";
        if (fromSettings) setSettingsMsg({ type: "error", text: msg });
        else setAuthError(msg);
        return;
      }

      applyWalletUpdate(verifyData.wallet);
      if (fromSettings) {
        setSettingsMsg({
          type: "success",
          text: pick(
            "🛡️ 已为当前设备成功绑定 Face ID / 指纹通行密钥！下次可一键免密登录。",
            "🛡️ Passkey added to this device! You can now sign in with 1 tap."
          ),
        });
      } else {
        setActiveTab("active");
      }
    } catch (err) {
      const cancelled =
        err instanceof DOMException && err.name === "NotAllowedError";
      const msg = cancelled
        ? pick("已取消创建面容 / 指纹通行密钥。", "Passkey creation cancelled.")
        : pick(
            "当前设备可能不支持或未开启锁屏生物识别，您可使用密码或 Google 注册。",
            "Device Passkey setup failed. You can use Google or password sign-up."
          );
      if (fromSettings) setSettingsMsg({ type: "error", text: msg });
      else setAuthError(msg);
    } finally {
      setPasskeyLoading(false);
    }
  };

  const handleDeletePasskey = async (credentialId: string) => {
    setPasskeyLoading(true);
    setSettingsMsg(null);
    try {
      const res = await fetch("/api/coupons/passkey", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credentialId }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        wallet?: CustomerWalletSnapshot;
        messageZh?: string;
        messageEn?: string;
      };
      if (!res.ok || !data.ok || !data.wallet) {
        setSettingsMsg({
          type: "error",
          text: isZh
            ? zhText(data.messageZh || "移除失败。")
            : data.messageEn || "Could not remove Passkey.",
        });
        return;
      }
      applyWalletUpdate(data.wallet);
      setSettingsMsg({
        type: "success",
        text: pick("已移除该设备的通行密钥。", "Passkey removed."),
      });
    } catch {
      setSettingsMsg({
        type: "error",
        text: pick("网络异常，请重试。", "Network error."),
      });
    } finally {
      setPasskeyLoading(false);
    }
  };

  const handleLogout = async () => {
    setWallet(null);
    setLiveRedeemedBanner(null);
    setSettingsMsg(null);
    try {
      await fetch("/api/coupons/auth", { method: "DELETE" });
    } catch {
      // Ignore
    }
  };

  const handleClaimWelcomeInsideWallet = async () => {
    if (!wallet) return;
    setClaimingWelcome(true);
    setSettingsMsg(null);
    try {
      const res = await fetch("/api/coupons/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: wallet.customerName,
          email: wallet.email,
          marketingOptIn: wallet.marketingOptIn,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        messageZh?: string;
        messageEn?: string;
      };
      if (!res.ok || !data.ok) {
        setSettingsMsg({
          type: "error",
          text: isZh
            ? zhText(data.messageZh || "暂时无法领取新客优惠券，请稍后再试。")
            : data.messageEn || "Could not claim welcome voucher.",
        });
        return;
      }
      await refreshWallet(true);
      setSettingsMsg({
        type: "success",
        text: pick(
          "🎉 已为你领取新客优惠券，请直接出示下方二维码给店员核销！",
          "🎉 Welcome voucher added to your wallet!"
        ),
      });
    } catch {
      setSettingsMsg({
        type: "error",
        text: pick("网络异常，请稍后重试。", "Network error. Please try again."),
      });
    } finally {
      setClaimingWelcome(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setSettingsMsg(null);
    try {
      const res = await fetch("/api/coupons/wallet", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: profileUsername.trim(),
          customerName: profileName.trim(),
          marketingOptIn: profileOptIn,
          newPassword: profileNewPassword || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        wallet?: CustomerWalletSnapshot;
        messageZh?: string;
        messageEn?: string;
      };
      if (!res.ok || !data.ok || !data.wallet) {
        setSettingsMsg({
          type: "error",
          text: isZh
            ? zhText(data.messageZh || "保存失败")
            : data.messageEn || "Could not save settings",
        });
        return;
      }
      applyWalletUpdate(data.wallet);
      setProfileNewPassword("");
      setSettingsMsg({
        type: "success",
        text: pick(
          "✅ 个人账号与密码设置已更新！",
          "✅ Your account & password settings have been updated!"
        ),
      });
    } catch {
      setSettingsMsg({
        type: "error",
        text: pick("保存失败，请重试。", "Failed to save settings."),
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      // Ignore
    }
  };

  const handleDownloadVoucherPng = (coupon: WelcomeCouponRecord) => {
    if (!qrDataUrl) return;
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 960;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#fbf6ec";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#b8251c";
    ctx.fillRect(0, 0, canvas.width, 210);

    ctx.fillStyle = "#f0c26e";
    ctx.font = "bold 24px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("JIAN BING LIU 煎饼刘 · 124 CAMDEN RD", 360, 68);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 40px sans-serif";
    ctx.fillText(
      `${coupon.discountLabelZh} / ${coupon.discountLabelEn}`,
      360,
      130
    );

    ctx.fillStyle = "#fde8c8";
    ctx.font = "22px sans-serif";
    ctx.fillText(
      "Walk-in Counter Orders £10+ Only · 限到店柜台点餐满 £10 使用",
      360,
      176
    );

    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#d9c39e";
    ctx.lineWidth = 3;
    ctx.fillRect(110, 260, 500, 520);
    ctx.strokeRect(110, 260, 500, 520);

    const qrImg = new window.Image();
    qrImg.onload = () => {
      ctx.drawImage(qrImg, 200, 295, 320, 320);

      ctx.fillStyle = "#1a1614";
      ctx.font = "bold 46px monospace";
      ctx.fillText(coupon.couponCode, 360, 675);

      ctx.fillStyle = "#594f47";
      ctx.font = "22px sans-serif";
      ctx.fillText(
        `Valid until / 有效期至: ${coupon.expiresAt.slice(0, 10)}`,
        360,
        732
      );

      ctx.fillStyle = "#8a1c14";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText("付款前出示由店员扫码核销 · jianbingliu.uk/my-coupons", 360, 845);
      ctx.fillStyle = "#6e6258";
      ctx.font = "18px sans-serif";
      ctx.fillText("124 Camden Rd, London NW1 9EE", 360, 885);

      const link = document.createElement("a");
      link.download = `JianBingLiu-${coupon.couponCode}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    };
    qrImg.src = qrDataUrl;
  };

  /* ─────────────────────────── Logged-Out View ─────────────────────────── */
  if (!wallet) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 sm:px-6 sm:py-16">
        <div className="overflow-hidden rounded-[28px] border border-[#e6d2ae] bg-white shadow-[0_20px_60px_-15px_rgba(26,22,20,0.14)]">
          <div className="bg-gradient-to-br from-[#8f1414] via-[#b8251c] to-[#991b14] px-6 py-7 text-parchment sm:px-8">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f0c26e]/45 bg-black/20 px-3 py-1 text-xs font-bold text-[#f0c26e]">
              <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
              {pick("煎饼刘 · 顾客会员与卡包", "Jian Bing Liu · Member Wallet")}
            </span>
            <h1 className="mt-3 font-display text-2xl font-bold text-white sm:text-3xl">
              {authMode === "login"
                ? pick("登录管理我的优惠券", "Sign In to My Coupons")
                : pick("注册煎饼刘会员账号", "Create Your Account")}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-parchment/90 sm:text-sm">
              {pick(
                "登录后即可管理你的专属优惠券、查看 15 格「集点换美食卡」实时进度，并到店出示动态二维码秒速核销。",
                "Sign in to manage your coupons, track your 15-stamp loyalty card, and show your live QR code at the counter."
              )}
            </p>
          </div>

          <div className="p-6 sm:p-8">
            {/* Passwordless & Phishing-Resistant Options ($0 / Highest Security) */}
            <div className="space-y-2.5">
              {passkeySupported && (
                <button
                  type="button"
                  disabled={passkeyLoading || authLoading}
                  onClick={() => void handlePasskeyLogin()}
                  className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-[#1a1614] px-5 py-3.5 text-sm font-extrabold text-[#f0c26e] shadow-sm transition-all hover:bg-[#2c2521] disabled:opacity-60"
                >
                  {passkeyLoading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Fingerprint className="h-5 w-5 shrink-0" />
                  )}
                  <span>
                    {pick(
                      "使用 Face ID / 指纹登录 (Passkey)",
                      "Continue with Passkey (Face ID / Touch ID)"
                    )}
                  </span>
                </button>
              )}

              <a
                href="/api/coupons/google"
                className="flex w-full items-center justify-center gap-3 rounded-2xl border border-kraft-deep bg-white px-5 py-3 text-sm font-bold text-ink shadow-xs transition-all hover:border-cinnabar/45 hover:bg-parchment/50"
              >
                <svg
                  className="h-5 w-5 shrink-0"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>
                  {pick("使用 Google 账号一键登录", "Continue with Google")}
                </span>
              </a>
            </div>

            {!googleOAuthAvailable && (
              <p className="mt-2 text-center text-[11px] text-ink-soft">
                {pick(
                  "提示：若 Google 登录尚未在后台配置密钥，可使用上方 Passkey 或下方账号密码。",
                  "Google Sign-In requires server credentials; Passkey or password sign-in is ready below."
                )}
              </p>
            )}

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-kraft-deep/80" />
              <span className="text-[11px] font-bold tracking-wide text-ink-soft uppercase">
                {pick("或使用本网站账号", "Or with local account")}
              </span>
              <div className="h-px flex-1 bg-kraft-deep/80" />
            </div>

            {/* Sign In / Create Account Switcher */}
            <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-kraft/70 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setAuthError(null);
                }}
                className={`rounded-xl py-2.5 transition-colors ${
                  authMode === "login"
                    ? "bg-white text-cinnabar shadow-xs"
                    : "text-ink-soft hover:text-ink"
                }`}
              >
                {pick("密码登录", "Sign In")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("register");
                  setAuthError(null);
                }}
                className={`rounded-xl py-2.5 transition-colors ${
                  authMode === "register"
                    ? "bg-white text-cinnabar shadow-xs"
                    : "text-ink-soft hover:text-ink"
                }`}
              >
                {pick("注册新账号", "Create Account")}
              </button>
            </div>

            {authMode === "login" ? (
              <form
                onSubmit={(e) => void handleLoginSubmit(e)}
                className="space-y-4"
              >
                <div>
                  <label
                    htmlFor="wallet-login-identifier"
                    className="block text-xs font-bold text-ink"
                  >
                    {pick("用户名或电子邮箱", "Username or Email")}
                  </label>
                  <div className="relative mt-1.5">
                    <User
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft"
                      aria-hidden="true"
                    />
                    <input
                      id="wallet-login-identifier"
                      type="text"
                      required
                      autoComplete="username webauthn"
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      placeholder={pick(
                        "输入用户名（如 alex88）或邮箱",
                        "e.g. alex88 or you@example.com"
                      )}
                      className="w-full rounded-xl border border-kraft-deep bg-parchment/45 py-3 pr-3.5 pl-10 text-sm text-ink outline-none transition-colors focus:border-cinnabar focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="wallet-login-password"
                    className="block text-xs font-bold text-ink"
                  >
                    {pick("登录密码", "Password")}
                  </label>
                  <div className="relative mt-1.5">
                    <Lock
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft"
                      aria-hidden="true"
                    />
                    <input
                      id="wallet-login-password"
                      type={showLoginPassword ? "text" : "password"}
                      required
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder={pick("输入您的账号密码", "Enter your password")}
                      className="w-full rounded-xl border border-kraft-deep bg-parchment/45 py-3 pr-11 pl-10 text-sm text-ink outline-none transition-colors focus:border-cinnabar focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((prev) => !prev)}
                      aria-label={
                        showLoginPassword
                          ? pick("隐藏密码", "Hide password")
                          : pick("显示密码", "Show password")
                      }
                      className="absolute top-1/2 right-3 -translate-y-1/2 text-ink-soft hover:text-ink"
                    >
                      {showLoginPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-ink-soft">
                    {pick(
                      "🔐 本站采用 FIDO2 Passkey、Google OAuth PKCE 及高强度加盐哈希加密，零明文密码存储。",
                      "🔐 Secured with FIDO2 Passkeys, Google OAuth PKCE, and salted PBKDF2-SHA256."
                    )}
                  </p>
                </div>

                {authError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-cinnabar/30 bg-cinnabar/10 p-3 text-xs font-medium text-cinnabar-dark"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{authError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authLoading || passkeyLoading}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-cinnabar px-6 py-3.5 text-sm font-bold text-parchment shadow-[0_10px_24px_-6px_rgba(184,37,28,0.45)] transition-all hover:-translate-y-0.5 hover:bg-cinnabar-dark disabled:opacity-55"
                >
                  {authLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <UserCheck className="h-4 w-4" />
                  )}
                  <span>
                    {pick("登录我的优惠券卡包", "Sign In to My Wallet")}
                  </span>
                </button>
              </form>
            ) : (
              <form
                onSubmit={(e) => void handleRegisterSubmit(e)}
                className="space-y-3.5"
              >
                <div>
                  <label
                    htmlFor="wallet-reg-email"
                    className="block text-xs font-bold text-ink"
                  >
                    {pick("电子邮箱（必填）", "Email Address *")}
                  </label>
                  <div className="relative mt-1">
                    <Mail
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft"
                      aria-hidden="true"
                    />
                    <input
                      id="wallet-reg-email"
                      type="email"
                      required
                      maxLength={254}
                      autoComplete="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-kraft-deep bg-parchment/45 py-2.5 pr-3.5 pl-10 text-sm text-ink outline-none transition-colors focus:border-cinnabar focus:bg-white"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="wallet-reg-username"
                      className="block text-xs font-bold text-ink"
                    >
                      {pick(
                        "用户名（密码登录必填）",
                        "Username (for password sign-up)"
                      )}
                    </label>
                    <div className="relative mt-1">
                      <User
                        className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft"
                        aria-hidden="true"
                      />
                      <input
                        id="wallet-reg-username"
                        type="text"
                        required
                        minLength={3}
                        maxLength={24}
                        autoComplete="username"
                        value={regUsername}
                        onChange={(e) => setRegUsername(e.target.value)}
                        placeholder={pick("3-24位字母数字", "e.g. alex_camden")}
                        className="w-full rounded-xl border border-kraft-deep bg-parchment/45 py-2.5 pr-3 pl-10 text-sm text-ink outline-none transition-colors focus:border-cinnabar focus:bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="wallet-reg-name"
                      className="block text-xs font-bold text-ink"
                    >
                      {pick("称呼（选填）", "Display Name (optional)")}
                    </label>
                    <input
                      id="wallet-reg-name"
                      type="text"
                      maxLength={80}
                      value={regCustomerName}
                      onChange={(e) => setRegCustomerName(e.target.value)}
                      placeholder={pick("如：Alex / 小陈", "e.g. Alex")}
                      className="mt-1 w-full rounded-xl border border-kraft-deep bg-parchment/45 px-3.5 py-2.5 text-sm text-ink outline-none transition-colors focus:border-cinnabar focus:bg-white"
                    />
                  </div>
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-kraft-deep/70 bg-parchment/40 p-2.5 text-xs leading-relaxed text-ink-soft">
                  <input
                    type="checkbox"
                    checked={regMarketingOptIn}
                    onChange={(e) => setRegMarketingOptIn(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-cinnabar"
                  />
                  <span>
                    {pick(
                      "接收煎饼刘的节日新品及老客专属优惠券通知（选填）。",
                      "Receive seasonal Camden specials and exclusive loyalty vouchers (optional)."
                    )}
                  </span>
                </label>

                {passkeySupported && (
                  <button
                    type="button"
                    disabled={passkeyLoading || authLoading}
                    onClick={() => void handlePasskeyRegister(false)}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1a1614] px-5 py-3.5 text-sm font-extrabold text-[#f0c26e] shadow-sm transition-all hover:bg-[#2c2521] disabled:opacity-55"
                  >
                    {passkeyLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Fingerprint className="h-5 w-5" />
                    )}
                    <span>
                      {pick(
                        "🛡️ 用 Face ID / 指纹创建无密码账号（最安全推荐）",
                        "🛡️ Create Passwordless Passkey Account (Recommended)"
                      )}
                    </span>
                  </button>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <div className="h-px flex-1 bg-kraft-deep/70" />
                  <span className="text-[11px] font-bold text-ink-soft">
                    {pick("或设置 8 位以上密码注册", "Or set an 8+ char password")}
                  </span>
                  <div className="h-px flex-1 bg-kraft-deep/70" />
                </div>

                <div>
                  <label
                    htmlFor="wallet-reg-password"
                    className="block text-xs font-bold text-ink"
                  >
                    {pick("设置密码（至少 8 位）", "Password * (min 8 characters)")}
                  </label>
                  <div className="relative mt-1">
                    <Lock
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft"
                      aria-hidden="true"
                    />
                    <input
                      id="wallet-reg-password"
                      type={showRegPassword ? "text" : "password"}
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder={pick("至少 8 位字母与数字组合", "At least 8 characters")}
                      className="w-full rounded-xl border border-kraft-deep bg-parchment/45 py-2.5 pr-11 pl-10 text-sm text-ink outline-none transition-colors focus:border-cinnabar focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword((prev) => !prev)}
                      aria-label={
                        showRegPassword
                          ? pick("隐藏密码", "Hide password")
                          : pick("显示密码", "Show password")
                      }
                      className="absolute top-1/2 right-3 -translate-y-1/2 text-ink-soft hover:text-ink"
                    >
                      {showRegPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {authError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-cinnabar/30 bg-cinnabar/10 p-3 text-xs font-medium text-cinnabar-dark"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{authError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authLoading || passkeyLoading}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-cinnabar px-6 py-3.5 text-sm font-bold text-parchment shadow-[0_10px_24px_-6px_rgba(184,37,28,0.45)] transition-all hover:-translate-y-0.5 hover:bg-cinnabar-dark disabled:opacity-55"
                >
                  {authLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <UserPlus className="h-4 w-4" />
                  )}
                  <span>
                    {pick("创建密码账号并进入卡包", "Create Password Account")}
                  </span>
                </button>
              </form>
            )}

            <p className="mt-4 border-t border-kraft-deep/60 pt-3 text-center text-[11px] leading-relaxed text-ink-soft">
              {pick(
                "本站仅使用保障账号登录与集点进度所必需的功能性 Cookie，详见 ",
                "Strictly necessary session cookies only. Read our "
              )}
              <Link
                href="/privacy"
                className="font-semibold text-ink underline underline-offset-2 hover:text-cinnabar"
              >
                {pick("《隐私政策》", "Privacy & Cookie Notice")}
              </Link>
              {pick(" 与 ", " and ")}
              <Link
                href="/terms"
                className="font-semibold text-ink underline underline-offset-2 hover:text-cinnabar"
              >
                {pick("《条款与过敏原声明》", "Terms & Allergens")}
              </Link>
              {pick("。", ".")}
            </p>
          </div>
        </div>
      </div>
    );
  }

  /* ─────────────────────────── Logged-In Wallet View ─────────────────────────── */
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      {/* Real-time Counter Redemption Celebration Alert */}
      {liveRedeemedBanner && (
        <div
          role="status"
          className="mb-6 rounded-2xl border-2 border-jade bg-[#ecfdf3] p-5 text-[#0f5132] shadow-md"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-jade" />
            <div>
              <p className="text-lg font-extrabold">
                {pick(
                  `🎉 门店核销成功！已为你立减（${liveRedeemedBanner.discountLabelZh}）`,
                  `🎉 Redeemed In-Store! (${liveRedeemedBanner.discountLabelEn})`
                )}
              </p>
              <p className="mt-1 text-xs font-medium sm:text-sm">
                {pick(
                  `券码 ${liveRedeemedBanner.couponCode} 已自动登记为「已使用过」，感谢光临伦敦卡姆登煎饼刘，祝用餐愉快！`,
                  `Voucher ${liveRedeemedBanner.couponCode} has been marked as Used. Enjoy your meal at Jian Bing Liu!`
                )}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Top Account Summary Card */}
      <div className="overflow-hidden rounded-[26px] border border-kraft-deep bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 bg-gradient-to-r from-[#8f1414] via-[#b8251c] to-[#991b14] p-5 text-parchment sm:flex-row sm:items-center sm:p-7">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-0.5 text-[11px] font-bold text-[#f0c26e]">
                <Ticket className="h-3 w-3" />
                {pick("我的优惠券卡包", "My Coupon Wallet")}
              </span>
              {wallet.username && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-white">
                  @{wallet.username}
                </span>
              )}
              {wallet.hasGoogleLinked && (
                <span className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-black/20 px-2 py-0.5 text-[10px] font-bold text-parchment">
                  Google
                </span>
              )}
              <span className="text-xs text-parchment/85">{wallet.email}</span>
            </div>
            <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
              {wallet.customerName
                ? pick(
                    `你好，${wallet.customerName}！`,
                    `Welcome back, ${wallet.customerName}!`
                  )
                : pick("我的专属优惠福利", "Your Vouchers & Rewards")}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshWallet(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/20 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-black/35"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              {pick("同步最新状态", "Refresh")}
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-parchment/90 transition-colors hover:bg-black/30 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              {pick("退出", "Sign Out")}
            </button>
          </div>
        </div>

        {/* 3 Clear Status Counters */}
        <div className="grid grid-cols-3 divide-x divide-kraft-deep/70 border-b border-kraft-deep/70 bg-parchment/45 text-center">
          <button
            type="button"
            onClick={() => setActiveTab("active")}
            className={`py-3.5 transition-colors hover:bg-kraft/40 ${
              activeTab === "active" ? "bg-white font-bold" : ""
            }`}
          >
            <p className="text-[11px] font-semibold text-ink-soft sm:text-xs">
              {pick("🟢 未使用过", "🟢 Unused")}
            </p>
            <p className="mt-0.5 text-xl font-extrabold tabular-nums text-jade sm:text-2xl">
              {activeCoupons.length}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("redeemed")}
            className={`py-3.5 transition-colors hover:bg-kraft/40 ${
              activeTab === "redeemed" ? "bg-white font-bold" : ""
            }`}
          >
            <p className="text-[11px] font-semibold text-ink-soft sm:text-xs">
              {pick("⚪ 已使用过", "⚪ Used")}
            </p>
            <p className="mt-0.5 text-xl font-extrabold tabular-nums text-ink sm:text-2xl">
              {redeemedCoupons.length}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("expired")}
            className={`py-3.5 transition-colors hover:bg-kraft/40 ${
              activeTab === "expired" ? "bg-white font-bold" : ""
            }`}
          >
            <p className="text-[11px] font-semibold text-ink-soft sm:text-xs">
              {pick("🟠 已过期/失效", "🟠 Expired")}
            </p>
            <p className="mt-0.5 text-xl font-extrabold tabular-nums text-[#8a5000] sm:text-2xl">
              {expiredCoupons.length}
            </p>
          </button>
        </div>

        {/* Navigation Sub-tabs */}
        <div className="flex flex-wrap items-center gap-1.5 px-4 py-3 sm:px-6">
          {(
            [
              ...(loyaltyStampCard.enabled && wallet.stampCard
                ? [
                    {
                      id: "stamps" as const,
                      label: pick(
                        `🟥 集点盖章 (${wallet.stampCard.cycleStamps}/15)`,
                        `🟥 Stamp Card (${wallet.stampCard.cycleStamps}/15)`
                      ),
                      icon: Stamp,
                    },
                  ]
                : []),
              {
                id: "active" as const,
                label: pick(
                  `未使用 (${activeCoupons.length})`,
                  `Unused (${activeCoupons.length})`
                ),
                icon: Ticket,
              },
              {
                id: "redeemed" as const,
                label: pick(
                  `已使用过 (${redeemedCoupons.length})`,
                  `Used (${redeemedCoupons.length})`
                ),
                icon: CheckCircle2,
              },
              {
                id: "expired" as const,
                label: pick(
                  `已过期 (${expiredCoupons.length})`,
                  `Expired (${expiredCoupons.length})`
                ),
                icon: Clock,
              },
              {
                id: "history" as const,
                label: pick("核销记录", "Activity Log"),
                icon: History,
              },
              {
                id: "settings" as const,
                label: pick("账户与密码", "Settings & PIN"),
                icon: Settings,
              },
            ]
          ).map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setSettingsMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  selected
                    ? "bg-cinnabar text-parchment shadow-2xs"
                    : "bg-kraft/60 text-ink-soft hover:bg-kraft hover:text-ink"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {settingsMsg && (
        <div
          role="status"
          className={`mt-4 rounded-xl border px-4 py-3 text-xs font-semibold sm:text-sm ${
            settingsMsg.type === "success"
              ? "border-jade/40 bg-[#ecfdf3] text-[#135e18]"
              : "border-cinnabar/35 bg-cinnabar/10 text-cinnabar-dark"
          }`}
        >
          {settingsMsg.text}
        </div>
      )}

      {/* ── Tab 0: 15-Slot Loyalty Stamp Card ── */}
      {activeTab === "stamps" && wallet.stampCard && (
        <div className="mt-6">
          <StampCardVisual
            stampCard={wallet.stampCard}
            stampLogs={wallet.stampLogs}
          />
        </div>
      )}

      {/* ── Tab 1: Active / Unused Vouchers ── */}
      {activeTab === "active" && (
        <>
          {loyaltyStampCard.enabled && wallet.stampCard && (
            <button
              type="button"
              onClick={() => setActiveTab("stamps")}
              className="mt-5 flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d8c4a0] bg-[#fbf6ec] px-5 py-3.5 text-left transition-all hover:border-cinnabar/45 hover:bg-[#fff6e6]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cinnabar text-white shadow-2xs">
                  <Stamp className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-ink">
                    {pick(
                      `集点换美食卡（当前 ${wallet.stampCard.cycleStamps} / 15 格）`,
                      `Food Stamp Card (${wallet.stampCard.cycleStamps} / 15 stamps)`
                    )}
                  </p>
                  <p className="text-xs text-ink-soft">
                    {pick(
                      "集满第 5、10、15 格自动送免费小吃、£8 券与免费主食，点此查看 15 格集章卡与扫码集章 →",
                      "Collect stamps at slots 5, 10 & 15 to unlock free drinks, £8 off & free mains →"
                    )}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-cinnabar px-3.5 py-1.5 text-xs font-extrabold text-white">
                {pick("打开集点卡", "Open Stamp Card")}
              </span>
            </button>
          )}
        <div className="mt-6 space-y-5">
          {activeCoupons.length === 0 ? (
            <div className="rounded-2xl border border-kraft-deep bg-white p-8 text-center">
              <p className="text-base font-bold text-ink">
                {pick(
                  "当前没有「未使用」的优惠券",
                  "You have no unused coupons right now"
                )}
              </p>
              <p className="mt-1 text-xs text-ink-soft sm:text-sm">
                {redeemedCoupons.length > 0
                  ? pick(
                      "你之前的优惠券已到店核销使用，可在「已使用过」标签查看详情。我们会在节日上新时向老客派发专属福利券！",
                      "Your previous voucher has been used in-store. Check the Used tab for details!"
                    )
                  : pick(
                      "若尚未领取新客满 £10 减 £2 欢迎券，可下方一键领取到当前账号。",
                      "Claim your welcome voucher below if you haven't claimed one yet, or stay tuned for Camden specials!"
                    )}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-3">
                {welcomeCoupon.enabled &&
                  redeemedCoupons.length === 0 &&
                  expiredCoupons.length === 0 && (
                    <button
                      type="button"
                      disabled={claimingWelcome}
                      onClick={() => void handleClaimWelcomeInsideWallet()}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#f0c26e] px-5 py-2.5 text-xs font-extrabold text-[#1a1614] shadow-xs transition-transform hover:scale-[1.02] disabled:opacity-55"
                    >
                      {claimingWelcome ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      {pick(
                        "一键领取我的新客优惠券",
                        "Claim My Welcome Voucher"
                      )}
                    </button>
                  )}
                <Link
                  href="/menu"
                  className="inline-flex items-center gap-1.5 rounded-full bg-cinnabar px-5 py-2.5 text-xs font-bold text-parchment hover:bg-cinnabar-dark"
                >
                  {pick("浏览招牌菜单", "Browse Menu")}
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Left: Voucher selector list (when customer holds 1 or more active vouchers) */}
              <div className="space-y-3 lg:col-span-5">
                <p className="text-xs font-bold tracking-wide text-ink-soft uppercase">
                  {pick(
                    `可用优惠券列表（共 ${activeCoupons.length} 张）`,
                    `Available Vouchers (${activeCoupons.length})`
                  )}
                </p>
                {activeCoupons.map((coupon) => {
                  const isFocused =
                    focusedActiveCoupon?.couponCode === coupon.couponCode;
                  const daysLeft = getDaysRemaining(coupon.expiresAt);
                  return (
                    <button
                      key={coupon.id}
                      type="button"
                      onClick={() => setSelectedCode(coupon.couponCode)}
                      className={`w-full rounded-2xl border-2 p-4 text-left transition-all ${
                        isFocused
                          ? "border-cinnabar bg-[#fff8ed] shadow-sm"
                          : "border-kraft-deep bg-white hover:border-cinnabar/45"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#d1f7c4] px-2.5 py-0.5 text-[11px] font-extrabold text-[#135e18]">
                          <CheckCircle2 className="h-3 w-3" />
                          {pick("未使用过 · 可用", "UNUSED · READY")}
                        </span>
                        <span className="rounded-full bg-cinnabar/10 px-2.5 py-0.5 text-[11px] font-bold text-cinnabar-dark">
                          {daysLeft <= 1
                            ? pick("即将到期", "Expires soon")
                            : pick(`剩 ${daysLeft} 天`, `${daysLeft}d left`)}
                        </span>
                      </div>
                      <p className="mt-2 font-display text-lg font-extrabold text-cinnabar">
                        {isZh
                          ? zhText(coupon.discountLabelZh)
                          : coupon.discountLabelEn}
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-ink">
                        {isZh ? zhText(coupon.offerTitleZh) : coupon.offerTitleEn}
                      </p>
                      <div className="mt-2.5 flex items-center justify-between border-t border-dashed border-kraft-deep pt-2 text-[11px] text-ink-soft">
                        <span className="font-mono font-bold text-ink">
                          {coupon.couponCode}
                        </span>
                        <span>
                          {pick(
                            `有效期至 ${coupon.expiresAt.slice(0, 10)}`,
                            `Until ${coupon.expiresAt.slice(0, 10)}`
                          )}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right: Live Counter QR Pass */}
              {focusedActiveCoupon && (
                <div className="lg:col-span-7">
                  <div className="overflow-hidden rounded-[26px] border-2 border-cinnabar/40 bg-white p-5 text-center shadow-md sm:p-7">
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#d1f7c4] px-3 py-1 text-xs font-extrabold text-[#135e18]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {pick("未使用过 · 到店出示核销", "UNUSED · SHOW AT COUNTER")}
                      </span>
                      {liveClock && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-jade/35 bg-parchment px-3 py-1 font-mono text-xs font-bold tabular-nums text-ink">
                          <span className="h-2 w-2 animate-pulse rounded-full bg-jade" />
                          {pick(`实时凭证 ${liveClock}`, `LIVE ${liveClock}`)}
                        </span>
                      )}
                    </div>

                    <h2 className="mt-3 font-display text-2xl font-extrabold text-cinnabar sm:text-3xl">
                      {isZh
                        ? zhText(focusedActiveCoupon.discountLabelZh)
                        : focusedActiveCoupon.discountLabelEn}
                    </h2>
                    <p className="mt-1 text-xs font-medium text-ink-soft sm:text-sm">
                      {isZh
                        ? zhText(focusedActiveCoupon.offerTitleZh)
                        : focusedActiveCoupon.offerTitleEn}
                    </p>

                    {qrDataUrl && (
                      <div className="mx-auto mt-4 w-fit rounded-2xl border-2 border-dashed border-cinnabar/35 bg-white p-3 shadow-2xs">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={qrDataUrl}
                          alt={`QR code for ${focusedActiveCoupon.couponCode}`}
                          width={210}
                          height={210}
                          className="h-48 w-48 sm:h-52 sm:w-52"
                        />
                      </div>
                    )}

                    <div className="mt-4 flex items-center justify-center gap-2">
                      <span className="font-mono text-2xl font-extrabold tracking-[0.14em] text-ink sm:text-3xl">
                        {focusedActiveCoupon.couponCode}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyCode(focusedActiveCoupon.couponCode)
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-kraft-deep px-2.5 py-1.5 text-xs font-semibold text-ink-soft hover:bg-kraft"
                      >
                        {copiedCode === focusedActiveCoupon.couponCode ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-jade" />
                            {pick("已复制", "Copied")}
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            {pick("复制", "Copy")}
                          </>
                        )}
                      </button>
                    </div>

                    <p className="mt-2 text-xs font-medium text-ink-soft">
                      {pick(
                        `有效期至 ${focusedActiveCoupon.expiresAt.slice(0, 10)} · 剩余可用 ${focusedActiveCoupon.remainingUses}/${focusedActiveCoupon.maxUses} 次`,
                        `Valid until ${focusedActiveCoupon.expiresAt.slice(0, 10)} · ${focusedActiveCoupon.remainingUses}/${focusedActiveCoupon.maxUses} uses left`
                      )}
                    </p>

                    <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadVoucherPng(focusedActiveCoupon)
                        }
                        className="inline-flex items-center justify-center gap-1.5 rounded-full border border-cinnabar/35 bg-[#fff5e4] px-4 py-2.5 text-xs font-extrabold text-cinnabar-dark transition-colors hover:bg-cinnabar hover:text-white"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {pick("保存卡片到手机相册", "Save Image to Photos")}
                      </button>

                      <a
                        href={store.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-ink px-4 py-2.5 text-xs font-bold text-parchment transition-colors hover:bg-cinnabar"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        {pick("到店导航 (124 Camden Rd)", "Directions to Store")}
                      </a>
                    </div>

                    <p className="mt-4 flex items-start justify-center gap-1.5 text-left text-[11px] leading-relaxed text-ink-soft">
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cinnabar" />
                      <span>
                        {pick(
                          "到店柜台点餐付款前出示此二维码，店员扫码后本页将实时自动变更为「已使用过」（限柜台单笔满 £10 使用，不与外卖平台同享）。",
                          "Show this QR code before paying at our Camden Road counter. Status updates automatically once scanned (walk-in £10+ orders only)."
                        )}
                      </span>
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        </>
      )}

      {/* ── Tab 2: Redeemed / Used Vouchers ── */}
      {activeTab === "redeemed" && (
        <div className="mt-6 space-y-3">
          {redeemedCoupons.length === 0 ? (
            <div className="rounded-2xl border border-kraft-deep bg-white p-8 text-center text-sm text-ink-soft">
              {pick("暂无已使用过的优惠券记录。", "No used vouchers yet.")}
            </div>
          ) : (
            redeemedCoupons.map((coupon) => (
              <div
                key={coupon.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-kraft-deep bg-white/85 p-5 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#e5e7eb] px-2.5 py-0.5 text-xs font-extrabold text-[#374151]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {pick("已使用过", "USED")}
                    </span>
                    <span className="font-mono text-sm font-bold text-ink-soft line-through">
                      {coupon.couponCode}
                    </span>
                  </div>
                  <p className="mt-1.5 text-base font-bold text-ink">
                    {isZh
                      ? zhText(coupon.discountLabelZh)
                      : coupon.discountLabelEn}{" "}
                    ·{" "}
                    {isZh ? zhText(coupon.offerTitleZh) : coupon.offerTitleEn}
                  </p>
                  <p className="mt-1 text-xs text-ink-soft">
                    {pick(
                      `到店核销时间：${formatDateTimeShort(coupon.redeemedAt)}（已使用 ${coupon.usedCount}/${coupon.maxUses} 次）`,
                      `Redeemed at: ${formatDateTimeShort(coupon.redeemedAt)} (${coupon.usedCount}/${coupon.maxUses} used)`
                    )}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ── Tab 3: Expired / Void Vouchers ── */}
      {activeTab === "expired" && (
        <div className="mt-6 space-y-3">
          {expiredCoupons.length === 0 ? (
            <div className="rounded-2xl border border-kraft-deep bg-white p-8 text-center text-sm text-ink-soft">
              {pick("没有已过期或失效的优惠券。", "No expired vouchers.")}
            </div>
          ) : (
            expiredCoupons.map((coupon) => (
              <div
                key={coupon.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-kraft-deep bg-white/75 p-5 opacity-85 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#ffebc4] px-2.5 py-0.5 text-xs font-extrabold text-[#8a5000]">
                      <XCircle className="h-3.5 w-3.5" />
                      {coupon.effectiveStatus === "expired"
                        ? pick("已过期", "EXPIRED")
                        : pick("已作废", "VOID")}
                    </span>
                    <span className="font-mono text-sm font-bold text-ink-soft line-through">
                      {coupon.couponCode}
                    </span>
                  </div>
                  <p className="mt-1.5 text-base font-bold text-ink">
                    {isZh
                      ? zhText(coupon.discountLabelZh)
                      : coupon.discountLabelEn}{" "}
                    ·{" "}
                    {isZh ? zhText(coupon.offerTitleZh) : coupon.offerTitleEn}
                  </p>
                  <p className="mt-1 text-xs text-ink-soft">
                    {pick(
                      `到期日：${coupon.expiresAt.slice(0, 10)}`,
                      `Expired on: ${coupon.expiresAt.slice(0, 10)}`
                    )}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ── Tab 4: Automatic Activity Timeline ── */}
      {activeTab === "history" && (
        <div className="mt-6 rounded-2xl border border-kraft-deep bg-white p-5 sm:p-6">
          <h2 className="text-sm font-bold text-ink sm:text-base">
            {pick("优惠券自动流转记录", "Automatic Voucher Activity History")}
          </h2>
          {wallet.activities.length === 0 ? (
            <p className="mt-3 text-xs text-ink-soft">
              {pick("暂无流水记录。", "No activity recorded yet.")}
            </p>
          ) : (
            <div className="mt-4 divide-y divide-kraft-deep/60">
              {wallet.activities.map((act: CouponActivityLogRecord) => (
                <div
                  key={act.id}
                  className="flex flex-col justify-between gap-1 py-3 text-xs sm:flex-row sm:items-center"
                >
                  <div>
                    <span className="mr-2 font-mono font-bold text-cinnabar">
                      {act.couponCode}
                    </span>
                    <span className="font-medium text-ink">{act.detail}</span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-ink-soft">
                    {formatDateTimeShort(act.createdAt)} UTC
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Tab 5: Account, Passkeys & Password Settings ── */}
      {activeTab === "settings" && (
        <div className="mt-6 space-y-5">
          {/* Passkeys Section */}
          <div className="rounded-2xl border border-[#d8c4a0] bg-[#fbf6ec] p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1a1614] text-[#f0c26e]">
                  <Fingerprint className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-ink">
                    {pick(
                      "通行密钥 Passkey（Face ID / 指纹免密登录）",
                      "Passkeys (Face ID / Touch ID)"
                    )}
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    {pick(
                      "最安全且无需记密码：密钥直接保存在您的手机或电脑安全芯片中，防钓鱼盗号。",
                      "Phishing-resistant sign-in stored securely in your device's biometric chip."
                    )}
                  </p>
                </div>
              </div>

              {passkeySupported && (
                <button
                  type="button"
                  disabled={passkeyLoading}
                  onClick={() => void handlePasskeyRegister(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1a1614] px-4 py-2 text-xs font-extrabold text-[#f0c26e] shadow-xs hover:bg-[#2c2521] disabled:opacity-55"
                >
                  {passkeyLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="h-3.5 w-3.5" />
                  )}
                  {pick("为本设备添加 Passkey", "Add Passkey on This Device")}
                </button>
              )}
            </div>

            {wallet.passkeys && wallet.passkeys.length > 0 ? (
              <div className="mt-4 divide-y divide-[#e6d2ae] rounded-xl border border-[#e6d2ae] bg-white">
                {wallet.passkeys.map((pk) => (
                  <div
                    key={pk.credentialId}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-bold text-ink">{pk.deviceLabel}</p>
                      <p className="text-[11px] text-ink-soft">
                        {pick("添加时间", "Added")}:{" "}
                        {formatDateTimeShort(pk.createdAt)}
                        {pk.lastUsedAt
                          ? ` · ${pick("最近使用", "Last used")}: ${formatDateTimeShort(pk.lastUsedAt)}`
                          : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={passkeyLoading}
                      onClick={() => void handleDeletePasskey(pk.credentialId)}
                      className="inline-flex items-center gap-1 rounded-lg border border-cinnabar/30 px-2.5 py-1.5 text-[11px] font-bold text-cinnabar hover:bg-cinnabar/10 disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      {pick("移除", "Remove")}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs font-medium text-ink-soft">
                {pick(
                  "暂未绑定设备 Passkey。点右上角按钮即可 1 秒绑定本机的 Face ID 或指纹。",
                  "No Passkeys linked yet. Click above to link Face ID / Touch ID on this device."
                )}
              </p>
            )}
          </div>

          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="space-y-4 rounded-2xl border border-kraft-deep bg-white p-5 sm:p-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-ink">
                {pick("个人账号与安全设置", "Account & Password Settings")}
              </h2>
              {wallet.hasGoogleLinked && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-jade/35 bg-[#ecfdf3] px-3 py-1 text-xs font-bold text-[#135e18]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {pick("已绑定 Google 登录", "Google Sign-In Linked")}
                </span>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-ink">
                  {pick("绑定邮箱（不可修改）", "Account Email")}
                </label>
                <input
                  type="text"
                  disabled
                  value={wallet.email}
                  className="mt-1 w-full rounded-xl border border-kraft-deep bg-kraft/40 px-3.5 py-2.5 text-sm text-ink-soft"
                />
              </div>

              <div>
                <label
                  htmlFor="wallet-profile-username"
                  className="block text-xs font-bold text-ink"
                >
                  {pick("登录用户名（3-24 位字母/数字/下划线）", "Username (3–24 chars)")}
                </label>
                <input
                  id="wallet-profile-username"
                  type="text"
                  maxLength={24}
                  value={profileUsername}
                  onChange={(e) => setProfileUsername(e.target.value)}
                  placeholder={pick("例如：alex_camden", "e.g. alex_camden")}
                  className="mt-1 w-full rounded-xl border border-kraft-deep bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-cinnabar"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="wallet-profile-name"
                  className="block text-xs font-bold text-ink"
                >
                  {pick("你的称呼", "Display Name")}
                </label>
                <input
                  id="wallet-profile-name"
                  type="text"
                  maxLength={80}
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder={pick("例如：Alex / 小陈", "e.g. Alex")}
                  className="mt-1 w-full rounded-xl border border-kraft-deep bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-cinnabar"
                />
              </div>

              <div>
                <label
                  htmlFor="wallet-profile-password"
                  className="block text-xs font-bold text-ink"
                >
                  {wallet.hasPassword
                    ? pick(
                        "修改登录密码（至少 8 位，留空保持不变）",
                        "Change Password (min 8 chars, blank to keep)"
                      )
                    : pick(
                        "设置登录密码（至少 8 位，设置后可用用户名+密码登录）",
                        "Set Password (min 8 chars, enables password login)"
                      )}
                </label>
                <div className="relative mt-1">
                  <input
                    id="wallet-profile-password"
                    type={showProfilePassword ? "text" : "password"}
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    value={profileNewPassword}
                    onChange={(e) => setProfileNewPassword(e.target.value)}
                    placeholder={pick("至少 8 位字母与数字组合", "At least 8 characters")}
                    className="w-full rounded-xl border border-kraft-deep bg-white py-2.5 pr-11 pl-3.5 text-sm text-ink outline-none focus:border-cinnabar"
                  />
                  <button
                    type="button"
                    onClick={() => setShowProfilePassword((prev) => !prev)}
                    aria-label={
                      showProfilePassword
                        ? pick("隐藏密码", "Hide password")
                        : pick("显示密码", "Show password")
                    }
                    className="absolute top-1/2 right-3 -translate-y-1/2 text-ink-soft hover:text-ink"
                  >
                    {showProfilePassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-kraft-deep/80 bg-parchment/50 p-3.5 text-xs leading-relaxed text-ink">
              <input
                type="checkbox"
                checked={profileOptIn}
                onChange={(e) => setProfileOptIn(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-cinnabar"
              />
              <span>
                {pick(
                  "接收煎饼刘的节日限定口味上新与老客专属福利券通知（可随时取消）。",
                  "Receive seasonal Camden specials and exclusive loyalty voucher drops."
                )}
              </span>
            </label>

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 rounded-full bg-cinnabar px-6 py-3 text-xs font-extrabold text-parchment shadow-sm hover:bg-cinnabar-dark disabled:opacity-55 sm:text-sm"
            >
              {savingProfile && <Loader2 className="h-4 w-4 animate-spin" />}
              {pick("保存设置", "Save Settings")}
            </button>

            <p className="border-t border-kraft-deep/60 pt-3 text-[11px] leading-relaxed text-ink-soft">
              {pick(
                `隐私与退订说明（UK GDPR）：取消上方勾选并点击「保存设置」即可立即退订优惠邮件；如需注销卡包账号并彻底删除资料，请致电 ${store.phoneDisplay} 或亲临 ${store.street} 联系店主。详见 `,
                `UK GDPR rights: untick & save above to unsubscribe immediately; call ${store.phoneDisplay} to request full account erasure. Read our `
              )}
              <Link
                href="/privacy"
                className="font-semibold text-cinnabar underline underline-offset-2"
              >
                {pick("《隐私声明》", "Privacy Notice")}
              </Link>
              {pick("。", ".")}
            </p>
          </form>
        </div>
      )}

      <PromoDealsBand compact />
    </div>
  );
}
