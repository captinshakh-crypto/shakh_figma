import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const VIDEO_PATH_PATTERN = /^official\/[0-9a-f-]{36}\.(mp4|mov|webm)$/i;
const PRODUCT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) {
    return Response.json({ error: "Media storage is not configured." }, { status: 503 });
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const kind = request.nextUrl.searchParams.get("kind");
  let publicUrl: string;

  if (kind === "product-image") {
    const productId = request.nextUrl.searchParams.get("productId") || "";
    if (!PRODUCT_ID_PATTERN.test(productId)) {
      return Response.json({ error: "Invalid product." }, { status: 400 });
    }

    const { data: product, error } = await supabase
      .from("products")
      .select("image_path")
      .eq("id", productId)
      .eq("is_available", true)
      .eq("approval_status", "approved")
      .maybeSingle();

    if (error || !product?.image_path) {
      return Response.json({ error: "Public product image is unavailable." }, { status: 404 });
    }
    publicUrl = supabase.storage.from("product-images").getPublicUrl(product.image_path).data.publicUrl;
  } else if (kind === "video") {
    const path = request.nextUrl.searchParams.get("path") || "";
    if (!VIDEO_PATH_PATTERN.test(path)) {
      return Response.json({ error: "Invalid video asset." }, { status: 400 });
    }
    publicUrl = supabase.storage.from("tiktok-media").getPublicUrl(path).data.publicUrl;
  } else {
    return Response.json({ error: "Unsupported media type." }, { status: 400 });
  }

  const upstream = await fetch(publicUrl, { cache: "no-store", redirect: "error" }).catch(() => null);
  if (!upstream?.ok || !upstream.body) {
    return Response.json({ error: "The media file could not be loaded." }, { status: 404 });
  }

  const contentType = (upstream.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const expectedPrefix = kind === "video" ? "video/" : "image/";
  if (!contentType.startsWith(expectedPrefix)) {
    return Response.json({ error: "Stored file has an unsupported media type." }, { status: 415 });
  }

  const headers = new Headers({
    "Content-Type": contentType,
    "Cache-Control": "public, max-age=300, s-maxage=300",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": "inline",
  });
  const contentLength = upstream.headers.get("content-length");
  if (contentLength) headers.set("Content-Length", contentLength);
  return new Response(upstream.body, { status: 200, headers });
}
