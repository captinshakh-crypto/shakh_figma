import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getTikTokRedirectUri, isTikTokConfigured, requireTikTokSuperAdmin, jsonError } from "@/lib/tiktok/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireTikTokSuperAdmin();
    if (!isTikTokConfigured()) {
      return NextResponse.redirect(new URL("/dashboard/admin/tiktok?setup=missing", "https://daim-post.online"));
    }

    const clientKey = process.env.TIKTOK_CLIENT_KEY!;
    const redirectUri = getTikTokRedirectUri();
    const state = randomBytes(32).toString("hex");
    const authorizeUrl = new URL("https://www.tiktok.com/v2/auth/authorize/");
    authorizeUrl.search = new URLSearchParams({
      client_key: clientKey,
      response_type: "code",
      scope: "user.info.basic,video.publish",
      redirect_uri: redirectUri,
      state,
      disable_auto_auth: "1",
    }).toString();

    const response = NextResponse.redirect(authorizeUrl);
    response.cookies.set("shakh_tiktok_oauth_state", state, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/api/tiktok/callback",
      maxAge: 10 * 60,
    });
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
