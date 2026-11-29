import { NextResponse } from "next/server";
import {
  createSignedJsonToken,
  generatePkcePair,
  GOOGLE_OAUTH_STATE_COOKIE,
} from "@/lib/customer-wallet-auth";
import { getRuntimeEnv } from "@/lib/runtime-env";

export const dynamic = "force-dynamic";

function resolveSiteOrigin(request: Request): string {
  const url = new URL(request.url);
  return url.origin;
}

export async function GET(request: Request) {
  const origin = resolveSiteOrigin(request);
  const [clientId, clientSecret] = await Promise.all([
    getRuntimeEnv("GOOGLE_CLIENT_ID"),
    getRuntimeEnv("GOOGLE_CLIENT_SECRET"),
  ]);

  if (!clientId || !clientSecret) {
    return NextResponse.redirect(
      `${origin}/my-coupons?auth_error=google_not_configured`
    );
  }

  const nonceBytes = new Uint8Array(24);
  crypto.getRandomValues(nonceBytes);
  const stateNonce = Array.from(nonceBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const { verifier, challenge } = await generatePkcePair();
  const redirectUri = `${origin}/api/coupons/google/callback`;

  const stateToken = await createSignedJsonToken({
    state: stateNonce,
    verifier,
    redirectUri,
    exp: Math.floor(Date.now() / 1000) + 600,
  });

  const googleAuthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  googleAuthUrl.searchParams.set("client_id", clientId);
  googleAuthUrl.searchParams.set("redirect_uri", redirectUri);
  googleAuthUrl.searchParams.set("response_type", "code");
  googleAuthUrl.searchParams.set("scope", "openid email profile");
  googleAuthUrl.searchParams.set("state", stateNonce);
  googleAuthUrl.searchParams.set("code_challenge", challenge);
  googleAuthUrl.searchParams.set("code_challenge_method", "S256");
  googleAuthUrl.searchParams.set("prompt", "select_account");

  const response = NextResponse.redirect(googleAuthUrl.toString());
  response.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, stateToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });

  return response;
}
