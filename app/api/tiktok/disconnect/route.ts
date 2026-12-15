import { NextResponse } from "next/server";
import {
  decryptTikTokToken,
  getTikTokIntegration,
  requireTikTokSuperAdmin,
  TikTokIntegrationError,
  jsonError,
} from "@/lib/tiktok/server";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const { supabase } = await requireTikTokSuperAdmin();
    const integration = await getTikTokIntegration(supabase);
    if (!integration) return NextResponse.json({ disconnected: true });

    const clientKey = process.env.TIKTOK_CLIENT_KEY;
    const clientSecret = process.env.TIKTOK_CLIENT_SECRET;
    if (clientKey && clientSecret) {
      const body = new URLSearchParams({
        client_key: clientKey,
        client_secret: clientSecret,
        token: decryptTikTokToken(integration.encrypted_access_token),
      });
      const response = await fetch("https://open.tiktokapis.com/v2/oauth/revoke/", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        cache: "no-store",
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.error) {
        throw new TikTokIntegrationError(
          result?.error_description || "TikTok authorization could not be revoked.",
          response.status || 502,
          result?.error || "token_revoke_failed",
        );
      }
    }

    const db = supabase as any;
    const { error } = await db.from("platform_integrations")
      .delete()
      .eq("provider", "tiktok")
      .eq("integration_key", "shakh_store_official");
    if (error) throw new TikTokIntegrationError(error.message, 500, "integration_delete_failed");
    return NextResponse.json({ disconnected: true });
  } catch (error) {
    return jsonError(error);
  }
}
