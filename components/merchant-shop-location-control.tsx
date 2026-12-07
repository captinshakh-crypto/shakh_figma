"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Crosshair, ExternalLink, MapPin, Navigation, RefreshCw, Store } from "lucide-react";

type Props = {
  merchantId: string;
  businessName: string;
};

type ShopLocation = {
  merchant_id: string;
  business_name: string;
  shop_latitude: number | null;
  shop_longitude: number | null;
  accuracy_m: number | null;
  captured_at: string | null;
  updated_at: string | null;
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

export default function MerchantShopLocationControl({ merchantId, businessName }: Props) {
  const [location, setLocation] = useState<ShopLocation | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function loadLocation() {
    setLoading(true);
    const { data, error } = await createClient().rpc("merchant_get_shop_location");
    if (error) {
      setMessage("نەتوانرا شوێنی تۆمارکراوی دوکان بخوێندرێتەوە: " + error.message);
      setLocation(null);
      setLoading(false);
      return;
    }
    const row = (data || []).find((item) => item.merchant_id === merchantId) as ShopLocation | undefined;
    setLocation(row && Number.isFinite(row.shop_latitude) && Number.isFinite(row.shop_longitude) ? row : null);
    setLoading(false);
  }

  useEffect(() => {
    void loadLocation();
    // The merchant identifier is stable for the current dashboard session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [merchantId]);

  async function captureAndSave() {
    setSaving(true);
    setMessage("GPS ـی دوکان وەردەگیرێت؛ تکایە لە شوێنی ڕاستەقینەی دوکان بوەستە.");
    try {
      const position = await getCurrentPosition();
      const { error } = await createClient().rpc("merchant_save_shop_location", {
        p_latitude: position.coords.latitude,
        p_longitude: position.coords.longitude,
        p_accuracy_m: position.coords.accuracy,
      });
      if (error) throw error;
      setMessage("شوێنی GPS ـی دوکان بە سەرکەوتوویی تۆمار و نوێ کرایەوە.");
      await loadLocation();
    } catch (error) {
      setMessage(error instanceof Error
        ? error.message
        : "تۆمارکردنی شوێنی دوکان سەرکەوتوو نەبوو.");
    } finally {
      setSaving(false);
    }
  }

  const hasLocation = location !== null
    && Number.isFinite(location.shop_latitude)
    && Number.isFinite(location.shop_longitude);
  const latitude = hasLocation ? location.shop_latitude! : null;
  const longitude = hasLocation ? location.shop_longitude! : null;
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
    <section dir="rtl" className="mt-5 overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-100 bg-gradient-to-l from-blue-50 to-white p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-blue-100 text-[#1769aa]"><Store size={21}/></span>
          <div>
            <p className="text-[10px] font-black text-[#f47721]">GPS · شوێنی دوکان</p>
            <h2 className="mt-1 text-base font-black text-[#0a2d50]">{businessName}</h2>
            <p className="mt-1 text-[11px] text-slate-500">ئەم خاڵە بۆ کاپتن و کڕیاری ئەو ئۆردەرانە دەردەکەوێت کە پەیوەندییان بە دوکانەکەتەوە هەیە.</p>
          </div>
        </div>
        <span className={`rounded-full px-3 py-1.5 text-[11px] font-black ${hasLocation ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
          {hasLocation ? "شوێن تۆمارکراوە" : "شوێن هێشتا تۆمار نەکراوە"}
        </span>
      </div>
      <div className="p-4 sm:p-5">
        <p className="text-sm leading-7 text-slate-600">
          لە ناو دوکانەکەت بوەستە و دوکمەی خوارەوە دابگرە. شوێنی دوکان بە GPS تۆمار دەکرێت؛ شوێنی کڕیار لە کاتی ئۆردەر و شوێنی زیندووی کاپتن دواتر لە هەمان نەخشەدا پیشان دەدرێن.
        </p>
        {hasLocation && embedUrl && (
          <>
            <iframe title="شوێنی GPS ـی دوکان" src={embedUrl} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" className="mt-4 h-56 w-full rounded-xl border-0 sm:h-64"/>
            <div className="mt-3 grid gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 sm:grid-cols-2">
              <span><Crosshair size={13} className="mr-1 inline text-[#1769aa]"/> {latitude!.toFixed(6)}, {longitude!.toFixed(6)}</span>
              <span>{location?.accuracy_m !== null && location?.accuracy_m !== undefined ? `وردی GPS: ±${Math.round(location.accuracy_m)} مەتر` : "وردی GPS بەردەست نییە"}</span>
              <span className="sm:col-span-2">دوا تۆمارکردن: {location?.updated_at ? new Date(location.updated_at).toLocaleString("ckb-IQ") : "—"}</span>
            </div>
          </>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => void captureAndSave()} disabled={saving || loading}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#1769aa] px-4 py-2.5 text-sm font-black text-white transition hover:bg-[#0b568f] disabled:opacity-50">
            {saving ? <RefreshCw size={16} className="animate-spin"/> : <Crosshair size={16}/>}
            {saving ? "وەرگرتنی شوێنی GPS..." : hasLocation ? "نوێکردنەوەی شوێنی دوکان" : "تۆمارکردنی شوێنی دوکان بە GPS"}
          </button>
          {mapUrl && <a href={mapUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700"><MapPin size={15}/> کردنەوە لە نەخشە <ExternalLink size={12}/></a>}
          {hasLocation && <a href={`https://waze.com/ul?ll=${latitude},${longitude}&navigate=yes`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-orange-100 bg-orange-50 px-4 py-2.5 text-sm font-bold text-orange-800"><Navigation size={15}/> Waze <ExternalLink size={12}/></a>}
        </div>
        {message && <p role="status" className="mt-3 rounded-xl bg-sky-50 p-3 text-xs leading-6 text-sky-900">{message}</p>}
        <p className="mt-3 text-[10px] leading-5 text-slate-400">
          تێبینی: ئەگەر زۆنی گەیاندنت دروست کردبێت، شوێنی دوکان ناتوانرێت بە شێوەی خۆکار بگوازرێتەوە؛ بۆ پاراستنی سنووری زۆنەکان، شوێنی نوێ دەبێت لەگەڵ ڕێکخستنی زۆنەکان بگونجێت.
        </p>
      </div>
    </section>
  );
}
