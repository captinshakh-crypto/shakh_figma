"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Clock3, ExternalLink, MapPin, Navigation, Route as RouteIcon } from "lucide-react";

type Props = {
  orderId: string;
  orderStatus: string;
  captainLatitude?: number | null;
  captainLongitude?: number | null;
  captainAccuracyM?: number | null;
  shopName?: string | null;
  shopAddress?: string | null;
  shopLatitude?: number | null;
  shopLongitude?: number | null;
  customerAddress?: string | null;
  customerLatitude?: number | null;
  customerLongitude?: number | null;
};

type RouteMetrics = {
  distanceMeters: number;
  durationSeconds: number;
  geometry: { type: "LineString"; coordinates: [number, number][] };
  provider: "mapbox" | "osrm";
  trafficAware: boolean;
};

const isValidPoint = (lat?: number | null, lon?: number | null): lat is number =>
  typeof lat === "number" && Number.isFinite(lat) && lat >= -90 && lat <= 90
  && typeof lon === "number" && Number.isFinite(lon) && lon >= -180 && lon <= 180;

function wazeLink(lat?: number | null, lon?: number | null, address?: string | null) {
  const params = new URLSearchParams({ utm_source: "shakh", vehicle_type: "motorcycle" });
  if (isValidPoint(lat, lon)) params.set("ll", `${lat},${lon}`);
  else if (address?.trim()) params.set("q", address.trim());
  else return null;
  params.set("navigate", "yes");
  return `https://waze.com/ul?${params.toString()}`;
}

function formatDistance(meters: number) {
  return meters >= 1000 ? `${(meters / 1000).toFixed(1)} کیلۆمەتر` : `${Math.round(meters)} مەتر`;
}

function formatDuration(seconds: number) {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  if (minutes < 60) return `${minutes} خولەک`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} کاتژمێر و ${rest} خولەک` : `${hours} کاتژمێر`;
}

export default function CaptainRouteMap({
  orderId, orderStatus, captainLatitude, captainLongitude, captainAccuracyM,
  shopName, shopAddress, shopLatitude, shopLongitude,
  customerAddress, customerLatitude, customerLongitude,
}: Props) {
  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState("");
  const lastRequestAtRef = useRef(0);

  const hasCaptain = isValidPoint(captainLatitude, captainLongitude);
  const hasShop = isValidPoint(shopLatitude, shopLongitude);
  const hasCustomer = isValidPoint(customerLatitude, customerLongitude);
  const pickedUp = orderStatus === "picked_up";
  const destination = pickedUp
    ? (hasCustomer ? { lat: customerLatitude!, lon: customerLongitude!, label: "کڕیار" } : null)
    : (hasShop ? { lat: shopLatitude!, lon: shopLongitude!, label: "دوکان" } : null);

  useEffect(() => {
    if (!hasCaptain || !destination) {
      setRouteMetrics(null);
      setRouteError("");
      setRouteLoading(false);
      return;
    }
    // GPS is uploaded every ~20 seconds; recalculate road routing at most once per 35 seconds.
    if (Date.now() - lastRequestAtRef.current < 35000) return;
    const controller = new AbortController();
    lastRequestAtRef.current = Date.now();
    setRouteLoading(true);
    setRouteError("");
    fetch("/api/routing/route", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, captainLatitude, captainLongitude }),
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "route_unavailable");
        return payload as RouteMetrics;
      })
      .then((payload) => {
        if (Array.isArray(payload.geometry?.coordinates) && payload.geometry.coordinates.length > 1) {
          setRouteMetrics(payload);
        } else {
          setRouteMetrics(null);
          setRouteError("route_unavailable");
        }
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setRouteMetrics(null);
        setRouteError(error instanceof Error ? error.message : "route_unavailable");
      })
      .finally(() => setRouteLoading(false));
    return () => controller.abort();
  }, [orderId, captainLatitude, captainLongitude, hasCaptain, pickedUp, destination?.lat, destination?.lon]);

  const mapDocument = useMemo(() => {
    const points = [
      ...(hasShop ? [{ key: "shop", label: shopName || "دوکان", lat: shopLatitude, lon: shopLongitude, color: "#f97316" }] : []),
      ...(hasCaptain ? [{ key: "captain", label: "کاپتن", lat: captainLatitude, lon: captainLongitude, color: "#2563eb" }] : []),
      ...(hasCustomer ? [{ key: "customer", label: "کڕیار", lat: customerLatitude, lon: customerLongitude, color: "#16a34a" }] : []),
    ];
    const geometry = routeMetrics?.geometry ?? null;
    const activeKey = pickedUp ? "customer" : "shop";
    const safeJson = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");
    return `<!doctype html>
