import { NextRequest, NextResponse } from "next/server";
import {
  callTikTokApi,
  getValidTikTokAccessToken,
  requireTikTokSuperAdmin,
  TikTokIntegrationError,
  jsonError,
} from "@/lib/tiktok/server";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const { supabase } = await requireTikTokSuperAdmin();
    const body = await request.json().catch(() => null);
    const publishId = typeof body?.publishId === "string" ? body.publishId : "";
    if (!publishId || publishId.length > 64 || !/^[a-zA-Z0-9._~:-]+$/.test(publishId)) {
      throw new TikTokIntegrationError("ناسنامەی بڵاوکردنەوە دروست نییە.", 400, "invalid_publish_id");
    }

    const { accessToken } = await getValidTikTokAccessToken(supabase);
    const result = await callTikTokApi<{ data?: Record<string, unknown> }>(
      accessToken,
      "/v2/post/publish/status/fetch/",
      { publish_id: publishId },
    );
    return NextResponse.json({ status: result.data || {} });
  } catch (error) {
    return jsonError(error);
  }
}
