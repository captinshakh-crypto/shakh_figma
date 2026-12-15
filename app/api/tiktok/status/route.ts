import { NextResponse } from "next/server";
import { getTikTokIntegration, isTikTokConfigured, requireTikTokSuperAdmin, jsonError } from "@/lib/tiktok/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { supabase } = await requireTikTokSuperAdmin();
    const integration = await getTikTokIntegration(supabase);
    return NextResponse.json({
      configured: isTikTokConfigured(),
      connected: Boolean(integration),
      displayName: integration?.display_name || null,
      avatarUrl: integration?.avatar_url || null,
      openId: integration?.open_id || null,
      expiresAt: integration?.access_token_expires_at || null,
      scopes: integration?.scopes || [],
    });
  } catch (error) {
    return jsonError(error);
  }
}
