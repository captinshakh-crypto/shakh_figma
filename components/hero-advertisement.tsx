"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Megaphone, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Tables } from "@/lib/supabase/database.types";

type HeroAdvertisement = Tables<"hero_advertisements">;

const AD_DURATION_MS = 7000;

function isWithinSchedule(ad: HeroAdvertisement, now: number) {
  const starts = ad.starts_at ? new Date(ad.starts_at).getTime() : null;
  const ends = ad.ends_at ? new Date(ad.ends_at).getTime() : null;
  return (starts === null || starts <= now) && (ends === null || ends > now);
}

function getSafeCta(ad: HeroAdvertisement) {
  let target = ad.cta_url?.trim().replace(/^<|>$/g, "").replace(/[),.;]+$/g, "") || "";
  if (/^(www\\.)?[a-z0-9-]+(\\.[a-z0-9-]+)+(?:[/:?#]|$)/i.test(target)) target = "https://" + target;
  if (/^https?:\\/\\//i.test(target)) {
    try {
      const parsed = new URL(target);
      if (["https:", "http:"].includes(parsed.protocol) && parsed.hostname && !parsed.username && !parsed.password) return { href: parsed.toString(), external: true };
    } catch { return null; }
  }
  if (target.startsWith("/") && !target.startsWith("//") && !target.includes("://")) {
    try {
      const parsed = new URL(target, "https://shakh.invalid");
      const route = parsed.pathname.toLowerCase().replace(/\\/+$/, "") || "/";
      const allowedRoutes = new Set(["/", "/shop", "/cart", "/support", "/login", "/dashboard/profile", "/dashboard/store"]);
      if (allowedRoutes.has(route)) return { href: route + parsed.search + parsed.hash, external: false };
    } catch { return null; }
  }
  return null;
}

export default function HeroAdvertisementBanner({ children }: { children: ReactNode }) {
  const [ads, setAds] = useState<HeroAdvertisement[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [heroEnabled, setHeroEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function loadHero() {
      const client = createClient();
      const [{ data: settings }, { data: advertisements }] = await Promise.all([
        (client as any).from("site_display_settings").select("hero_enabled").eq("id", "global").maybeSingle(),
        client.from("hero_advertisements").select("*").eq("is_active", true)
          .order("sort_order", { ascending: true }).order("created_at", { ascending: false }).limit(20),
      ]);
      if (!mounted) return;
      if (settings) setHeroEnabled(settings.hero_enabled !== false);
      const now = Date.now();
      setAds(((advertisements || []) as HeroAdvertisement[]).filter((ad) => isWithinSchedule(ad, now)));
      setLoading(false);
    }
    void loadHero().catch(() => {
      if (mounted) {
        setAds([]);
        setLoading(false);
      }
    });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (loading || finished || ads.length === 0) return;
    const timer = window.setTimeout(() => {
      if (activeIndex + 1 < ads.length) setActiveIndex((index) => index + 1);
      else setFinished(true);
    }, AD_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [activeIndex, ads.length, finished, loading]);

  if (!heroEnabled) return null;

  const showAdvertisement = !loading && !finished && ads.length > 0;
  const ad = showAdvertisement ? ads[activeIndex] : null;
  const imageUrl = ad
    ? createClient().storage.from("hero-ad-images").getPublicUrl(ad.image_path).data.publicUrl
    : "";
  const cta = ad ? getSafeCta(ad) : null;

  return (
    <section aria-label={showAdvertisement ? "ڕیکلامی شاخ" : "هیرۆی شاخ"} className="shakh-v3-hero relative isolate overflow-hidden bg-[#062b59]">
      {loading ? (
        <div className="mx-auto max-w-[1480px] px-4 py-8 sm:px-7 lg:px-10 lg:py-12">
          <div className="grid min-h-[360px] animate-pulse overflow-hidden rounded-[2rem] bg-white/10 md:grid-cols-2">
            <div className="min-h-[220px] bg-white/10 md:min-h-[360px]" />
            <div className="flex flex-col justify-center gap-5 p-7 sm:p-10"><div className="h-5 w-32 rounded-full bg-white/15"/><div className="h-10 w-3/4 rounded-xl bg-white/15"/><div className="h-4 w-full rounded bg-white/10"/><div className="h-4 w-2/3 rounded bg-white/10"/></div>
          </div>
        </div>
      ) : ad ? (
        <div className="mx-auto max-w-[1480px] px-4 py-7 sm:px-7 sm:py-9 lg:px-10 lg:py-12">
          <article key={ad.id} dir="rtl" className="shakh-ad-slide relative isolate grid overflow-hidden rounded-[1.65rem] border border-white/15 bg-[#082b58] shadow-[0_28px_80px_rgba(0,0,0,.28)] md:min-h-[360px] md:grid-cols-[1.08fr_.92fr] lg:min-h-[410px] lg:rounded-[2rem]">
            <div className="shakh-ad-slide-image relative min-h-[230px] overflow-hidden bg-[#123e69] sm:min-h-[290px] md:min-h-[360px] lg:min-h-[410px]">
              <img src={imageUrl} alt={ad.image_alt || ad.title} className="absolute inset-0 h-full w-full object-cover" fetchPriority="high" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#061c37]/55 via-transparent to-[#061c37]/10 md:bg-gradient-to-l md:from-transparent md:to-[#061c37]/15" />
              <div className="absolute right-4 top-4 inline-flex items-center gap-2 rounded-full border border-white/25 bg-[#071f3e]/65 px-3.5 py-2 text-xs font-black text-white shadow-lg backdrop-blur-md sm:right-6 sm:top-6">
                <Megaphone size={15} className="text-[#ffad62}" /> پێشکەشی تایبەتی شاخ
              </div>
              <div className="absolute bottom-4 right-4 rounded-full border border-white/20 bg-black/25 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur-md sm:bottom-6 sm:right-6">
                ڕیکلامی {String(activeIndex + 1).padStart(2, "0")} / {String(ads.length).padStart(2, "0")}
              </div>
            </div>

            <div className="relative flex min-w-0 flex-col justify-center overflow-hidden bg-[radial-gradient(circle_at_100%_0%,rgba(244,119,33,.22),transparent_42%),linear-gradient(145deg,#0b3768_0%,#06264c_100%)] px-5 py-7 text-right sm:px-8 sm:py-9 lg:px-11 lg:py-12">
              <div className="pointer-events-none absolute -left-16 -top-16 h-52 w-52 rounded-full border border-white/5" />
              <div className="pointer-events-none absolute -left-7 -top-7 h-36 w-36 rounded-full border border-white/5" />
              <span className="relative inline-flex w-fit items-center gap-2 rounded-full border border-[#ffb36f]/30 bg-[#f47721]/15 px-3.5 py-2 text-[11px] font-black text-[#ffd2ad]">
                <Sparkles size={14} /> ڕیکلام و ئۆفەری تایبەت
              </span>
              <h2 className="relative mt-5 break-words text-2xl font-black leading-[1.45] text-white sm:text-3xl lg:text-[2.55rem] lg:leading-[1.4]">{ad.title}</h2>
              {ad.subtitle && <p className="relative mt-4 max-w-xl text-sm font-medium leading-8 text-blue-100 sm:text-base sm:leading-9">{ad.subtitle}</p>}
              {cta && (
                cta.external ? (
                  <a href={cta.href} target="_blank" rel="noopener noreferrer" className="relative mt-6 inline-flex min-h-12 w-fit items-center justify-center gap-3 rounded-xl bg-gradient-to-l from-[#ff9a38] to-[#f47721] px-6 py-3 text-sm font-black text-white shadow-[0_12px_28px_rgba(244,119,33,.28)] transition hover:-translate-y-0.5 hover:brightness-105">
                    {ad.cta_label || "بینینی زیاتر"} <ArrowLeft size={17} />
                  </a>
                ) : (
                  <Link href={cta.href} className="relative mt-6 inline-flex min-h-12 w-fit items-center justify-center gap-3 rounded-xl bg-gradient-to-l from-[#ff9a38] to-[#f47721] px-6 py-3 text-sm font-black text-white shadow-[0_12px_28px_rgba(244,119,33,.28)] transition hover:-translate-y-0.5 hover:brightness-105">
                    {ad.cta_label || "بینینی زیاتر"} <ArrowLeft size={17} />
                  </Link>
                )
              )}
              <div className="relative mt-7 flex items-center gap-2 text-[11px] font-bold text-blue-100/65">
                <span className="h-1.5 w-1.5 rounded-full bg-[#ff9a38] shadow-[0_0_12px_#ff9a38]" />
                شاخ ستۆر · هەموو پێویستییەکانت لە یەک شوێن
              </div>
            </div>

            <div className="shakh-ad-progress-track absolute bottom-0 left-0 right-0 z-10 h-1.5 bg-white/15" aria-hidden="true">
              <div key={ad.id} className="shakh-ad-progress-fill h-full rounded-full bg-gradient-to-l from-[#ffb45e] to-[#f47721]" style={{ animationDuration: AD_DURATION_MS + "ms" }} />
            </div>
          </article>
        </div>
      ) : (
        children
      )}
      <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-7 bg-[#f5f8fc]" style={{ clipPath: "ellipse(58% 90% at 50% 100%)" }} />
    </section>
  );
}
