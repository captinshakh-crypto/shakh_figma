"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { LocateFixed, MapPin, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { ZoneBoundaryEditor, type ZoneBoundary } from "@/components/zone-boundary-editor";
import { ZoneCircleEditor } from "@/components/zone-circle-editor";

type Zone = {
  id: string;
  name: string;
  description: string | null;
  delivery_fee_iqd: number;
  merchant_id: string | null;
  shakh_delivery_share_iqd: number;
  captain_delivery_share_iqd: number;
  is_active: boolean;
  boundary_geojson: ZoneBoundary | null;
  zone_type: "polygon" | "circle";
  circle_center_latitude: number | null;
  circle_center_longitude: number | null;
  circle_outer_radius_m: number | null;
  circle_ring_order: number | null;
};

type CircleCenter = { latitude: number; longitude: number };

const initialForm = {
  name: "",
  description: "",
  fee: "1000",
  isActive: true,
};

export default function MerchantZonesPage() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [merchantName, setMerchantName] = useState("");
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [boundary, setBoundary] = useState<ZoneBoundary | null>(null);
  const [shopCenter, setShopCenter] = useState<CircleCenter | null>(null);
  const [shopAccuracy, setShopAccuracy] = useState<number | null>(null);
  const [shopLocationCapturedAt, setShopLocationCapturedAt] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [boundaryEditorVersion, setBoundaryEditorVersion] = useState(0);
  const [zoneType, setZoneType] = useState<"polygon" | "circle">("circle");
  const [outerRadiusKm, setOuterRadiusKm] = useState("1");

  const fee = Number(form.fee);
  const validFee = Number.isSafeInteger(fee) && fee >= 0;

  async function load() {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { window.location.href = "/login"; return; }

    const [{ data: profile }, { data: merchant, error: merchantError }] = await Promise.all([
      supabase.from("profiles").select("role").eq("id", user.id).single(),
      supabase.from("merchant_profiles")
        .select("id,business_name,merchant_type,approval_status")
        .eq("user_id", user.id)
        .eq("approval_status", "approved")
        .maybeSingle(),
    ]);
    if (merchantError) throw merchantError;
    if (!merchant || profile?.role !== merchant.merchant_type) {
      window.location.href = "/dashboard";
      return;
    }

    setMerchantName(merchant.business_name);
    const { data: savedLocation, error: locationError } = await supabase.from("merchant_shop_locations").select("shop_latitude,shop_longitude,shop_location_accuracy_m,captured_at").eq("merchant_id", merchant.id).maybeSingle();
    if (locationError) throw locationError;
    if (savedLocation) {
      setShopCenter({ latitude: Number(savedLocation.shop_latitude), longitude: Number(savedLocation.shop_longitude) });
      setShopAccuracy(savedLocation.shop_location_accuracy_m === null ? null : Number(savedLocation.shop_location_accuracy_m));
      setShopLocationCapturedAt(savedLocation.captured_at);
    }
    const { data, error } = await supabase.from("service_zones")
      .select("id,name,description,delivery_fee_iqd,merchant_id,shakh_delivery_share_iqd,captain_delivery_share_iqd,is_active,boundary_geojson,zone_type,circle_center_latitude,circle_center_longitude,circle_outer_radius_m,circle_ring_order")
      .eq("merchant_id", merchant.id)
      .order("name");
    if (error) throw error;
    setZones((data || []) as unknown as Zone[]);
    setLoading(false);
  }

  useEffect(() => {
    load().catch(() => { setMessage("نەتوانرا زۆنەکان باربکرێن."); setLoading(false); });
  }, []);

  async function captureShopLocation() {
    if (!navigator.geolocation) { setMessage("ئەم وێبگەڕە پشتگیری GPS ناکات."); return; }
    setLocating(true); setMessage("");
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }));
      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;
      const accuracy = Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null;
      const { error } = await createClient().rpc("merchant_save_shop_location", { p_latitude: latitude, p_longitude: longitude, p_accuracy_m: accuracy ?? undefined });
      if (error) throw error;
      setShopCenter({ latitude, longitude }); setShopAccuracy(accuracy); setShopLocationCapturedAt(new Date().toISOString());
      setBoundary(null); setBoundaryEditorVersion((version) => version + 1);
      setMessage("شوێنی دوکان بە GPS پاشەکەوت کرا؛ ئەم خاڵە ناوەندی زۆنەکان دەبێت.");
    } catch (error) {
      const geoError = error as GeolocationPositionError;
      const descriptions: Record<number,string> = { 1: "ڕێگەپێدانی GPS ڕەتکرایەوە؛ لە ڕێکخستنەکانی وێبگەڕدا شوێن چالاک بکە.", 2: "شوێنی GPS نەدۆزرایەوە؛ GPS بپشکنە و دووبارە هەوڵ بدەرەوە.", 3: "وەرگرتنی شوێنی GPS کاتی زۆری برد؛ دووبارە هەوڵ بدەرەوە." };
      setMessage(typeof geoError?.code === "number" ? (descriptions[geoError.code] || "وەرگرتنی GPS سەرکەوتوو نەبوو.") : error instanceof Error ? error.message : "پاشەکەوتکردنی شوێنی دوکان سەرکەوتوو نەبوو.");
    } finally { setLocating(false); }
  }
  function editZone(zone: Zone) {
    setEditingId(zone.id);
    setBoundaryEditorVersion((version) => version + 1);
    setBoundary(zone.boundary_geojson);
    setZoneType(zone.zone_type || "polygon");
setOuterRadiusKm(zone.circle_outer_radius_m ? String(zone.circle_outer_radius_m / 1000) : "1");
    setForm({
      name: zone.name,
      description: zone.description || "",
      fee: String(zone.delivery_fee_iqd),
      isActive: zone.is_active,
    });
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetForm() {
    setEditingId(null);
    setForm(initialForm);
    setBoundary(null);
    setZoneType("circle");

    const lastRadius = circleZones.reduce((max, item) => Math.max(max, item.circle_outer_radius_m || 0), 0);
    setOuterRadiusKm(String(Math.max(1, (lastRadius + 1000) / 1000)));
    setBoundaryEditorVersion((version) => version + 1);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedOuterRadiusKm = Number(outerRadiusKm);
    if (!shopCenter) { setMessage("پێش درووستکردنی زۆن، سەرەتا شوێنی دوکان بە GPS دیاری بکە."); return; }
    if (!validFee || !form.name.trim()) {
      setMessage("ناوی زۆن و کرێی گەیاندنی دروست بنووسە.");
      return;
    }
    if (zoneType === "circle") {
      if (!effectiveCircleCenter) {
        setMessage("تکایە ناوەندی دوکان لەسەر نەخشە دیاری بکە.");
        return;
      }
      if (!Number.isFinite(parsedOuterRadiusKm) || parsedOuterRadiusKm <= innerRadiusM / 1000 || parsedOuterRadiusKm > 100) {
        setMessage("کۆتایی مەودای بازنە دەبێت لە کۆتایی زۆنی پێشوو زیاتر و لە ١٠٠ کیلۆمەتر کەمتر بێت.");
        return;
      }
    } else if (!boundary || boundary.coordinates?.[0]?.length < 4) {
      setMessage("بۆ زۆنی پۆلیگۆن لانیکەم سێ خاڵ لەسەر نەخشە دیاری بکە.");
      return;
    }

    setSaving(true);
    setMessage("");
    try {
      const supabase = createClient();
      const args = {
        p_name: form.name.trim(),
        p_description: form.description.trim(),
        p_delivery_fee_iqd: fee,
        p_is_active: form.isActive,
        ...(editingId ? { p_zone_id: editingId } : {}),
      };
      if (zoneType === "circle") {
        const { data: savedZoneId, error } = await supabase.rpc("merchant_save_service_zone_circle", {
          ...args,
          p_center_latitude: shopCenter!.latitude,
          p_center_longitude: shopCenter!.longitude,
          p_outer_radius_m: Math.round(parsedOuterRadiusKm * 1000),
        });
        if (error) throw error;
        if (!savedZoneId) throw new Error("ناسنامەی زۆنی بازنەیی وەرنەگیرا.");
        setMessage(editingId ? "زۆنی بازنەیی نوێ کرایەوە." : "زۆنی بازنەیی تایبەت بە دوکانەکەت زیاد کرا.");
      } else {
        const { data: savedZoneId, error } = await supabase.rpc("merchant_save_service_zone", {
          ...args,
          p_boundary_geojson: boundary,
        });
        if (error) throw error;
        if (!savedZoneId) throw new Error("ناسنامەی زۆن وەرنەگیرا.");
        setMessage(editingId ? "زۆن و سنووری پۆلیگۆن نوێ کرانەوە." : "زۆنی پۆلیگۆن زیاد کرا.");
      }
      resetForm();
      if (zoneType === "circle") setOuterRadiusKm(String(Math.round((parsedOuterRadiusKm + 1) * 10) / 10));
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "پاشەکەوتکردنی زۆن سەرکەوتوو نەبوو.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleZone(zone: Zone) {
    setSaving(true);
    setMessage("");
    const { error } = await createClient().rpc("merchant_set_service_zone_active", {
      p_zone_id: zone.id,
      p_is_active: !zone.is_active,
    });
    setSaving(false);
    setMessage(error?.message || (zone.is_active ? "زۆن ناچالاک کرا." : "زۆن چالاک کرایەوە."));
    if (!error) await load();
  }

async function deleteZone(zone: Zone) {
    const confirmed = window.confirm(
      `دڵنیایت لە سڕینەوەی زۆنی «${zone.name}»؟ ئەم کردارە ناگەڕێتەوە.`
    );
    if (!confirmed) return;

    setSaving(true);
    setMessage("");
    try {
      const { error } = await createClient().rpc("merchant_delete_service_zone", {
        p_zone_id: zone.id,
      });
      if (error) throw new Error(error.message);

      if (editingId === zone.id) {
        const remainingCircleZones = circleZones.filter((item) => item.id !== zone.id);
        const remainingOuterRadius = remainingCircleZones.reduce(
          (max, item) => Math.max(max, item.circle_outer_radius_m || 0),
          0
        );
        setEditingId(null);
        setForm(initialForm);
        setBoundary(null);
        setZoneType("circle");

        setOuterRadiusKm(String(Math.max(1, (remainingOuterRadius + 1000) / 1000)));
        setBoundaryEditorVersion((version) => version + 1);
      }

      setMessage("زۆن بە سەرکەوتوویی سڕایەوە.");
      await load().catch(() => {
        setMessage("زۆن سڕایەوە، بەڵام نوێکردنەوەی لیستی زۆنەکان سەرکەوتوو نەبوو.");
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message.toLowerCase() : "";
      if (reason.includes("existing orders") || reason.includes("order history")) {
        setMessage("ئەم زۆنە لە ئۆردەری پێشوودا بەکارهاتووە؛ بۆ پاراستنی مێژووی ئۆردەر ناتوانرێت بسڕدرێتەوە. تکایە ناچالاکی بکە.");
      } else if (reason.includes("merchant")) {
        setMessage("ئەم زۆنە بە دوکانێکەوە بەستراوەتەوە. سەرەتا پەیوەندیی زۆن لە دوکانەکە لاببە، پاشان بیسڕەوە.");
      } else if (reason.includes("outermost") || reason.includes("later circular")) {
        setMessage("تەنها دەرەوەترین هەڵقەی زۆنی بازنەیی دەتوانرێت بسڕدرێتەوە. سەرەتا هەڵقە دەرەکییەکان بسڕەوە یان ئەم زۆنە ناچالاک بکە.");
      } else {
        setMessage(error instanceof Error ? error.message : "سڕینەوەی زۆن سەرکەوتوو نەبوو.");
      }
    } finally {
      setSaving(false);
    }
  }

    const circleZones = useMemo(
    () => zones.filter((zone) => zone.zone_type === "circle").sort((a, b) => (a.circle_ring_order || 0) - (b.circle_ring_order || 0)),
    [zones]
  );
  const editingZone = zones.find((zone) => zone.id === editingId) || null;
  const innerRadiusM = useMemo(() => {
    const ringOrder = editingZone?.zone_type === "circle" ? editingZone.circle_ring_order || 0 : Number.MAX_SAFE_INTEGER;
    return circleZones.reduce((max, item) => item.circle_ring_order !== null && item.circle_ring_order < ringOrder
      ? Math.max(max, item.circle_outer_radius_m || 0) : max, 0);
  }, [circleZones, editingZone]);
  const effectiveCircleCenter = shopCenter;
  const activeCount = useMemo(() => zones.filter((zone) => zone.is_active).length, [zones]);

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/dashboard/store" className="font-bold text-shakh-blue">← بەشی فرۆشگا</Link>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-black">زۆنەکانی گەیاندنی {merchantName || "دوکان"}</h1>
            <p className="mt-2 text-sm leading-6 text-slate-500">زۆنی تایبەت بۆ دوکانەکەت دروست بکە. ئۆردەرەکانی ئەم زۆنانە تەنها بۆ کاپتنی پەیوەست بە هەمان دوکان بەردەستن.</p>
          </div>
          <span className="rounded-full bg-blue-50 px-4 py-2 text-sm font-bold text-shakh-blue">{activeCount} زۆنی چالاک</span>
        </div>

        {message && <p role="status" className="mt-5 rounded-xl bg-blue-50 p-4 text-sm text-blue-800">{message}</p>}
        <section className="mt-6 rounded-2xl border border-blue-100 bg-white p-5 shadow-soft">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="flex items-center gap-2 text-xl font-black"><MapPin className="text-shakh-blue"/> شوێنی سەرەکی دوکان</h2>
            <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-600">پێش درووستکردنی زۆن، شوێنی ڕاستەقینەی دوکان بە GPS وەربگرە. ئەم خاڵە لە نەخشەی زۆنەکاندا پیشان دەدرێت و ناوەندی بازنەکان دەبێت.</p></div>
            <button type="button" onClick={() => void captureShopLocation()} disabled={locating || saving} className="inline-flex items-center gap-2 rounded-xl bg-shakh-blue px-4 py-3 text-sm font-black text-white disabled:opacity-50"><LocateFixed size={17}/>{locating ? "GPS شوێن دەدۆزێتەوە..." : shopCenter ? "نوێکردنەوەی شوێن بە GPS" : "دیاریکردنی شوێن بە GPS"}</button>
          </div>
          {shopCenter ? <div className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50 p-4">
            <p className="font-black text-emerald-900">شوێنی دوکان پاشەکەوت کرا</p>
            <p dir="ltr" className="mt-2 break-all font-mono text-sm text-emerald-800">{shopCenter.latitude.toFixed(6)}, {shopCenter.longitude.toFixed(6)}</p>
            <p className="mt-2 text-sm text-emerald-800">وردی GPS: {shopAccuracy === null ? "بەردەست نییە" : `${Math.round(shopAccuracy)} مەتر`}</p>
            {shopLocationCapturedAt && <p className="mt-1 text-xs text-emerald-800">کاتی تۆمارکردن: {new Date(shopLocationCapturedAt).toLocaleString("ckb-IQ", { timeZone: "Asia/Baghdad" })}</p>}
            <a href={`https://www.openstreetmap.org/?mlat=${shopCenter.latitude}&mlon=${shopCenter.longitude}#map=17/${shopCenter.latitude}/${shopCenter.longitude}`} target="_blank" rel="noreferrer" className="mt-3 inline-flex text-sm font-bold text-shakh-blue underline">بینینی لە نەخشەی گەورە</a>
            <p className="mt-2 text-xs leading-6 text-emerald-900">خاڵی ناوەند لە نەخشەی درووستکردنی زۆن نیشان دەدرێت. پاش درووستکردنی زۆن، شوێنی سەرەکی بۆ پاراستنی ئۆردەرەکان دەبەسترێت.</p>
          </div> : <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">هێشتا شوێنی دوکان تۆمار نەکراوە. تا GPS دیاری نەکەیت، زیادکردنی زۆن ڕێگەپێدراو نابێت.</p>}
        </section>

        <section className="mt-6 rounded-2xl bg-white p-6 shadow-soft">
          <div className="flex items-center gap-2">
            {editingId ? <Pencil className="text-shakh-orange"/> : <Plus className="text-shakh-orange"/>}
            <h2 className="text-xl font-black">{editingId ? "دەستکاریکردنی زۆن" : "زیادکردنی زۆنی نوێ"}</h2>
          </div>
          <form onSubmit={save} className="mt-5 space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-sm font-bold">ناوی زۆن / گەڕەک
                <input required maxLength={120} value={form.name} onChange={(event) => setForm((old) => ({ ...old, name: event.target.value }))} placeholder="بۆ نموونە: عەنکاوە" className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"/>
              </label>
              <label className="block text-sm font-bold">تێبینی (ئارەزوومەندانە)
                <input maxLength={500} value={form.description} onChange={(event) => setForm((old) => ({ ...old, description: event.target.value }))} placeholder="سنووری ناوچە یان وردەکاری" className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"/>
              </label>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-sm font-bold">کرێی گەیاندنی تایبەت بە دوکان (د.ع)
                <input required type="number" min="0" step="1" value={form.fee} onChange={(event) => setForm((old) => ({ ...old, fee: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"/>
              </label>
              <div className="rounded-xl bg-blue-50 p-4 text-sm leading-6 text-blue-900">
                ئەم کرێیە بۆ ئۆردەرەکانی دوکانەکەت بەکاردێت. کاتێک سوپەر ئەدمین کاپتنی دوکانەکەت دیاری دەکات، کۆمسیۆنی گەیاندن بە یاساکانی سیستەم هەژمار دەکرێت.
              </div>
            </div>

            {!editingId && (
              <label className="block text-sm font-bold">شێوەی زۆن
                <select value={zoneType} onChange={(event) => setZoneType(event.target.value as "circle" | "polygon")} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3">
                  <option value="circle">بازنەیی / هەڵقەیی (پێشنیارکراو)</option>
                  <option value="polygon">پۆلیگۆن / سنووری دەستی</option>
                </select>
              </label>
            )}
            {zoneType === "circle" ? (
              <div className="space-y-3">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl bg-blue-50 p-4">
                    <p className="text-xs font-bold text-blue-800">سەرەتای ئەم زۆنە</p>
                    <p className="mt-1 text-xl font-black text-blue-900">{(innerRadiusM / 1000).toFixed(2)} کم</p>
                    <p className="mt-1 text-xs text-blue-700">کۆتایی زۆنی پێشوو؛ بۆشایی لە نێوان زۆنەکاندا نییە.</p>
                  </div>
                  <label className="block text-sm font-bold">کۆتایی بازنە (کم)
                    <input type="number" required min={Math.max(0.001, innerRadiusM / 1000 + 0.001)} max="100" step="0.001" value={outerRadiusKm} onChange={(event) => setOuterRadiusKm(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"/>
                  </label>
                </div>
                <ZoneCircleEditor
                  key={`${editingId || "new-circle"}-${shopCenter?.latitude ?? "no-gps"}-${shopCenter?.longitude ?? "no-gps"}`}
                  center={effectiveCircleCenter}
                  onChange={() => {}}
                  innerRadiusM={innerRadiusM}
                  outerRadiusM={Math.max(1, Math.round((Number(outerRadiusKm) || 0) * 1000))}
                  allowCenterChange={false}
                />
              </div>
            ) : (
              <ZoneBoundaryEditor key={`${editingId || "new-zone"}-${boundaryEditorVersion}`} initialValue={boundary} onChange={setBoundary} center={shopCenter} />
            )}

            <label className="flex items-center gap-3 text-sm font-bold">
              <input type="checkbox" checked={form.isActive} onChange={(event) => setForm((old) => ({ ...old, isActive: event.target.checked }))} className="h-4 w-4"/>
              ئەم زۆنە چالاک بێت و لە Checkout پیشان بدرێت
            </label>

            <div className="flex flex-wrap gap-2">
              <button disabled={saving || !shopCenter || !validFee || !form.name.trim() || (zoneType === "circle" && (!effectiveCircleCenter || Number(outerRadiusKm) * 1000 <= innerRadiusM || Number(outerRadiusKm) > 100)) || (zoneType === "polygon" && (!boundary || boundary.coordinates?.[0]?.length < 4))} className="inline-flex items-center gap-2 rounded-xl bg-shakh-orange px-5 py-3 font-bold text-white disabled:opacity-50">
                <Save size={17}/>{saving ? "پاشەکەوت دەکرێت..." : editingId ? "پاشەکەوتکردنی گۆڕانکاری" : "زیادکردنی زۆن"}
              </button>
              {editingId && <button type="button" onClick={resetForm} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-5 py-3 font-bold text-slate-700"><X size={17}/> هەڵوەشاندنەوە</button>}
            </div>
          </form>
        </section>

        <section className="mt-7">
          <h2 className="text-xl font-black">هەموو زۆنەکان ({zones.length})</h2>
          {loading ? <p className="mt-4 text-sm text-slate-500">بارکردن...</p> : zones.length === 0 ? (
            <p className="mt-4 rounded-2xl bg-white p-8 text-center text-slate-500">هێشتا هیچ زۆنێک زیاد نەکراوە. لەسەرەوە یەکەم زۆن زیاد بکە.</p>
          ) : zones.map((zone) => (
            <article key={zone.id} className="mt-3 rounded-2xl bg-white p-5 shadow-soft">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-black">{zone.name}</h3>
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${zone.is_active ? "bg-green-50 text-green-700" : "bg-slate-100 text-slate-500"}`}>{zone.is_active ? "چالاک" : "ناچالاک"}</span>
                  </div>
                  {zone.description && <p className="mt-1 text-sm text-slate-500">{zone.description}</p>}
                  {zone.zone_type === "circle" ? (
                    <p className="mt-2 text-xs font-bold text-emerald-700">
                      {(() => {
                        const previous = circleZones.filter((item) => (item.circle_ring_order || 0) < (zone.circle_ring_order || 0));
                        const inner = previous.reduce((max, item) => Math.max(max, item.circle_outer_radius_m || 0), 0);
                        return `بازنەی ${(inner / 1000).toFixed(2)} تا ${((zone.circle_outer_radius_m || 0) / 1000).toFixed(2)} کم · ناوەندی هاوبەش`;
                      })()}
                    </p>
                  ) : (
                    <p className={`mt-2 text-xs font-bold ${zone.boundary_geojson ? "text-emerald-700" : "text-amber-700"}`}>{zone.boundary_geojson ? "سنووری پۆلیگۆن تۆمار کراوە" : "سنووری نەخشە دیاری نەکراوە — ئۆردەر وەرناگیرێت"}</p>
                  )}
                </div>
                <div className="text-left">
                  <p className="text-xs text-slate-500">کرێی گەیاندن</p>
                  <b className="text-xl">{zone.delivery_fee_iqd.toLocaleString("en-US")} د.ع</b>
                </div>
              </div>
              <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                <b className="text-shakh-blue">کاپتنی تایبەت بە {merchantName || "دوکانەکەت"}</b>
                <p className="mt-1 text-xs leading-5">کاپتنی پەیوەست بە ئەم دوکانە دەتوانێت ئۆردەرەکانی ئەم زۆنە ببینێت و بیگەیەنێت.</p>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button disabled={saving} onClick={() => editZone(zone)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 disabled:opacity-50">دەستکاری</button>
                <button disabled={saving} onClick={() => void toggleZone(zone)} className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-bold disabled:opacity-50">{zone.is_active ? "ناچالاککردن" : "چالاککردن"}</button>
                <button
                  disabled={saving || (zone.zone_type === "circle" && zones.some((item) =>
                    item.zone_type === "circle" &&
                    item.circle_ring_order !== null &&
                    zone.circle_ring_order !== null &&
                    item.circle_ring_order > zone.circle_ring_order
                  ))}
                  title={zone.zone_type === "circle" && zones.some((item) =>
                    item.zone_type === "circle" &&
                    item.circle_ring_order !== null &&
                    zone.circle_ring_order !== null &&
                    item.circle_ring_order > zone.circle_ring_order
                  ) ? "تەنها دەرەوەترین هەڵقە دەتوانرێت بسڕدرێتەوە" : "سڕینەوەی زۆن"}
                  onClick={() => void deleteZone(zone)}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-4 py-2 text-sm font-bold text-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 size={15}/> سڕینەوە
                </button>
              </div>
              <p className="mt-2 text-[11px] leading-5 text-slate-400">ئەگەر زۆنێک لە ئۆردەری پێشوودا بەکارهاتووە، بۆ پاراستنی مێژووی ئۆردەر تەنها ناچالاکی بکە و مەیسڕەوە.</p>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
