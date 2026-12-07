"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin, Navigation, Clock3, Crosshair, ExternalLink, Store, UserRound, Truck } from "lucide-react";

type Props = {
  latitude?: number | null;
  longitude?: number | null;
  accuracyM?: number | null;
  updatedAt?: string | null;
  pickupName?: string | null;
  pickupAddress?: string | null;
  pickupLatitude?: number | null;
  pickupLongitude?: number | null;
  deliveryAddress?: string | null;
  deliveryLatitude?: number | null;
  deliveryLongitude?: number | null;
  routeStage?: "pickup" | "delivery";
};

type Point = {
  key: "captain" | "pickup" | "delivery";
  label: string;
  latitude: number;
  longitude: number;
  color: string;
};

function validPoint(latitude?: number | null, longitude?: number | null): latitude is number {
  return Number.isFinite(latitude) && Number.isFinite(longitude)
    && latitude! >= -90 && latitude! <= 90
    && longitude! >= -180 && longitude! <= 180;
}

export default function OrderLiveMap({
  latitude,
  longitude,
  accuracyM,
  updatedAt,
  pickupName,
  pickupAddress,
  pickupLatitude,
  pickupLongitude,
  deliveryAddress,
  deliveryLatitude,
  deliveryLongitude,
  routeStage = "delivery",
}: Props) {
  const [stale, setStale] = useState(false);

  const hasCaptain = validPoint(latitude, longitude);
  const hasPickup = validPoint(pickupLatitude, pickupLongitude);
  const hasDelivery = validPoint(deliveryLatitude, deliveryLongitude);

  const points = useMemo<Point[]>(() => {
    const rows: Point[] = [];
    if (hasPickup) rows.push({
      key: "pickup",
      label: pickupName?.trim() || "دوکان / شوێنی وەرگرتنی کاڵا",
      latitude: pickupLatitude!,
      longitude: pickupLongitude!,
      color: "#1769aa",
    });
    if (hasCaptain) rows.push({
      key: "captain",
      label: "کاپتن · شوێنی زیندوو",
      latitude: latitude!,
      longitude: longitude!,
      color: "#7c3aed",
    });
    if (hasDelivery) rows.push({
      key: "delivery",
      label: "کڕیار · شوێنی گەیاندن",
      latitude: deliveryLatitude!,
      longitude: deliveryLongitude!,
      color: "#f47721",
    });
    return rows;
  }, [
    hasPickup, pickupName, pickupLatitude, pickupLongitude,
    hasCaptain, latitude, longitude,
    hasDelivery, deliveryLatitude, deliveryLongitude,
  ]);

  const routeStart = hasCaptain
    ? { latitude: latitude!, longitude: longitude! }
    : hasPickup
      ? { latitude: pickupLatitude!, longitude: pickupLongitude! }
      : null;
  const routeEnd = hasCaptain
    ? routeStage === "pickup" && hasPickup
      ? { latitude: pickupLatitude!, longitude: pickupLongitude! }
      : hasDelivery
        ? { latitude: deliveryLatitude!, longitude: deliveryLongitude! }
        : hasPickup
          ? { latitude: pickupLatitude!, longitude: pickupLongitude! }
          : null
    : hasPickup && hasDelivery
      ? { latitude: deliveryLatitude!, longitude: deliveryLongitude! }
      : null;
  const hasRoute = Boolean(routeStart && routeEnd && (
    Math.abs(routeStart.latitude - routeEnd.latitude) > 0.000001
    || Math.abs(routeStart.longitude - routeEnd.longitude) > 0.000001
  ));

  useEffect(() => {
    const updateStale = () => {
      if (!updatedAt || !Number.isFinite(new Date(updatedAt).getTime())) {
        setStale(false);
        return;
      }
      setStale(Date.now() - new Date(updatedAt).getTime() > 90000);
    };
    updateStale();
    const timer = window.setInterval(updateStale, 15000);
    return () => window.clearInterval(timer);
  }, [updatedAt]);

  const routeMapDocument = points.length > 0 ? `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<style>html,body,#map{height:100%;width:100%;margin:0}.leaflet-container{font:12px system-ui,sans-serif}</style>
</head>
<body>
<div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
(function(){
  const points=${JSON.stringify(points)};
  const start=${JSON.stringify(routeStart ? [routeStart.latitude, routeStart.longitude] : null)};
  const end=${JSON.stringify(routeEnd ? [routeEnd.latitude, routeEnd.longitude] : null)};
  const map=L.map('map',{scrollWheelZoom:false});
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(map);
  points.forEach(point=>{
    const marker=L.circleMarker([point.latitude,point.longitude],{
      radius:point.key==='captain'?9:8,
      color:'#ffffff',weight:3,fillColor:point.color,fillOpacity:1
    }).addTo(map);
    const label=document.createElement('span');
    label.textContent=point.label;
    marker.bindPopup(label);
    marker.bindTooltip(label.cloneNode(true),{direction:'top',offset:[0,-8]});
  });
  const bounds=L.latLngBounds(points.map(point=>[point.latitude,point.longitude]));
  if(bounds.isValid() && points.length>1) map.fitBounds(bounds,{padding:[30,30]});
  else if(points.length===1) map.setView([points[0].latitude,points[0].longitude],16);
  if(start && end){
    const routeUrl='https://router.project-osrm.org/route/v1/driving/'+start[1]+','+start[0]+';'+end[1]+','+end[0]+'?overview=full&geometries=geojson';
    fetch(routeUrl).then(response=>{if(!response.ok)throw new Error('route');return response.json()}).then(data=>{
      if(!data.routes||!data.routes[0])throw new Error('route');
      const line=L.geoJSON(data.routes[0].geometry,{style:{color:'#f47721',weight:6,opacity:.92}}).addTo(map);
      map.fitBounds(line.getBounds(),{padding:[30,30]});
    }).catch(()=>{
      const notice=document.createElement('div');
      notice.textContent='Road route is temporarily unavailable; all saved map pins are still shown.';
      notice.style.cssText='position:absolute;z-index:1000;bottom:12px;left:12px;max-width:85%;background:#fff;padding:8px 10px;border-radius:8px;box-shadow:0 1px 5px #0003;font:12px system-ui';
      document.body.appendChild(notice);
    });
  }
})();
</script>
</body>
</html>` : null;

  const targetLatitude = routeEnd?.latitude ?? (hasDelivery ? deliveryLatitude! : hasPickup ? pickupLatitude! : null);
  const targetLongitude = routeEnd?.longitude ?? (hasDelivery ? deliveryLongitude! : hasPickup ? pickupLongitude! : null);
  const targetAddress = routeStage === "pickup" ? pickupAddress : deliveryAddress;
  const startLatitude = routeStart?.latitude ?? (hasPickup ? pickupLatitude! : null);
  const startLongitude = routeStart?.longitude ?? (hasPickup ? pickupLongitude! : null);
  const openUrl = startLatitude !== null && startLatitude !== undefined
    && startLongitude !== null && startLongitude !== undefined
    && targetLatitude !== null && targetLongitude !== null
    ? `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${startLatitude},${startLongitude};${targetLatitude},${targetLongitude}`
    : targetLatitude !== null && targetLongitude !== null
      ? `https://www.openstreetmap.org/?mlat=${targetLatitude}&mlon=${targetLongitude}#map=16/${targetLatitude}/${targetLongitude}`
      : null;
  const wazeUrl = targetLatitude !== null && targetLongitude !== null
    ? `https://waze.com/ul?ll=${targetLatitude},${targetLongitude}&navigate=yes`
    : targetAddress?.trim()
      ? `https://waze.com/ul?q=${encodeURIComponent(targetAddress.trim())}&navigate=yes`
      : null;

  if (points.length === 0) {
    return (
      <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-4 text-sm leading-7 text-slate-500">
        شوێنی GPS ـی دوکان یان کڕیار تۆمار نەکراوە؛ کاتێک خاڵەکان بەردەست بن، نەخشە و ڕێڕەوی گەیاندن لێرە پیشان دەدرێت.
      </section>
    );
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 p-4">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-shakh-blue">
            <MapPin size={19}/>
          </span>
          <div>
            <h3 className="text-sm font-black text-slate-900">نەخشەی دوکان، کاپتن و کڕیار</h3>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {routeStage === "pickup" && hasCaptain && hasPickup
                ? "هێڵی ڕێگای کاپتن بۆ دوکان بۆ وەرگرتنی کاڵا"
                : hasCaptain && hasDelivery
                  ? "هێڵی ڕێگای کاپتن بۆ ناونیشانی گەیاندنی کڕیار"
                  : hasPickup && hasDelivery
                    ? "ڕێڕەوی دوکان بۆ شوێنی گەیاندنی کڕیار"
                    : "خاڵەکانی GPS ـی ئۆردەر"}
            </p>
          </div>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${!hasCaptain ? "bg-slate-100 text-slate-600" : stale ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>
          <span className={`h-2 w-2 rounded-full ${!hasCaptain ? "bg-slate-400" : stale ? "bg-amber-500" : "bg-emerald-500"}`}/>
          {!hasCaptain ? "کاپتن GPS چالاک نەکردووە" : stale ? "شوێنی کاپتن کۆنە" : "شوێنی کاپتن نوێیە"}
        </span>
      </div>

      <div className="relative bg-slate-100">
        <iframe
          title="نەخشەی ڕێڕەوی دوکان و کاپتن و کڕیار"
          srcDoc={routeMapDocument || undefined}
          sandbox="allow-scripts allow-same-origin"
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          className="h-72 w-full border-0 sm:h-80"
        />
        <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-2">
          {hasPickup && <span className="rounded-lg border border-slate-200 bg-white/95 px-2.5 py-2 text-[10px] font-bold text-[#1769aa]"><Store size={12} className="mr-1 inline"/> دوکان</span>}
          {hasCaptain && <span className="rounded-lg border border-slate-200 bg-white/95 px-2.5 py-2 text-[10px] font-bold text-violet-700"><Truck size={12} className="mr-1 inline"/> کاپتن</span>}
          {hasDelivery && <span className="rounded-lg border border-slate-200 bg-white/95 px-2.5 py-2 text-[10px] font-bold text-[#e96916]"><UserRound size={12} className="mr-1 inline"/> کڕیار</span>}
        </div>
      </div>

      <div className="grid gap-3 p-4 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="flex items-center gap-1 text-[11px] text-slate-500"><Clock3 size={12}/> دوا نوێکردنەوەی کاپتن</p>
            <p className="mt-1 text-xs font-bold text-slate-800">{updatedAt ? new Date(updatedAt).toLocaleString("ckb-IQ") : "هێشتا شوێن نەنێردراوە"}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="flex items-center gap-1 text-[11px] text-slate-500"><Crosshair size={12}/> وردی GPS ـی کاپتن</p>
            <p className="mt-1 text-xs font-bold text-slate-800">
              {accuracyM !== null && accuracyM !== undefined ? `نزیکەی ${Math.round(accuracyM)} مەتر` : "بەردەست نییە"}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {wazeUrl && <a href={wazeUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-shakh-orange px-4 py-2.5 text-sm font-bold text-white transition hover:opacity-90">
            <Navigation size={16}/> ڕێگای گەیاندن لە Waze <ExternalLink size={13}/>
          </a>}
          {openUrl && <a href={openUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-shakh-blue px-4 py-2.5 text-sm font-bold text-white transition hover:opacity-90">
            <MapPin size={16}/> کردنەوەی ڕێگا لە نەخشە <ExternalLink size={13}/>
          </a>}
        </div>
      </div>
      <p className="border-t border-slate-100 px-4 py-2 text-[10px] text-slate-400">نەخشە: © OpenStreetMap contributors</p>
    </section>
  );
}
