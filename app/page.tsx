"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import {
  ArrowLeft, Beef, Carrot, ChevronLeft, Clock3, Gift, LayoutDashboard,
  PackageCheck, ShieldCheck, ShoppingBag, Store, Truck, Utensils,
  UserRound, WalletCards, Sparkles, ShoppingBasket, Search, MapPin,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import HeroAdvertisementBanner from "@/components/hero-advertisement";
import ShakhBrand from "@/components/shakh-brand";
import { NotificationsHeaderBell } from "@/components/notifications-center";
import { SupportContactSection } from "@/components/support-contact";

type ProfileSummary = {
  full_name: string;
  email: string | null;
  role: string | null;
};

type HomeMerchantCard = {
  id: string;
  business_name: string;
  merchant_type: string;
  address: string | null;
  productCount: number;
  coverPath: string | null;
};

function getUserName(user: User) {
  const metadata = user.user_metadata ?? {};
  const fullName = metadata.full_name;
  const name = metadata.name;
  if (typeof fullName === "string" && fullName.trim()) return fullName.trim();
  if (typeof name === "string" && name.trim()) return name.trim();
  return user.email?.split("@")[0] || "بەکارهێنەر";
}

const storeCategoryGroups = [
  { value: "supermarket", label: "سوپەرمارکێت", detail: "خواردەمەنی و پێداویستییەکانی ماڵ", icon: Store },
  { value: "restaurant", label: "چێشتخانە", detail: "خواردن، گریل، خواردنەوە و شیرینی", icon: Utensils },
  { value: "butcher_poultry", label: "گۆشت و سپیاتی", detail: "جۆرەکانی گۆشت، مریشک و بەهارات", icon: Beef },
  { value: "grocery", label: "بەقالی", detail: "سەوزەوات، میوە و پێداویستیی ڕۆژانە", icon: Carrot },
  { value: "shakh_store", label: "شاخ ستۆر", detail: "بەرهەم و پێداویستییە تایبەتەکانی شاخ ستۆر", icon: ShoppingBag },
];

const homeStoreGroups = [
  { value: "shakh_store", label: "شاخ ستۆر", detail: "دوکانی فەرمی و بەشەکانی شاخ ستۆر", icon: ShoppingBag },
  ...storeCategoryGroups.filter((group) => group.value !== "shakh_store"),
];

const benefits = [
  { icon: PackageCheck, title: "داواکاری لە یەک شوێن", description: "خواردن و پێداویستییەکانت لە چەندین دوکانەوە بە سەبەتەیەکی یەکگرتوو داوا بکە." },
  { icon: Truck, title: "گەیاندنی ڕێکخراو", description: "داواکارییەکەت لە قۆناغی ئامادەکردنەوە تا گەیاندن بەدواداچوونی بۆ بکە." },
  { icon: WalletCards, title: "مامەڵەی ڕوون", description: "باڵانس و مامەڵەکانی جزدانەکەت لە هەژماری خۆتدا ببینە." },
  { icon: ShieldCheck, title: "هەژماری پارێزراو", description: "ڕۆڵ و دەسەڵاتی هەر بەکارهێنەرێک لە سیستەمدا بە جیاوازی بەڕێوەدەبرێت." },
  { icon: Clock3, title: "شوێنکەوتنی داواکاری", description: "دۆخی داواکارییەکانت بە نوێکردنەوەی ڕاستەوخۆ چاودێری بکە." },
];