<html lang="ckb"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<style>html,body,#map{height:100%;width:100%;margin:0}.leaflet-container{font:12px system-ui,sans-serif}</style></head>
<body><div id="map"></div><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
(function(){
 const points=${safeJson(points)};const geometry=${safeJson(geometry)};const activeKey=${safeJson(activeKey)};
 const map=L.map('map',{scrollWheelZoom:false});
 L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(map);
 const byKey={};const bounds=[];
 points.forEach(p=>{const marker=L.circleMarker([p.lat,p.lon],{radius:p.key==='captain'?9:8,color:'#fff',weight:3,fillColor:p.color,fillOpacity:1}).addTo(map);const label=document.createElement('span');label.textContent=p.label;marker.bindPopup(label);byKey[p.key]=p;bounds.push([p.lat,p.lon]);});
 if(geometry){L.geoJSON(geometry,{style:{color:'#f97316',weight:6,opacity:.95}}).addTo(map);}
 else if(byKey.captain&&byKey[activeKey]){L.polyline([[byKey.captain.lat,byKey.captain.lon],[byKey[activeKey].lat,byKey[activeKey].lon]],{color:'#64748b',weight:4,opacity:.8,dashArray:'7 9'}).addTo(map);}
 // Keep the relationship between all three locations visible without presenting it as a road route.
 if(byKey.shop&&byKey.customer){L.polyline([[byKey.shop.lat,byKey.shop.lon],[byKey.customer.lat,byKey.customer.lon]],{color:'#94a3b8',weight:2,opacity:.65,dashArray:'3 8'}).addTo(map);}
 if(bounds.length>1)map.fitBounds(bounds,{padding:[30,30]});else if(bounds.length===1)map.setView(bounds[0],15);else map.setView([36.19,44.01],12);
})();
</script></body></html>`;
  }, [hasShop, hasCaptain, hasCustomer, shopName, shopLatitude, shopLongitude, captainLatitude, captainLongitude, customerLatitude, customerLongitude, routeMetrics, pickedUp]);

  const shopWaze = wazeLink(shopLatitude, shopLongitude, shopAddress);
  const customerWaze = wazeLink(customerLatitude, customerLongitude, customerAddress);
  const activeWaze = pickedUp ? customerWaze : shopWaze;
  const mapTitle = pickedUp ? "نەخشەی کاپتن بۆ کڕیار" : "نەخشەی کاپتن بۆ دوکان";

  return (
    <section className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 p-4">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-shakh-blue"><MapPin size={19}/></span>
          <div><h3 className="text-sm font-black text-slate-900">نەخشەی سێ شوێنەکە</h3><p className="mt-0.5 text-[11px] text-slate-500">{pickedUp ? "ئێستا: کاپتن ← کڕیار" : "ئێستا: کاپتن ← دوکان"}</p></div>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600">{hasCaptain ? "GPS ـی کاپتن بەردەستە" : "چاوەڕێی GPS ـی کاپتن"}</span>
      </div>
      <iframe title={mapTitle} srcDoc={mapDocument} sandbox="allow-scripts allow-same-origin" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" className="h-72 w-full border-0 sm:h-80"/>
      <div className="grid gap-3 border-t border-slate-100 p-4 sm:grid-cols-2">
        <div className="grid grid-cols-3 gap-2 text-[11px] font-bold text-slate-600">
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-orange-500"/> دوکان</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-blue-600"/> کاپتن</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-green-600"/> کڕیار</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className={`rounded-xl p-3 ${pickedUp ? "bg-slate-50" : "bg-orange-50"}`}><p className="text-[11px] text-slate-500">شوێنی دوکان</p><p className="mt-1 line-clamp-2 text-xs font-bold text-slate-800">{shopName || shopAddress || "شوێنی دوکان تۆمار نەکراوە"}</p></div>
          <div className={`rounded-xl p-3 ${pickedUp ? "bg-green-50" : "bg-slate-50"}`}><p className="text-[11px] text-slate-500">شوێنی کڕیار</p><p className="mt-1 line-clamp-2 text-xs font-bold text-slate-800">{customerAddress || (hasCustomer ? "کۆئۆردینەیتی GPS تۆمارکراوە" : "کۆئۆردینەیت تۆمار نەکراوە")}</p></div>
        </div>
      </div>
      <div className="grid gap-3 border-t border-slate-100 p-4 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-slate-50 p-3"><p className="flex items-center gap-1 text-[11px] text-slate-500"><RouteIcon size={12}/> دووری ڕێگا</p><p className="mt-1 text-sm font-black text-slate-900">{routeLoading ? "..." : routeMetrics ? formatDistance(routeMetrics.distanceMeters) : "بەردەست نییە"}</p></div>
          <div className="rounded-xl bg-slate-50 p-3"><p className="flex items-center gap-1 text-[11px] text-slate-500"><Clock3 size={12}/> کاتی گەیشتن</p><p className="mt-1 text-sm font-black text-slate-900">{routeLoading ? "..." : routeMetrics ? formatDuration(routeMetrics.durationSeconds) : "بەردەست نییە"}</p></div>
          <p className="col-span-2 text-[10px] leading-5 text-slate-500">{routeMetrics ? (routeMetrics.trafficAware ? "ڕێگا و ETA بە Mapbox و لەبەرچاوگرتنی داتای هاتوچۆ هەژمار کراوە؛ بەردەستی داتا بەپێی ناوچە دەگۆڕێت." : "دووری و کات لە خزمەتگوزاری ڕێڕەوی شەقام وەرگیراوە.") : routeLoading ? "خەریکی هەژمارکردنی ڕێڕەوی شەقامە..." : routeError === "routing_provider_not_configured" ? "خزمەتگوزاری ڕێڕەوی ڕێکنەخراوە؛ ROUTING_PROVIDER=mapbox و MAPBOX_ACCESS_TOKEN یان OSRM-compatible زیاد بکە." : hasCaptain && destination ? "ڕێڕەوی شەقام بەردەست نەبوو؛ هێڵی خاڵ‌خاڵ تەنها پەیوەندی نێوان شوێنەکانە، نەک ڕێگای ئۆتۆمبێل." : "بۆ پیشاندانی دووری و ETA، کاپتن دەبێت شوێنکەوتنی GPS چالاک بکات."}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {shopWaze && <a href={shopWaze} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700"><Navigation size={15}/> Waze · دوکان <ExternalLink size={12}/></a>}
          {customerWaze && <a href={customerWaze} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700"><Navigation size={15}/> Waze · کڕیار <ExternalLink size={12}/></a>}
          {activeWaze && <a href={activeWaze} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-shakh-orange px-4 py-2 text-sm font-bold text-white"><Navigation size={16}/> {pickedUp ? "ڕۆیشتن بۆ کڕیار" : "ڕۆیشتن بۆ دوکان"}</a>}
        </div>
      </div>
      <p className="border-t border-slate-100 px-4 py-2 text-[10px] text-slate-400">نەخشە: © OpenStreetMap contributors · Waze ناوەڕاستی ڕێڕەوی دەرەکی دەکاتەوە.</p>
    </section>
  );
}
