import { NextRequest, NextResponse } from "next/server";
import {
  callTikTokApi,
  fetchTikTokCreatorInfo,
  getOfficialMediaBaseUrl,
  getValidTikTokAccessToken,
  requireTikTokSuperAdmin,
  TikTokIntegrationError,
  jsonError,
} from "@/lib/tiktok/server";

export const dynamic = "force-dynamic";

const VIDEO_PATH_PATTERN = /^official\/[0-9a-f-]{36}\.(mp4|mov|webm)$/i;

function validText(value: unknown, maxLength: number) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

export async function POST(request: NextRequest) {
  try {
    const { supabase } = await requireTikTokSuperAdmin();
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      throw new TikTokIntegrationError("پێکهاتەی داواکاری دروست نییە.", 400, "invalid_request");
    }

    const productId = typeof body.productId === "string" ? body.productId : "";
    const mediaType = body.mediaType === "VIDEO" ? "VIDEO" : body.mediaType === "PHOTO" ? "PHOTO" : null;
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const privacyLevel = typeof body.privacyLevel === "string" ? body.privacyLevel : "";
    const brandContentToggle = body.brandContentToggle === true;
    const brandOrganicToggle = body.brandOrganicToggle === true;
    const disableCommentRequested = body.disableComment === true;
    const disableDuetRequested = body.disableDuet === true;
    const disableStitchRequested = body.disableStitch === true;

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(productId)) {
      throw new TikTokIntegrationError("بەرهەمی هەڵبژێردراو ناسنامەی دروستی نییە.", 400, "invalid_product");
    }
    if (!mediaType || !privacyLevel) {
      throw new TikTokIntegrationError("جۆری میدیا و ئاستی تایبەتییەتی هەڵبژێرە.", 400, "missing_post_settings");
    }
    if (brandContentToggle && brandOrganicToggle) {
      throw new TikTokIntegrationError("ناتوانیت هەردوو جۆری ناساندنی بازرگانی پێکەوە هەڵبژێریت.", 400, "invalid_brand_disclosure");
    }
    if (mediaType === "PHOTO" && (!validText(title, 90) || description.length > 4000)) {
      throw new TikTokIntegrationError("ناونیشانی وێنە نابێت لە ٩٠ پیتی UTF-16 زیاتر بێت و وەسف نابێت لە ٤٠٠٠ پیتی زیاتر بێت.", 400, "invalid_photo_caption");
    }
    if (mediaType === "VIDEO" && (!validText(title, 2200) || description.length > 1800)) {
      throw new TikTokIntegrationError("دەقی ڤیدیۆ زۆر درێژە؛ ناونیشان و وەسف کورتتر بکە.", 400, "invalid_video_caption");
    }

    const { data: product, error: productError } = await supabase
      .from("products")
      .select("id,title,description,price_iqd,image_path,merchant_id,is_shakh_store,is_available,approval_status,stock_quantity")
      .eq("id", productId)
      .maybeSingle();

    if (productError || !product) {
      throw new TikTokIntegrationError("بەرهەمەکە نەدۆزرایەوە.", 404, "product_not_found");
    }
    if (!product.is_available || product.approval_status !== "approved" || product.stock_quantity === 0) {
      throw new TikTokIntegrationError("تەنها بەرهەمی پەسەندکراو و بەردەست دەتوانرێت بڵاو بکرێتەوە.", 409, "product_not_publishable");
    }

    let storeName = "SHAKH STORE";
    if (product.merchant_id && !product.is_shakh_store) {
      const { data: merchant } = await supabase
        .from("merchant_profiles")
        .select("business_name")
        .eq("id", product.merchant_id)
        .maybeSingle();
      if (merchant?.business_name) storeName = merchant.business_name;
    }

    const { accessToken } = await getValidTikTokAccessToken(supabase);
    const creatorInfo = await fetchTikTokCreatorInfo(accessToken);
    if (creatorInfo.can_post === false) {
      throw new TikTokIntegrationError("ئەم هەژمارەی TikTok ئێستا ناتوانێت پۆستێکی نوێ بڵاو بکاتەوە.", 409, "creator_cannot_post");
    }
    if (!creatorInfo.privacy_level_options?.includes(privacyLevel)) {
      throw new TikTokIntegrationError("ئاستی تایبەتییەتی هەڵبژێردراو لە هەڵبژاردەکانی TikTok نییە؛ پەڕەکە نوێ بکەرەوە و دووبارە هەڵیبژێرە.", 400, "privacy_level_mismatch");
    }

    const productUrl = new URL("/shop", getOfficialMediaBaseUrl());
    productUrl.searchParams.set("product", product.id);
    const priceLine = `نرخ: ${Number(product.price_iqd).toLocaleString("en-US")} IQD`;
    const storeLine = `دوکان: ${storeName}`;
    const linkLine = `بەرهەمەکە لە شاخ: ${productUrl.toString()}`;
    const fixedProductDetails = [priceLine, storeLine, linkLine].join("\\n");
    const maximumDescriptionLength = mediaType === "VIDEO" ? Math.max(0, 2200 - title.length - fixedProductDetails.length - 2) : 4000 - fixedProductDetails.length - 1;
    const fullDescription = [description.slice(0, maximumDescriptionLength), fixedProductDetails].filter(Boolean).join("\\n");

    let endpoint: string;
    let payload: Record<string, unknown>;
    if (mediaType === "PHOTO") {
      if (!product.image_path) {
        throw new TikTokIntegrationError("ئەم بەرهەمە وێنەی نییە؛ وێنەیەکی پۆستەکە زیاد بکە یان جۆری ڤیدیۆ هەڵبژێرە.", 409, "product_image_missing");
      }
      const mediaUrl = new URL("/api/tiktok/media", getOfficialMediaBaseUrl());
      mediaUrl.searchParams.set("kind", "product-image");
      mediaUrl.searchParams.set("productId", product.id);
      payload = {
        post_info: {
          title,
          description: fullDescription,
          privacy_level: privacyLevel,
          disable_comment: creatorInfo.comment_disabled === true || disableCommentRequested,
          brand_content_toggle: brandContentToggle,
          brand_organic_toggle: brandOrganicToggle,
          auto_add_music: false,
        },
        source_info: {
          source: "PULL_FROM_URL",
          photo_cover_index: 0,
          photo_images: [mediaUrl.toString()],
        },
        post_mode: "DIRECT_POST",
        media_type: "PHOTO",
      };
      endpoint = "/v2/post/publish/content/init/";
    } else {
      const videoPath = typeof body.videoPath === "string" ? body.videoPath : "";
      const videoDuration = Number(body.videoDurationSeconds);
      if (!VIDEO_PATH_PATTERN.test(videoPath)) {
        throw new TikTokIntegrationError("سەرەتا ڤیدیۆیەکی MP4، MOV یان WebM باربکە.", 400, "video_asset_missing");
      }
      if (!Number.isFinite(videoDuration) || videoDuration <= 0) {
        throw new TikTokIntegrationError("ماوەی ڤیدیۆ نەخوێندرایەوە.", 400, "invalid_video_duration");
      }
      if (creatorInfo.max_video_post_duration_sec && videoDuration > creatorInfo.max_video_post_duration_sec) {
        throw new TikTokIntegrationError(
          `ماوەی ڤیدیۆ نابێت لە ${creatorInfo.max_video_post_duration_sec} چرکە زیاتر بێت.`,
          400,
          "video_duration_exceeded",
        );
      }
      const videoUrl = new URL("/api/tiktok/media", getOfficialMediaBaseUrl());
      videoUrl.searchParams.set("kind", "video");
      videoUrl.searchParams.set("path", videoPath);
      const videoCaption = [title, fullDescription].filter(Boolean).join("\n").slice(0, 2200);
      payload = {
        post_info: {
          title: videoCaption,
          privacy_level: privacyLevel,
          disable_comment: creatorInfo.comment_disabled === true || disableCommentRequested,
          disable_duet: creatorInfo.duet_disabled === true || disableDuetRequested,
          disable_stitch: creatorInfo.stitch_disabled === true || disableStitchRequested,
          brand_content_toggle: brandContentToggle,
          brand_organic_toggle: brandOrganicToggle,
        },
        source_info: {
          source: "PULL_FROM_URL",
          video_url: videoUrl.toString(),
        },
      };
      endpoint = "/v2/post/publish/video/init/";
    }

    const result = await callTikTokApi<{ data?: { publish_id?: string }; error?: { code?: string; message?: string } }>(
      accessToken,
      endpoint,
      payload,
    );
    const publishId = result.data?.publish_id;
    if (!publishId) {
      throw new TikTokIntegrationError("TikTok ناسنامەی بڵاوکردنەوەی نەگەڕاندەوە.", 502, "publish_id_missing");
    }

    return NextResponse.json({
      publishId,
      productUrl: productUrl.toString(),
      mediaType,
      privacyLevel,
      note: "Until TikTok approves the app's Content Posting API audit, direct posts are restricted to private viewing.",
    });
  } catch (error) {
    return jsonError(error);
  }
}
