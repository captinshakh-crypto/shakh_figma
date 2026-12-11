import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const PRODUCT_COLUMNS = [
  "id",
  "title",
  "description",
  "price_iqd",
  "category_key",
  "category_id",
  "subcategory_id",
  "merchant_id",
  "is_shakh_store",
  "image_path",
  "referral_commission_iqd",
  "stock_quantity",
  "unit",
  "views_count",
].join(",");

const MERCHANT_COLUMNS = [
  "id",
  "business_name",
  "merchant_type",
  "address",
].join(",");

function getSafeLimit(request: Request) {
  const raw = new URL(request.url).searchParams.get("limit");
  if (!raw) return 1000;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1) return 1000;
  return Math.min(parsed, 1000);
}

export async function GET(request: Request) {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json(
      { error: "Public catalog is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    });

    const limit = getSafeLimit(request);
    const { data: productRows, error: productError } = await supabase
      .from("products")
      .select(PRODUCT_COLUMNS)
      .eq("approval_status", "approved")
      .eq("is_available", true)
      .order("created_at", { ascending: false })
      .range(0, limit - 1);

    if (productError) {
      console.error("[public-catalog] Product query failed:", productError.message);
      return NextResponse.json(
        { error: "Public catalog is temporarily unavailable." },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      );
    }

    const products = productRows || [];
    const merchantIds = [...new Set(
      products
        .map((product) => product.merchant_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0)
    )];

    const merchants: Array<{
      id: string;
      business_name: string;
      merchant_type: string;
      address: string | null;
    }> = [];

    for (let index = 0; index < merchantIds.length; index += 100) {
      const chunk = merchantIds.slice(index, index + 100);
      const { data, error } = await supabase
        .from("merchant_profiles")
        .select(MERCHANT_COLUMNS)
        .eq("approval_status", "approved")
        .in("id", chunk);

      if (error) {
        console.error("[public-catalog] Merchant query failed:", error.message);
        return NextResponse.json(
          { error: "Public catalog is temporarily unavailable." },
          { status: 500, headers: { "Cache-Control": "no-store" } }
        );
      }

      merchants.push(...(data || []));
    }

    return NextResponse.json(
      { products, merchants },
      {
        headers: {
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
          "X-Content-Type-Options": "nosniff",
        },
      }
    );
  } catch (error) {
    console.error(
      "[public-catalog] Unexpected error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Public catalog is temporarily unavailable." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
