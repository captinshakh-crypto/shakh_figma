import { NextRequest, NextResponse } from "next/server";
import {
  getTikTokRedirectUri,
  isTikTokConfigured,
  requireTikTokSuperAdmin,
  saveTikTokIntegration,
  TikTokIntegrationError,
  jsonError,
} from "@/lib/tiktok/server";

export const dynamic = "force-dynamic";

function finishRedirect(request: NextRequest, query: string) {
  const response = NextResponse.redirect(new URL("/dashboard/admin/tiktok" + query, request.url));
  response.cookies.set("shakh_tiktok_oauth_state", "", {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/api/tiktok/callback",
    maxAge: 0,
  });
  return response;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const returnedState = params.get("state");
  const storedState = request.cookies.get("shakh_tiktok_oauth_state")?.value;
  const code = params.get("code");
  const oauthError = params.get("error");
  const oauthErrorDescription = params.get("error_description");

  if (!storedState || !returnedState || storedState.length < 32 || returnedState !== storedState) {
    return finishRedirect(request, "?error=state_mismatch");
  }
  if (oauthError) {
    console.warn("[tiktok/oauth] authorization denied", { error: oauthError });
    return finishRedirect(request, "?error=authorization_denied");
  }
  if (!code || !isTikTokConfigured()) {
    return finishRedirect(request, "?error=configuration_or_code");
  }

  try {
    const { supabase } = await requireTikTokSuperAdmin();
    const clientKey = process.env.TIKTOK_CLIENT_KEY!;
    const clientSecret = process.env.TIKTOK_CLIENT_SECRET!;
    const redirectUri = getTikTokRedirectUri();
    const body = new URLSearchParams({
      client_key: clientKey,
      client_secret: clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
    });
    const tokenResponse = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      cache: "no-store",
    });
    const tokens = await tokenResponse.json().catch(() => null);
    if (!tokenResponse.ok || tokens?.error || !tokens?.access_token || !tokens?.refresh_token || !tokens?.open_id) {
      console.error("[tiktok/oauth] token exchange failed", {
        status: tokenResponse.status,
        error: tokens?.error,
        error_description: tokens?.error_description,
        log_id: tokens?.log_id,
      });
      throw new TikTokIntegrationError(
        tokens?.error_description || "TikTok نەیتوانی مۆڵەتی هەژمارەکە بدات.",
        tokenResponse.status || 502,
        tokens?.error || "token_exchange_failed",
      );
    }

    let accountInfo: { display_name?: string; avatar_url?: string } = {};
    try {
      const profileResponse = await fetch(
        "https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url",
        {
          headers: { Authorization: `Bearer ${tokens.access_token}` },
          cache: "no-store",
        },
      );
      const profilePayload = await profileResponse.json().catch(() => null);
      if (profileResponse.ok && profilePayload?.data?.user) {
        accountInfo = {
          display_name: profilePayload.data.user.display_name,
          avatar_url: profilePayload.data.user.avatar_url,
        };
      }
    } catch {
      // The publishing connection remains valid even if display-name lookup is temporarily unavailable.
    }

    await saveTikTokIntegration(supabase, tokens, accountInfo);
    return finishRedirect(request, "?connected=1");
  } catch (error) {
    console.error("[tiktok/oauth] callback failed", {
      message: error instanceof Error ? error.message : "unknown error",
      code: error instanceof TikTokIntegrationError ? error.code : undefined,
    });
    return finishRedirect(request, "?error=connection_failed");
  }
}
