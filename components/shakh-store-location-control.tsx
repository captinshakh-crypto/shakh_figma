"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Crosshair, ExternalLink, MapPin, Navigation, RefreshCw, Store } from "lucide-react";

type StoreLocation = {
  latitude: number;
  longitude: number;
  accuracy_m: number | null;
  captured_at: string;
  updated_at: string;
};

function getCurrentPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("ئەم وێبگەڕە پشتگیری GPS ناکات."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      resolve,
      (error) => {
        const message = error.code === error.PERMISSION_DENIED
          ? "مۆڵەتی GPS ڕەتکرایەوە؛ لە ڕێکخستنەکانی وێبگەڕ ڕێگە بە شوێن بدە."
          : error.code === error.POSITION_UNAVAILABLE
            ? "شوێنی GPS بەردەست نییە؛ GPS ـی ئامێرەکەت چالاک بکە."
            : "وەرگرتنی شوێنی GPS کاتی زۆری برد؛ دووبارە هەوڵ بدەرەوە.";
        reject(new Error(message));
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 25000 }
    );
  });
}

export default function ShakhStoreLocationControl() {
  const [location, setLocation] = useState<StoreLocation | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const loadLocation = useCallback(async () => {
    setLoading(true);
    const { data, error } = await createClient().rpc("admin_get_shakh_store_location");
    if (error) {
      setLocation(null);
      setMessage("نەتوانرا شوێنی شاخ ستۆر بخوێندرێتەوە: " + error.message);
      setLoading(false);
      return;
    }
    const saved = data?.[0] as StoreLocation | undefined;
    setLocation(saved || null);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadLocation();
  }, [loadLocation]);

  async function captureAndSave() {
    setSaving(true);
    setMessage("GPS ـی شاخ ستۆر وەردەگیرێت؛ تکایە لە شوێنی ڕاستەقینەی دوکان بوەستە.");
    try {
      const position = await getCurrentPosition();
      const { error } = await createClient().rpc("admin_save_shakh_store_location", {
        p_latitude: position.coords.latitude,
        p_longitude: position.coords.longitude,
        p_accuracy_m: position.coords.accuracy,
      });
      if (error) throw error;
      setMessage("شوێنی GPS ـی شاخ ستۆر تۆمار کرا و لە ئۆردەرە نوێیەکاندا بەکار دەهێنرێت.");
      await loadLocation();
    } catch (error) {
      setMessage(error instanceof Error
        ? error.message
        : "تۆمارکردنی شوێنی شاخ ستۆر سەرکەوتوو نەبوو.");
    } finally {
      setSaving(false);
    }
  }

  const hasLocation = location !== null
    && Number.isFinite(location.latitude)
    && Number.isFinite(location.longitude);
  const latitude = hasLocation ? location.latitude : null;
  const longitude = hasLocation ? location.longitude : null;
  const bbox = hasLocation
    ? [
        longitude! - 0.004 / Math.max(Math.cos(latitude! * Math.PI / 180), 0.25),
        latitude! - 0.003,
        longitude! + 0.004 / Math.max(Math.cos(latitude! * Math.PI / 180), 0.25),
        latitude! + 0.003,
      ].map((value) => value.toFixed(6)).join(",")
    : null;
  const embedUrl = hasLocation
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${latitude},${longitude}`
    : null;
  const mapUrl = hasLocation
    ? `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`
    : null;

  return (
    <section dir="rtl" className="mt-5 overflow-hidden rounded-2xl border border-orange-100 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-orange-100 bg-gradient-to-l from-orange-50 to-white p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-orange-100 text-[#f47721]"><Store size={21}/></span>
          <div>
            <p className="text-[10px] font-black text-[#f47721]">GPS · دوکانی فەرمی</p>
            <h2 className="mt-1 text-base font-black text-[#0a2d50]">SHAKH STORE</h2>
            <p className="mt-1 text-[11px] text-slate-500">شوێنی خاڵی وەرگرتنی کاڵا بۆ کاپتن و کڕیاری ئۆردەرە چالاکەکان.</p>
          </div>
        </div>
        <span className={`rounded-full px-3 py-1.5 text-[11px] font-black ${hasLocation ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
          {hasLocation ? "شوێن تۆمارکراوە" : "شوێن هێشتا تۆمار نەکراوە"}
        </span>
      </div>
      <div className="p-4 sm:p-5">
        <p className="text-sm leading-7 text-slate-600">
          لە شوێنی ڕاستەقینەی شاخ ستۆر بوەستە و GPS تۆمار بکە. لەبەر ئەوەی زۆنە گشتییەکانی گەیاندن دامەزراون، شوێنی دوکان دەبێت لەگەڵ ناوەندی زۆنە بازنەییەکان بگونجێت؛ گۆڕینی دواتری شوێن پێویستی بە ڕێکخستنی زۆنەکان هەیە.
        </p>
        {hasLocation && embedUrl && (
          <>
            <iframe title="شوێنی GPS ـی شاخ ستۆر" src={embedUrl} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" className="mt-4 h-56 w-full rounded-xl border-0 sm:h-64"/>
            <div className="mt-3 grid gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 sm:grid-cols-2">
              <span><Crosshair size={13} className="mr-1 inline text-[#f47721]"/> {latitude!.toFixed(6)}, {longitude!.toFixed(6)}</span>
              <span>{location.accuracy_m !== null ? `وردی GPS: ±${Math.round(location.accuracy_m)} مەتر` : "وردی GPS بەردەست نییە"}</span>
              <span className="sm:col-span-2">دوا تۆمارکردن: {new Date(location.updated_at).toLocaleString("ckb-IQ")}</span>
            </div>
          </>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => void captureAndSave()} disabled={saving || loading}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#f47721] px-4 py-2.5 text-sm font-black text-white transition hover:bg-orange-700 disabled:opacity-50">
            {saving ? <RefreshCw size={16} className="animate-spin"/> : <Crosshair size={16}/>}
            {saving ? "وەرگرتنی شوێنی GPS..." : hasLocation ? "نوێکردنەوەی شوێنی شاخ ستۆر" : "تۆمارکردنی شوێنی شاخ ستۆر بە GPS"}
          </button>
          {mapUrl && <a href={mapUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700"><MapPin size={15}/> کردنەوە لە نەخشە <ExternalLink size={12}/></a>}
          {hasLocation && <a href={`https://waze.com/ul?ll=${latitude},${longitude}&navigate=yes`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-orange-100 bg-orange-50 px-4 py-2.5 text-sm font-bold text-orange-800"><Navigation size={15}/> Waze <ExternalLink size={12}/></a>}
        </div>
        {message && <p role="status" className="mt-3 rounded-xl bg-sky-50 p-3 text-xs leading-6 text-sky-900">{message}</p>}
      </div>
    </section>
  );
}
