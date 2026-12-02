import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";

type RouteRow = {
  order_id: string;
  order_status: string;
  shop_latitude: number | null;
  shop_longitude: number | null;
  customer_latitude: number | null;
  customer_longitude: number | null;
};

function validCoordinate(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

export async function POST(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.json({ error: "supabase_not_configured" }, { status: 503 });
  }

  const cookieStore = await cookies();
  const supabase = createServerClient<Database>(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Cookie writes can be unavailable in a read-only render context.
        }
      },
    },
  });

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "authentication_required" }, { status: 401 });
  }

  let body: { orderId?: unknown; captainLatitude?: unknown; captainLongitude?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  if (typeof body.orderId !== "string"
      || !validCoordinate(body.captainLatitude, -90, 90)
      || !validCoordinate(body.captainLongitude, -180, 180)) {
    return NextResponse.json({ error: "invalid_coordinates" }, { status: 400 });
  }

  // This RPC checks the authenticated captain and confirms the order belongs to them.
  const { data, error: permissionError } = await supabase.rpc("captain_get_order_route", {
    p_order_id: body.orderId,
  });
  if (permissionError) {
    return NextResponse.json({ error: "route_access_denied" }, { status: 403 });
  }
  const route = (Array.isArray(data) ? data[0] : data) as RouteRow | null;
  if (!route) {
    return NextResponse.json({ error: "order_not_assigned_to_captain" }, { status: 403 });
  }

  const destinationLatitude = route.order_status === "picked_up"
    ? route.customer_latitude
    : route.shop_latitude;
  const destinationLongitude = route.order_status === "picked_up"
    ? route.customer_longitude
    : route.shop_longitude;
  if (!validCoordinate(destinationLatitude, -90, 90)
      || !validCoordinate(destinationLongitude, -180, 180)) {
    return NextResponse.json({ error: "destination_gps_missing" }, { status: 422 });
  }

  const provider = (process.env.ROUTING_PROVIDER?.trim().toLowerCase() || "mapbox").toLowerCase();
  let routingUrl: URL;
  let trafficAware = false;
  const headers: Record<string, string> = { Accept: "application/json" };

  if (provider === "mapbox") {
    const accessToken = process.env.MAPBOX_ACCESS_TOKEN?.trim();
    if (!accessToken) {
      return NextResponse.json({ error: "routing_provider_not_configured" }, { status: 503 });
    }
    const profile = process.env.MAPBOX_ROUTING_PROFILE?.trim() || "mapbox/driving-traffic";
    if (!["mapbox/driving", "mapbox/driving-traffic"].includes(profile)) {
      return NextResponse.json({ error: "routing_profile_invalid" }, { status: 500 });
    }
    trafficAware = profile === "mapbox/driving-traffic";
    routingUrl = new URL(
      `https://api.mapbox.com/directions/v5/${profile}/${body.captainLongitude},${body.captainLatitude};${destinationLongitude},${destinationLatitude}`
    );
    routingUrl.searchParams.set("access_token", accessToken);
  } else if (provider === "osrm") {
    const baseUrl = process.env.ROUTING_API_BASE_URL?.trim().replace(/\/+$/, "");
    if (!baseUrl) {
      return NextResponse.json({ error: "routing_provider_not_configured" }, { status: 503 });
    }
    try {
      routingUrl = new URL(baseUrl);
      if (routingUrl.protocol !== "https:") throw new Error("HTTPS is required");
    } catch {
      return NextResponse.json({ error: "routing_provider_url_invalid" }, { status: 500 });
    }
    const profile = process.env.ROUTING_PROFILE?.trim() || "driving";
    if (!/^[a-z0-9_-]+$/i.test(profile)) {
      return NextResponse.json({ error: "routing_profile_invalid" }, { status: 500 });
    }
    routingUrl.pathname = `${routingUrl.pathname.replace(/\/+$/, "")}/route/v1/${profile}/${body.captainLongitude},${body.captainLatitude};${destinationLongitude},${destinationLatitude}`;
    const apiKey = process.env.ROUTING_API_KEY?.trim();
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  } else {
    return NextResponse.json({ error: "routing_provider_invalid" }, { status: 500 });
  }

  routingUrl.searchParams.set("overview", "full");
  routingUrl.searchParams.set("geometries", "geojson");
  routingUrl.searchParams.set("steps", "false");

  try {
    const response = await fetch(routingUrl, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      return NextResponse.json({ error: "routing_provider_error" }, { status: 502 });
    }
    const payload = await response.json() as {
      code?: string;
      routes?: Array<{
        distance?: number;
        duration?: number;
        geometry?: { type?: string; coordinates?: [number, number][] };
      }>;
    };
    const selected = payload.routes?.[0];
    if (payload.code !== "Ok" || !selected
        || !Number.isFinite(selected.distance) || !Number.isFinite(selected.duration)
        || selected.geometry?.type !== "LineString"
        || !Array.isArray(selected.geometry.coordinates)) {
      return NextResponse.json({ error: "route_not_found" }, { status: 404 });
    }

    return NextResponse.json({
      distanceMeters: selected.distance,
      durationSeconds: selected.duration,
      geometry: selected.geometry,
      provider,
      trafficAware,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "routing_provider_unreachable" }, { status: 502 });
  }
}
