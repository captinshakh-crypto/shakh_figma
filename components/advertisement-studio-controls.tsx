"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, Megaphone, Monitor, Smartphone, Tablet } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Tables } from "@/lib/supabase/database.types";

type HeroAd = Tables<"hero_advertisements">;
type Device = "desktop" | "tablet" | "mobile";

function isScheduled(ad: HeroAd) {
  const now = Date.now();
  return (!ad.starts_at || new Date(ad.starts_at).getTime() <= now)
    && (!ad.ends_at || new Date(ad.ends_at).getTime() > now);
}

export default function AdvertisementStudioControls() {
  const [heroEnabled, setHeroEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [device, setDevice] = useState<Device>("desktop");
  const [ad, setAd] = useState<HeroAd | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const client = createClient();
    async function load() {
      try {
        const [{ data: settings }, { data: ads }] = await Promise.all([
          (client as any).from("site_display_settings").select("hero_enabled").eq("id", "global").maybeSingle(),
          client.from("hero_advertisements").select("*").eq("is_active", true).order("sort_order", { ascending: true }).order("created_at", { ascending: false }).limit(10),
        ]);
        if (!active) return;
        if (settings) setHeroEnabled(settings.hero_enabled !== false);
        setAd(((ads || []) as HeroAd[]).find(isScheduled) || null);
      } catch {
        if (active) setError("نەتوانرا پێشبینینی ڕیکلام باربکرێت؛ دەتوانیت هێشتا ڕیکلامەکان بەڕێوەببەیت.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  async function toggleHero() {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const client = createClient();
      const { data: { user } } = await client.auth.getUser();
      if (!user) throw new Error("تکایە دووبارە بچۆ ژوورەوە.");
      const next = !heroEnabled;
      const { error: updateError } = await (client as any).from("site_display_settings").upsert({
        id: "global",
        hero_enabled: next,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      });
      if (updateError) throw updateError;
      setHeroEnabled(next);
      setMessage(next ? "بەشی Hero چالاک کرا و لە پەڕەی سەرەکی دەردەکەوێت." : "بەشی Hero شاردراوەتەوە؛ هیچ ڕیکلام یان وێنەیەک نەسڕایەوە.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "پاشەکەوتکردنی ڕێکخستنی Hero سەرکەوتوو نەبوو.");
    } finally {
      setSaving(false);
    }
  }

  const imageUrl = ad ? createClient().storage.from("hero-ad-images").getPublicUrl(ad.image_path).data.publicUrl : "";
  const preview = (
    <div
      dir="rtl"
      className={
        "relative mx-auto grid w-full overflow-hidden rounded-[24px] border border-white/15 bg-[#082b58] shadow-[0_20px_55px_rgba(8,43,88,.22)] " +
        (device === "mobile"
          ? "max-w-[330px] grid-cols-1"
          : device === "tablet"
            ? "max-w-[620px] grid-cols-[1fr_1fr] aspect-[4/3]"
            : "grid-cols-[1.05fr_.95fr] aspect-[16/7] min-h-[250px]")
      }
    >
      <div className={"relative overflow-hidden bg-[#123e69] " + (device === "mobile" ? "aspect-[16/9]" : "min-h-[190px]")}>
        {imageUrl ? (
          <img src={imageUrl} alt={ad?.image_alt || ad?.title || ""} className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_35%,#ff9a38_0%,transparent_34%),linear-gradient(120deg,#082b58,#0d4b80_65%,#f47721)]" />
        )}
        <div className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-[#061d38]/65 px-3 py-1.5 text-[10px] font-black text-white backdrop-blur-md">
          <Megaphone size={12} /> پێشکەشی تایبەتی شاخ
        </div>
      </div>
      <div className={"relative flex min-w-0 flex-col justify-center overflow-hidden bg-[radial-gradient(circle_at_100%_0%,rgba(244,119,33,.22),transparent_42%),linear-gradient(145deg,#0b3768_0%,#06264c_100%)] text-right " + (device === "mobile" ? "p-4" : device === "tablet" ? "p-4" : "p-5 lg:p-7")}>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[#ffb36f]/30 bg-[#f47721]/15 px-2.5 py-1.5 text-[9px] font-black text-[#ffd2ad]">
          <Megaphone size={11}/> ڕیکلامی شاخ
        </span>
        <h3 className={"mt-2 break-words font-black leading-[1.4] text-white " + (device === "mobile" ? "text-lg" : device === "tablet" ? "text-lg" : "text-xl lg:text-2xl")}>{ad?.title || "پێشبینینی ڕیکلامی شاخ"}</h3>
        <p className={"mt-2 break-words leading-6 text-blue-100/90 " + (device === "mobile" ? "text-[11px]" : "text-xs")}>{ad?.subtitle || "ڕیکلامی چالاک لە پەڕەی سەرەکی لێرە پیشان دەدرێت."}</p>
        {ad && <span className="mt-3 inline-flex w-fit items-center gap-2 rounded-xl bg-gradient-to-l from-[#ff9a38] to-[#f47721] px-3.5 py-2 text-[10px] font-black text-white">{ad.cta_label || "بینینی زیاتر"}</span>}
      </div>
      {!heroEnabled && <div className="absolute inset-0 z-20 grid place-items-center bg-slate-950/65 p-5 text-center text-white"><div><EyeOff size={28} className="mx-auto mb-2"/><strong className="block text-lg">Hero شاردراوەتەوە</strong><span className="mt-1 block text-xs text-white/80">ئەم بەشە بۆ کڕیاران پیشان نادرێت</span></div></div>}
    </div>
  );

  return (
    <section dir="rtl" className="mt-6 overflow-hidden rounded-[28px] border border-blue-100 bg-white shadow-[0_18px_48px_rgba(10,45,80,.08)]">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 bg-gradient-to-l from-[#fff7ef] via-white to-[#f1f7ff] px-5 py-5 sm:px-7">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#f47721] text-white shadow-lg shadow-orange-200"><Megaphone size={23}/></span>
          <div><p className="text-xs font-black text-[#f47721]">SHAKH AD STUDIO</p><h2 className="mt-1 text-lg font-black text-[#082b58] sm:text-xl">ستۆدیۆی ڕیکلام و پێشبینین</h2><p className="mt-1 text-xs text-slate-500">پێشبینینی ڕاستەوخۆ و کۆنترۆڵی پیشاندانی Hero</p></div>
        </div>
        <button type="button" onClick={() => void toggleHero()} disabled={saving || loading} className={"inline-flex min-w-[190px] items-center justify-center gap-3 rounded-2xl px-5 py-3 text-sm font-black text-white shadow-md transition disabled:opacity-60 " + (heroEnabled ? "bg-emerald-600 hover:bg-emerald-700" : "bg-slate-700 hover:bg-slate-800")}>
          {heroEnabled ? <Eye size={18}/> : <EyeOff size={18}/>}
          {saving ? "پاشەکەوتکردن..." : heroEnabled ? "Hero چالاکە · شاردنەوە" : "Hero شاراوەتەوە · چالاککردن"}
        </button>
      </div>
      <div className="grid gap-5 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div><h3 className="font-black text-[#082b58]">پێشبینینی بانەر</h3><p className="mt-1 text-xs text-slate-500">وێنەی ڕیکلام و دەقەکان لە شێوەی پیشاندانی کڕیار ببینە.</p></div>
            <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1">
              <button type="button" onClick={() => setDevice("desktop")} className={"inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-black " + (device === "desktop" ? "bg-white text-[#f47721] shadow-sm" : "text-slate-500")}><Monitor size={14}/> لاپتۆپ</button>
              <button type="button" onClick={() => setDevice("tablet")} className={"inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-black " + (device === "tablet" ? "bg-white text-[#f47721] shadow-sm" : "text-slate-500")}><Tablet size={14}/> تابلێت</button>
              <button type="button" onClick={() => setDevice("mobile")} className={"inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-black " + (device === "mobile" ? "bg-white text-[#f47721] shadow-sm" : "text-slate-500")}><Smartphone size={14}/> مۆبایل</button>
            </div>
          </div>
          {preview}
          {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-xs font-bold text-red-700">{error}</p>}
          {message && <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-3 text-xs font-bold text-emerald-700">{message}</p>}
        </div>
        <aside className="flex flex-col gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-4">
          <div className="text-sm font-black text-[#082b58]">دۆخی پەڕەی سەرەکی</div>
          <div className={"rounded-xl px-3 py-3 text-sm font-black " + (heroEnabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-200 text-slate-700")}>{heroEnabled ? "Hero بۆ کڕیاران پیشان دەدرێت" : "Hero لە پەڕەی سەرەکی شاراوەتەوە"}</div>
          <div className="rounded-xl bg-white p-3 text-xs leading-6 text-slate-600"><strong className="block text-[#082b58]">پاراستنی ڕیکلامەکان</strong>شاردنەوەی Hero هیچ کەمپەینێک ناسڕێتەوە. هەموو وێنە و ڕیکلامەکان دەمێننەوە و دەتوانیت دواتر دووبارە پیشانیان بدەیت.</div>
          <div className="mt-auto text-[11px] leading-5 text-slate-400">دۆخی ئێستا: {loading ? "بارکردن..." : ad ? "ڕیکلامی چالاک هەیە" : "هیچ ڕیکلامێکی چالاکی ئێستا نییە"}</div>
        </aside>
      </div>
    </section>
  );
}
