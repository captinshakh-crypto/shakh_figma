"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight, Megaphone } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Tables } from "@/lib/supabase/database.types";

type HeroAdvertisement = Tables<"hero_advertisements">;

function isWithinSchedule(ad: HeroAdvertisement, now: number) {
  const starts = ad.starts_at ? new Date(ad.starts_at).getTime() : null;
  const ends = ad.ends_at ? new Date(ad.ends_at).getTime() : null;
  return (starts === null || starts <= now) && (ends === null || ends > now);
}

export default function HeroAdvertisementBanner() {
  const [ads, setAds] = useState<HeroAdvertisement[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [heroEnabled, setHeroEnabled] = useState(true);

  useEffect(() => {
    let mounted = true;
    async function loadDisplaySettings() {
      const { data, error } = await (createClient() as any)
        .from("site_display_settings")
        .select("hero_enabled")
        .eq("id", "global")
        .maybeSingle();
      if (mounted && !error && data) setHeroEnabled(data.hero_enabled !== false);
    }
    void loadDisplaySettings();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    let mounted = true;

    async function loadAdvertisements() {
      const { data, error } = await createClient()
        .from("hero_advertisements")
        .select("*")
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false })
        .limit(10);

      if (!mounted || error || !data) return;
      const now = Date.now();
      const visible = data.filter((ad) => isWithinSchedule(ad, now));
      setAds(visible);
      setActiveIndex(0);
    }

    void loadAdvertisements();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (ads.length < 2) return;
    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % ads.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [ads.length]);

  if (!heroEnabled) return <style>{".shakh-landing-v3 .shakh-v3-hero{display:none!important}"}</style>;
  if (!ads.length) return null;

  const ad = ads[activeIndex];
  if (!ad) return null;
  const imageUrl = createClient().storage.from("hero-ad-images").getPublicUrl(ad.image_path).data.publicUrl;
  const external = /^https?:\/\//i.test(ad.cta_url);
  let ctaHref: string | null = null;
  if (external) {
    try {
      const parsed = new URL(ad.cta_url);
      if (["https:", "http:"].includes(parsed.protocol) && parsed.hostname) ctaHref = parsed.toString();
    } catch {
      ctaHref = null;
    }
  } else if (ad.cta_url.startsWith("/") && !ad.cta_url.startsWith("//") && !ad.cta_url.includes("://")) {
    try {
      const parsed = new URL(ad.cta_url, "https://shakh.invalid");
      const allowedRoutes = new Set(["/", "/shop", "/cart", "/support", "/login"]);
      const route = parsed.pathname.toLowerCase().replace(/\/+$/, "") || "/";
      if (allowedRoutes.has(route)) ctaHref = route + parsed.search + parsed.hash;
    } catch {
      ctaHref = null;
    }
  }

  const move = (direction: -1 | 1) => {
    setActiveIndex((current) => (current + direction + ads.length) % ads.length);
  };

  return (
    <section className="shakh-home-ad-wrap" aria-label="ڕیکلامەکانی شاخ ستۆر">
      <div className="shakh-home-ad-banner" dir="rtl">
        <img className="shakh-home-ad-image" src={imageUrl} alt={ad.image_alt || ad.title} />
        <div className="shakh-home-ad-overlay" />
        <div className="shakh-home-ad-content">
          <div className="shakh-home-ad-copy">
            <span className="shakh-home-ad-label"><Megaphone size={13} /> ڕیکلام</span>
            <h2>{ad.title}</h2>
            {ad.subtitle && <p>{ad.subtitle}</p>}
            {ctaHref && (external ? (
              <a
                href={ctaHref}
                target="_blank"
                rel="noopener noreferrer"
                className="shakh-home-ad-cta"
              >
                {ad.cta_label || "بینینی زیاتر"} <ArrowLeft size={16} />
              </a>
            ) : (
              <Link href={ctaHref} className="shakh-home-ad-cta">
                {ad.cta_label || "بینینی زیاتر"} <ArrowLeft size={16} />
              </Link>
            ))}
          </div>
        </div>
        {ads.length > 1 && (
          <div className="shakh-home-ad-controls" dir="ltr">
            <button type="button" aria-label="ڕیکلامی پێشوو" onClick={() => move(-1)}><ChevronLeft size={18} /></button>
            <span>{activeIndex + 1} / {ads.length}</span>
            <button type="button" aria-label="ڕیکلامی دواتر" onClick={() => move(1)}><ChevronRight size={18} /></button>
          </div>
        )}
      </div>
    </section>
  );
}
