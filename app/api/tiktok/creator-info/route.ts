import { NextResponse } from "next/server";
import {
  fetchTikTokCreatorInfo,
  getValidTikTokAccessToken,
  requireTikTokSuperAdmin,
  jsonError,
} from "@/lib/tiktok/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { supabase } = await requireTikTokSuperAdmin();
    const { accessToken } = await getValidTikTokAccessToken(supabase);
    const creatorInfo = await fetchTikTokCreatorInfo(accessToken);
    return NextResponse.json({ creatorInfo });
  } catch (error) {
    return jsonError(error);
  }
}