export default function HomePage() {
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [homeMerchants, setHomeMerchants] = useState<HomeMerchantCard[]>([]);
  const [homeStoresLoading, setHomeStoresLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let revision = 0;
    const supabase = createClient();
    const syncUser = (user: User | null) => {
      const currentRevision = ++revision;
      if (!user) {
        setProfile(null);
        setAuthLoading(false);
        return;
      }
      setAuthLoading(true);
      const fallback: ProfileSummary = { full_name: getUserName(user), email: user.email ?? null, role: null };
      void Promise.resolve(
        supabase.from("profiles").select("full_name,role").eq("id", user.id).maybeSingle()
      ).then(({ data }) => {
          if (!active || currentRevision !== revision) return;
          setProfile({ full_name: data?.full_name || fallback.full_name, email: user.email ?? null, role: data?.role ?? null });
          setAuthLoading(false);
        })
        .catch(() => {
          if (!active || currentRevision !== revision) return;
          setProfile(fallback);
          setAuthLoading(false);
        });
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => syncUser(session?.user ?? null));
    void supabase.auth.getUser().then(({ data }) => { if (active) syncUser(data.user); })
      .catch(() => { if (active) setAuthLoading(false); });
    return () => { active = false; revision += 1; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadPartnerStores() {
      const supabase = createClient();
      const [merchantResult, productResult] = await Promise.all([
        supabase.from("merchant_profiles")
          .select("id,business_name,merchant_type,address")
          .eq("approval_status", "approved")
          .order("business_name"),
        supabase.from("products")
          .select("id,merchant_id,image_path,created_at")
          .eq("is_available", true)
          .eq("approval_status", "approved")
          .eq("is_shakh_store", false)
          .not("merchant_id", "is", null)
          .order("created_at", { ascending: false })
          .range(0, 999),
      ]);

      if (!active) return;
      if (merchantResult.error) {
        setHomeStoresLoading(false);
        return;
      }

      const productSummary = new Map<string, { productCount: number; coverPath: string | null }>();
      for (const product of productResult.data || []) {
        if (!product.merchant_id) continue;
        const current = productSummary.get(product.merchant_id) || { productCount: 0, coverPath: null };
        current.productCount += 1;
        if (!current.coverPath && product.image_path) current.coverPath = product.image_path;
        productSummary.set(product.merchant_id, current);
      }

      setHomeMerchants((merchantResult.data || []).map((merchant) => {
        const summary = productSummary.get(merchant.id);
        return {
          id: merchant.id,
          business_name: merchant.business_name,
          merchant_type: merchant.merchant_type,
          address: merchant.address,
          productCount: summary?.productCount || 0,
          coverPath: summary?.coverPath || null,
        };
      }));
      setHomeStoresLoading(false);
    }

    void loadPartnerStores().catch(() => {
      if (active) setHomeStoresLoading(false);
    });
    return () => { active = false; };
  }, []);

  const accountHref = profile ? "/dashboard" : "/login";
  const accountLabel = authLoading ? "..." : profile ? profile.full_name : "چوونەژوورەوە";

  return (
    <main className="shakh-landing-v3 min-h-screen overflow-hidden bg-[#f5f8fc] text-[#102f49]">
      <div className="bg-[#f47721] px-4 py-2 text-center text-[11px] font-black text-white sm:text-xs">
        شاخ ستۆر · بازاڕی ئۆنلاین و خزمەتی گەیاندن لە یەک شوێن
      </div>

      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#082b58] text-white shadow-[0_12px_35px_rgba(4,29,61,.2)]">
        <div className="shakh-home-header-content mx-auto flex flex-wrap max-w-[1480px] items-center justify-between gap-3 px-3 py-2 sm:px-6 lg:px-8">
          <div className="rounded-b-2xl rounded-t-lg bg-gradient-to-br from-[#ff9b21] to-[#ed5b16] px-3 py-2 shadow-lg sm:px-4">
            <ShakhBrand size="md" onDark />
          </div>
          <nav aria-label="ناڤی سەرەکی" className="hidden items-center gap-1 xl:flex">
            <Link href="/" className="rounded-xl bg-white/10 px-4 py-2.5 text-sm font-black text-white">سەرەتا</Link>
            <Link href="/shop" className="rounded-xl px-4 py-2.5 text-sm font-bold text-blue-100 transition hover:bg-white/10 hover:text-white">بازاڕ</Link>
            <Link href="#partner-stores" className="rounded-xl px-4 py-2.5 text-sm font-bold text-blue-100 transition hover:bg-white/10 hover:text-white">دوکانەکان</Link>
            <Link href="#benefits" className="rounded-xl px-4 py-2.5 text-sm font-bold text-blue-100 transition hover:bg-white/10 hover:text-white">تایبەتمەندییەکان</Link>
            <Link href="/support" className="rounded-xl px-4 py-2.5 text-sm font-bold text-blue-100 transition hover:bg-white/10 hover:text-white">پشتگیری</Link>
          </nav>
          <form action="/shop" role="search" className="shakh-home-search">
            <Search size={18} className="shrink-0 text-[#7c8da0]"/>
            <input type="search" name="q" aria-label="گەڕان بە ناوی کاڵا یان دوکان" placeholder="گەڕان بە ناوی کاڵا یان دوکان..." />
            <button type="submit">گەڕان</button>
          </form>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Link href="/cart" aria-label="دیاریکردنی شوێنی گەیاندن" title="شوێنی گەیاندن لە کاتی داواکاری" className="shakh-home-location">
              <MapPin size={17}/><span>شوێنی گەیاندن</span>
            </Link>
            <NotificationsHeaderBell />

            <Link href="/cart" aria-label="سەبەتە" className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10 transition hover:bg-white/20"><ShoppingBasket size={19}/></Link>
            <Link
              href={accountHref}
              aria-label={profile ? "داشبۆرد" : accountLabel}
              title={profile ? "چوونە ناو داشبۆرد" : accountLabel}
              className="inline-flex h-10 min-h-10 items-center justify-center gap-2 rounded-xl border border-[#ffb37c]/50 bg-[#f47721] px-3 text-white shadow-md shadow-orange-950/10 transition hover:-translate-y-0.5 hover:bg-[#e96316]"
            >
              {profile ? <LayoutDashboard size={17}/> : <UserRound size={17}/>}
              <span className="whitespace-nowrap text-xs font-black">{profile ? "داشبۆرد" : "چوونەژوورەوە"}</span>
            </Link>
          </div>
        </div>
        <div className="h-[3px] bg-gradient-to-l from-[#ffb21d] via-[#f47721] to-[#155e63]"/>
      </header>

      <section id="partner-stores" className="shakh-store-section">
        <div className="mx-auto max-w-[1480px] px-4 py-8 sm:px-7 sm:py-11 lg:px-10">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div dir="rtl" className="text-right">
              <p className="text-xs font-black tracking-widest text-[#f47721] sm:text-sm">بازاڕی شاخ</p>
              <h2 className="mt-2 text-2xl font-black text-[#0a2d50] sm:text-3xl">دوکانەکانت هەڵبژێرە</h2>
              <p className="mt-2 text-sm leading-7 text-slate-500">سەرەتا دوکان هەڵبژێرە؛ پاشان تەنها بەش و کاتەگۆرییەکانی هەمان دوکان دەبینیت.</p>
            </div>
            <Link href="/shop" className="inline-flex items-center gap-2 rounded-xl bg-[#edf4fa] px-4 py-2.5 text-sm font-black text-[#1769aa] transition hover:bg-blue-100">
              بینینی بازاڕ <ArrowLeft size={15}/>
            </Link>
          </div>
          <div className="shakh-home-store-rail" dir="rtl" aria-label="دوکانە هاوبەشەکانی شاخ">
            <Link
              href="/shop?store=shakh_store"
              className="shakh-home-store-card group flex min-h-44 w-[168px] min-w-[168px] snap-start flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-4 text-center shadow-sm transition duration-300 hover:-translate-y-1 sm:min-h-48 sm:w-[190px] sm:min-w-[190px] sm:p-5"
              data-store-type="shakh_store"
            >
              <span className="shakh-home-store-icon grid h-[76px] w-[76px] place-items-center rounded-full">
                <img src="/shakh-app-icon.png" alt="" loading="eager" className="h-16 w-16 rounded-full object-cover"/>
              </span>
              <b className="mt-3 text-sm font-black sm:text-base">شاخ ستۆر</b>
              <small className="mt-1 line-clamp-2 text-[11px] leading-5">دوکانی فەرمی و تایبەت بە شاخ</small>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-black">کردنەوەی دوکان <ArrowLeft size={13}/></span>
            </Link>
            {homeMerchants.map((merchant) => {
              const group = storeCategoryGroups.find((item) => item.value === merchant.merchant_type);
              const Icon = group?.icon || Store;
              const imageUrl = merchant.coverPath
                ? createClient().storage.from("product-images").getPublicUrl(merchant.coverPath).data.publicUrl
                : null;
              return (
                <Link
                  key={merchant.id}
                  href={"/shop?store=" + encodeURIComponent(merchant.id)}
                  className="shakh-home-store-card group flex min-h-44 w-[168px] min-w-[168px] snap-start flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-4 text-center shadow-sm transition duration-300 hover:-translate-y-1 sm:min-h-48 sm:w-[190px] sm:min-w-[190px] sm:p-5"
                  data-store-type={merchant.merchant_type}
                >
                  <span className="shakh-home-store-icon grid h-[76px] w-[76px] place-items-center overflow-hidden rounded-full">
                    {imageUrl ? (
                      <img src={imageUrl} alt={merchant.business_name} loading="lazy" className="h-full w-full rounded-full object-cover"/>
                    ) : (
                      <Icon size={34} strokeWidth={1.8}/>
                    )}
                  </span>
                  <b className="mt-3 line-clamp-2 text-sm font-black sm:text-base">{merchant.business_name}</b>
                  <small className="mt-1 flex min-h-5 max-w-full items-center gap-1 text-[10px] leading-5">
                    <MapPin size={11} className="shrink-0"/>
                    <span className="line-clamp-1">{merchant.address || group?.label || "دوکانی هاوبەش"}</span>
                  </small>
                  <span className="mt-1 text-[10px] font-bold text-slate-500">{merchant.productCount.toLocaleString("en-US")} پۆستی چالاک</span>
                  <span className="mt-2 inline-flex items-center gap-1 text-xs font-black">بینینی دوکان <ArrowLeft size={13}/></span>
                </Link>
              );
            })}
            {!homeStoresLoading && homeMerchants.length === 0 && (
              <div className="flex min-h-44 min-w-[220px] items-center justify-center rounded-3xl border border-dashed border-orange-200 bg-orange-50/60 p-5 text-center text-xs font-bold leading-6 text-slate-500">
                هێشتا دوکانی هاوبەشی پەسەندکراو نییە.
              </div>
            )}
            {homeStoresLoading && (
              <div className="flex min-h-44 min-w-[180px] items-center justify-center rounded-3xl border border-dashed border-orange-100 bg-orange-50/40 p-5 text-center text-xs font-bold text-slate-400">
                دوکانەکان بار دەکرێن...
              </div>
            )}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-2" dir="rtl" aria-label="گەڕان بە جۆری دوکان">
            <span className="text-xs font-black text-slate-500">گەڕان بە جۆری دوکان:</span>
            {storeCategoryGroups.filter((group) => group.value !== "shakh_store").map((group) => (
              <Link key={group.value} href={"/shop?type=" + encodeURIComponent(group.value)} className="rounded-full border border-orange-100 bg-orange-50/70 px-3 py-2 text-[11px] font-black text-orange-800 transition hover:border-orange-300 hover:bg-orange-100">
                {group.label}
              </Link>
            ))}
          </div>
        <div className="relative mx-auto flex min-h-[460px] max-w-[1480px] items-center px-4 py-10 sm:px-7 md:min-h-[480px] lg:min-h-[560px] lg:px-10 lg:py-14">
          <div dir="rtl" className="w-full max-w-5xl text-right">
            <div className="inline-flex items-center gap-2 rounded-full border border-orange-300/30 bg-[#f47721]/15 px-4 py-2 text-xs font-black text-[#ffbc7e] sm:text-sm">
              <Sparkles size={15}/> شاخ ستۆر · هەموو پێویستییەکانت
            </div>
            <h1 id="home-hero-title" className="mt-5 text-4xl font-black leading-[1.35] tracking-tight text-white sm:text-5xl md:text-[2.65rem] md:leading-[1.25] lg:text-[3.65rem] lg:leading-[1.35]">
              بازاڕەکەت
              <span className="block text-[#ff9a38]">لە یەک شوێن</span>
              <span className="block">بە گەیاندنی خێرا</span>
            </h1>
            <p className="mt-5 max-w-xl text-sm font-medium leading-8 text-blue-100 sm:text-base sm:leading-9">
              لە چێشتخانە و سوپەرمارکێت تا گۆشت و بەقالی، کاڵای دڵخوازت هەڵبژێرە و بە ئاسانی داواکارییەکەت بگەیەنە ماڵەوە.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href="/shop" className="inline-flex items-center gap-2 rounded-xl bg-[#f47721] px-6 py-3.5 text-sm font-black text-white shadow-[0_12px_30px_rgba(244,119,33,.28)] transition hover:-translate-y-1 hover:bg-[#e76416] sm:text-base">
                دەستپێکردنی بازاڕ <ArrowLeft size={18}/>
              </Link>
              <Link href={accountHref} className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3.5 text-sm font-black text-white transition hover:bg-white/20 sm:text-base">
                {profile ? "چوونە داشبۆرد" : "دروستکردنی هەژمار"} <ChevronLeft size={17}/>
              </Link>
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3 text-xs font-bold text-blue-100 sm:text-sm">
              <span className="inline-flex items-center gap-2"><ShieldCheck size={16} className="text-[#ff9a38]"/> پارێزراو</span>
              <span className="inline-flex items-center gap-2"><Truck size={16} className="text-[#ff9a38]"/> گەیاندن</span>
              <span className="inline-flex items-center gap-2"><Clock3 size={16} className="text-[#ff9a38]"/> بەدواداچوون</span>
            </div>
          </div>
        </div>
      </HeroAdvertisementBanner>

      <section className="shakh-share-reward-section px-4 py-8 sm:px-7 lg:px-10">
        <div className="mx-auto flex max-w-[1480px] flex-col items-start justify-between gap-5 rounded-[1.7rem] p-6 sm:flex-row sm:items-center sm:p-8" dir="rtl">
          <div className="flex items-start gap-4">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/15 text-white"><Gift size={27}/></span>
            <div className="text-right">
              <p className="text-xs font-black tracking-widest text-orange-100">SHARE & REWARD</p>
              <h2 className="mt-1 text-xl font-black text-white sm:text-2xl">شێر بکە و خەڵات وەربگرە</h2>
              <p className="mt-2 max-w-2xl text-sm font-medium leading-7 text-blue-100">لینکی ئەو کاڵایانە شێر بکە کە خەڵاتی شێرکردنیان هەیە؛ دۆخی خەڵات و مامەڵەکانت لە هەژماری خۆتدا ببینە.</p>
            </div>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <Link href="/shop" className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#f47721] px-5 py-3 text-sm font-black text-white transition hover:bg-[#e96316] sm:flex-none">بینینی کاڵاکان <ArrowLeft size={15}/></Link>
            <Link href="/dashboard/rewards" className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-black text-white transition hover:bg-white/20 sm:flex-none">هەژماری خەڵات <Gift size={15}/></Link>
          </div>
        </div>
      </section>

      <section id="benefits" className="mx-auto max-w-[1480px] px-4 py-12 sm:px-7 sm:py-16 lg:px-10">
        <div className="mb-7 text-center">
          <p className="text-xs font-black tracking-widest text-[#f47721] sm:text-sm">بۆ هەمووان</p>
          <h2 className="mt-2 text-2xl font-black text-[#0a2d50] sm:text-3xl">خزمەتگوزارییەکی تەواو و ڕێکخراو</h2>
          <p className="mt-2 text-sm text-slate-500">هەموو قۆناغەکانی داواکاری لە یەک پلاتفۆرمدا.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {benefits.map(({ icon: Icon, title, description }, index) => (
            <article key={title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-lg sm:rounded-3xl">
              <div className="flex items-center justify-between">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#fff0e2] text-[#f47721]"><Icon size={23}/></span>
                <b className="text-xs font-black text-slate-300">0{index+1}</b>
              </div>
              <h3 className="mt-4 text-base font-black text-[#0a2d50]">{title}</h3>
              <p className="mt-2 text-xs leading-7 text-slate-600">{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="dashboard-preview" className="overflow-hidden bg-[#082b58] py-14 text-white sm:py-20">
        <div className="mx-auto grid max-w-[1480px] items-center gap-10 px-4 sm:px-7 lg:grid-cols-[.9fr_1.1fr] lg:px-10">
          <div dir="rtl" className="text-right">
            <p className="inline-flex items-center gap-2 rounded-full bg-[#f47721]/15 px-4 py-2 text-xs font-black text-[#ffb276]"><LayoutDashboard size={15}/> داشبۆردی تایبەتی شاخ</p>
            <h2 className="mt-5 text-3xl font-black leading-[1.5] sm:text-4xl">هەموو کارەکانت<br/><span className="text-[#ff9a38]">لە ژێر چاودێریی تۆدا</span></h2>
            <p className="mt-4 max-w-lg text-sm leading-8 text-blue-100">داشبۆردی شاخ هەموو بەشە گرنگەکان لە یەک شوێن ڕێکدەخات؛ داواکاری، پۆست، جزدان و گەیاندن بە شێوەیەکی ئاسان ببینە و بەڕێوەببە.</p>
            <Link href={accountHref} className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#f47721] px-6 py-3.5 text-sm font-black text-white shadow-lg shadow-orange-950/20 transition hover:-translate-y-1 hover:bg-[#e76517]">
              چوونە ناو داشبۆرد <ArrowLeft size={17}/>
            </Link>
          </div>
          <div className="relative min-h-[410px] sm:min-h-[470px]">
            <div className="shakh-preview-laptop absolute left-0 right-10 top-4 overflow-hidden rounded-[1.5rem] border-[7px] border-[#cad6e3] bg-white p-2 text-[#0a2d50] shadow-[0_30px_60px_rgba(0,0,0,.32)] sm:right-6 sm:top-0">
              <div className="rounded-xl border border-slate-100 bg-[#f5f8fc] p-3 sm:p-4">
                <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
                  <div dir="rtl" className="flex items-center gap-2 text-xs font-black"><span className="grid h-8 w-8 place-items-center rounded-xl bg-[#f47721] text-white">ش</span> شاخ ستۆر</div>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-[10px] font-black text-[#1769aa]">پێشبینینی داشبۆرد</span>
                </div>
                <div className="mt-3 grid grid-cols-4 gap-2">
                  {["داواکاری","بەرهەم","جزدان","گەیاندن"].map((label) => <div key={label} className="rounded-xl border border-slate-100 bg-white p-2 text-right"><span className="block text-[9px] font-bold text-slate-400">{label}</span><b className="mt-1 block text-sm font-black">—</b></div>)}
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-[1.35fr_.65fr]">
                  <div className="rounded-xl border border-slate-100 bg-white p-3">
                    <b className="text-[10px] font-black">چاودێریی کارکردن</b>
                    <div className="mt-3 flex h-28 items-end gap-2 border-b border-slate-100 px-1">
                      {[38,62,48,76,57,91,70,82,56].map((height,index)=><span key={index} className="flex-1 rounded-t-md bg-gradient-to-t from-[#1769aa] to-[#69b7e7]" style={{height:height+"%"}}/>)}
                    </div>
                    <div className="mt-2 flex justify-between text-[8px] font-bold text-slate-400"><span>هەفتەی یەکەم</span><span>هەفتەی دووەم</span></div>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-white p-3 text-right">
                    <b className="text-[10px] font-black">دۆخی داواکاری</b>
                    {["نوێ","ئامادەکردن","لە ڕێگادا"].map((v,i)=><div key={v} className="mt-3 flex items-center gap-2 text-[9px] font-bold text-slate-500"><span className={["bg-orange-400","bg-blue-500","bg-green-500"][i]+" h-2 w-2 rounded-full"}/>{v}</div>)}
                  </div>
                </div>
              </div>
            </div>
            <div className="shakh-preview-phone absolute bottom-0 left-0 z-10 w-[126px] rounded-[1.8rem] border-[5px] border-[#d7e1ea] bg-[#0a2d50] p-1.5 shadow-2xl sm:left-2 sm:w-[150px]">
              <div className="overflow-hidden rounded-[1.35rem] bg-[#f6f8fc] p-2 text-[#0a2d50]">
                <div className="mx-auto mb-2 h-1 w-8 rounded-full bg-slate-300"/>
                <div className="rounded-xl bg-[#f47721] p-2 text-right text-white"><b className="text-[10px]">شاخ ستۆر</b><p className="mt-1 text-[8px]">بازاڕ لە مۆبایلەکەت</p></div>
                <div className="mt-2 grid grid-cols-2 gap-1">
                  {["شاخ ستۆر","سوپەرمارکێت","چێشتخانە","گۆشت و سپیاتی","بەقالی"].map((v,i)=><div key={v} className="rounded-lg bg-white p-2 text-center text-[8px] font-black shadow-sm"><span className="block text-base">{["🛍️","🛒","🍽️","🥩","🥬"][i]}</span>{v}</div>)}
                </div>
                <div className="mt-2 rounded-lg bg-white p-2 text-right"><b className="text-[8px]">داواکارییەکەت</b><span className="mt-1 block text-[7px] text-green-700">لە ڕێگای گەیاندندایە</span></div>
              </div>
            </div>
            <div className="absolute bottom-2 left-1/2 right-10 h-3 rounded-full bg-[#9baabd] shadow-xl"/>
          </div>
        </div>
      </section>

      <SupportContactSection />

      <footer className="border-t border-slate-200 bg-white px-4 py-8 text-center sm:px-6">
        <ShakhBrand size="md" className="mx-auto justify-center"/>
        <p className="mt-2 text-xs font-bold text-slate-500">بازاڕی ئۆنلاین و گەیاندن · شاخ ستۆر</p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-5 text-xs font-bold text-slate-500">
          <Link href="/shop" className="hover:text-[#f47721]">بازاڕ</Link>
          <Link href="/cart" className="hover:text-[#f47721]">سەبەتە</Link>
          <Link href="/support" className="hover:text-[#f47721]">پشتگیری</Link>
          <Link href="/privacy" className="hover:text-[#f47721]">پاراستنی تایبەتمەندی</Link>
          <Link href="/delete-account" className="hover:text-[#f47721]">سڕینەوەی هەژمار</Link>
          <Link href={accountHref} className="hover:text-[#f47721]">هەژمار</Link>
        </div>
        <p className="mt-3 text-[10px] text-slate-400">وێنەی گەیاندن: Adhitya Sibikumar / Unsplash</p>
      </footer>
    </main>
  );
}
