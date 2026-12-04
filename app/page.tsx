"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import {
  ArrowLeft, ArrowUpLeft, Beef, Carrot, ChevronLeft, Clock3, LayoutDashboard,
  PackageCheck, Search, ShieldCheck, ShoppingBag, Store, Truck, Utensils,
  UserRound, WalletCards, Sparkles, CircleCheck, ShoppingBasket, Headset, MapPin,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import PwaInstallCta from "@/components/pwa-install-cta";
import HeroAdvertisementBanner from "@/components/hero-advertisement";
import ShakhBrand from "@/components/shakh-brand";
import { NotificationsHeaderBell } from "@/components/notifications-center";
import { ShakhDeliveryArt } from "@/components/shakh-delivery-art";
import { SupportContactSection } from "@/components/support-contact";

type Product = {
  id: string;
  title: string;
  description: string | null;
  price_iqd: number;
  image_path: string | null;
  category_key: string;
  is_shakh_store: boolean;
  merchant_id: string | null;
};

type Merchant = {
  id: string;
  business_name: string;
  merchant_type: string;
  address: string | null;
  description: string | null;
};

type ProfileSummary = {
  full_name: string;
  email: string | null;
  role: string | null;
};

const roleLabels: Record<string, string> = {
  super_admin: "سوپەر ئەدمین",
  captain: "کاپتن",
  customer: "کڕیار",
  supermarket: "سوپەرمارکێت",
  restaurant: "چێشتخانە",
  butcher_poultry: "گۆشت و سپیاتی",
  grocery: "بەقالی",
};

function getUserName(user: User) {
  const metadata = user.user_metadata ?? {};
  const fullName = metadata.full_name;
  const name = metadata.name;
  if (typeof fullName === "string" && fullName.trim()) return fullName.trim();
  if (typeof name === "string" && name.trim()) return name.trim();
  return user.email?.split("@")[0] || "بەکارهێنەر";
}

const categories = [
  { key: "restaurant", keys: ["restaurant", "meals", "fast_food", "grills"], label: "چێشتخانە", detail: "خواردنی ئامادە و خواردنەوە", icon: Utensils, cover: "/category-covers/main-meals.svg", href: "/shop" },
  { key: "supermarket", keys: ["supermarket", "groceries"], label: "سوپەرمارکێت", detail: "پێداویستییەکانی ماڵەوە", icon: Store, cover: "/category-covers/groceries.svg", href: "/shop" },
  { key: "butcher_poultry", keys: ["butcher_poultry", "beef", "chicken", "spices"], label: "گۆشت و سپیاتی", detail: "گۆشت و بەرهەمی تازە", icon: Beef, href: "/shop" },
  { key: "grocery", keys: ["grocery", "vegetables", "fruits"], label: "بەقالی", detail: "کاڵای ڕۆژانە و سەوزەوات", icon: Carrot, cover: "/category-covers/groceries.svg", href: "/shop" },
  { key: "dairy", keys: ["dairy"], label: "بەرهەمی شیر", detail: "شیر، ماست و پەنیر", icon: ShoppingBag, cover: "/category-covers/dairy.svg", href: "/shop" },
  { key: "beverages", keys: ["beverages", "drinks"], label: "خواردنەوە", detail: "ئاو و خواردنەوەی جۆراوجۆر", icon: CircleCheck, cover: "/category-covers/beverages.svg", href: "/shop" },
  { key: "cleaning", keys: ["cleaning", "household"], label: "پاککەرەوە", detail: "پێداویستی پاکوخاوێنی", icon: ShieldCheck, cover: "/category-covers/cleaning.svg", href: "/shop" },
  { key: "biscuits_snacks", keys: ["biscuits_snacks", "sweets"], label: "بسکویت و شیرینی", detail: "خواردنی سووک و شیرینی", icon: Sparkles, cover: "/category-covers/biscuits-snacks.svg", href: "/shop" },
];

const benefits = [
  { icon: PackageCheck, title: "داواکاری لە یەک شوێن", description: "خواردن و پێداویستییەکانت لە چەندین دوکانەوە بە سەبەتەیەکی یەکگرتوو داوا بکە." },
  { icon: Truck, title: "گەیاندنی ڕێکخراو", description: "داواکارییەکەت لە قۆناغی ئامادەکردنەوە تا گەیاندن بەدواداچوونی بۆ بکە." },
  { icon: WalletCards, title: "مامەڵەی ڕوون", description: "باڵانس و مامەڵەکانی جزدانەکەت لە هەژماری خۆتدا ببینە." },
  { icon: ShieldCheck, title: "هەژماری پارێزراو", description: "ڕۆڵ و دەسەڵاتی هەر بەکارهێنەرێک لە سیستەمدا بە جیاوازی بەڕێوەدەبرێت." },
  { icon: Clock3, title: "شوێنکەوتنی داواکاری", description: "دۆخی داواکارییەکانت بە نوێکردنەوەی ڕاستەوخۆ چاودێری بکە." },
];

function publicProductImage(path: string) {
  return createClient().storage.from("product-images").getPublicUrl(path).data.publicUrl;
}

export default function HomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [merchantCoverImages, setMerchantCoverImages] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadProducts() {
      try {
        const supabase = createClient();
        const [productResult, merchantResult, coverResult] = await Promise.all([
          supabase.from("products")
            .select("id,title,description,price_iqd,image_path,category_key,is_shakh_store,merchant_id")
            .eq("is_shakh_store", true)
            .eq("is_available", true)
            .eq("approval_status", "approved")
            .order("created_at", { ascending: false })
            .limit(8),
          supabase.from("merchant_profiles")
            .select("id,business_name,merchant_type,address,description")
            .eq("approval_status", "approved")
            .order("created_at", { ascending: false }),
          supabase.from("products")
            .select("merchant_id,image_path")
            .eq("is_available", true)
            .eq("approval_status", "approved")
            .not("merchant_id", "is", null)
            .not("image_path", "is", null)
            .order("created_at", { ascending: false })
            .limit(500),
        ]);
        if (!active) return;
        if (productResult.error) {
          setError("لە ئێستادا نەتوانرا کاڵاکانی شاخ ستۆر باربکرێن. تکایە دواتر هەوڵ بدەرەوە.");
        } else {
          setProducts((productResult.data || []) as Product[]);
        }
        if (!merchantResult.error) setMerchants((merchantResult.data || []) as Merchant[]);
        if (!coverResult.error) {
          const covers: Record<string, string> = {};
          for (const row of coverResult.data || []) {
            if (row.merchant_id && row.image_path && !covers[row.merchant_id]) {
              covers[row.merchant_id] = row.image_path;
            }
          }
          setMerchantCoverImages(covers);
        }
      } catch {
        if (active) setError("پەیوەندی بە خزمەتگوزاریی بازاڕەوە بەردەست نییە.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadProducts();
    return () => { active = false; };
  }, []);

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

  const accountHref = profile ? "/dashboard" : "/login";
  const accountLabel = authLoading ? "..." : profile ? profile.full_name : "چوونەژوورەوە";

  return (
    <main className="shakh-landing-v3 min-h-screen overflow-hidden bg-[#f5f8fc] text-[#102f49]">
      <div className="bg-[#f47721] px-4 py-2 text-center text-[11px] font-black text-white sm:text-xs">
        شاخ ستۆر · بازاڕی ئۆنلاین و خزمەتی گەیاندن لە یەک شوێن
      </div>

      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#082b58] text-white shadow-[0_12px_35px_rgba(4,29,61,.2)]">
        <div className="mx-auto flex max-w-[1480px] items-center justify-between gap-3 px-3 py-2 sm:px-6 lg:px-8">
          <div className="rounded-b-2xl rounded-t-lg bg-gradient-to-br from-[#ff9b21] to-[#ed5b16] px-3 py-2 shadow-lg sm:px-4">
            <ShakhBrand size="md" onDark />
          </div>
          <nav aria-label="ناڤی سەرەکی" className="hidden items-center gap-1 xl:flex">
            <Link href="/" className="rounded-xl bg-white/10 px-4 py-2.5 text-sm font-black text-white">سەرەتا</Link>
            <Link href="/shop" className="rounded-xl px-4 py-2.5 text-sm font-bold text-blue-100 transition hover:bg-white/10 hover:text-white">بازاڕ</Link>
            <Link href="#categories" className="rounded-xl px-4 py-2.5 text-sm font-bold text-blue-100 transition hover:bg-white/10 hover:text-white">بەشەکان</Link>
            <Link href="#benefits" className="rounded-xl px-4 py-2.5 text-sm font-bold text-blue-100 transition hover:bg-white/10 hover:text-white">تایبەتمەندییەکان</Link>
            <Link href="/support" className="rounded-xl px-4 py-2.5 text-sm font-bold text-blue-100 transition hover:bg-white/10 hover:text-white">پشتگیری</Link>
          </nav>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <NotificationsHeaderBell />
            <PwaInstallCta compact />
            <Link href="/cart" aria-label="سەبەتە" className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10 transition hover:bg-white/20"><ShoppingBasket size={19}/></Link>
            <Link href={accountHref} aria-label={accountLabel} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10 transition hover:bg-white/20"><UserRound size={19}/></Link>
          </div>
        </div>
        <div className="h-[3px] bg-gradient-to-l from-[#ffb21d] via-[#f47721] to-[#1769aa]"/>
      </header>

      <section className="bg-[#f5f8fc] px-4 pb-6 pt-5 sm:px-7 lg:px-10">
        <div className="mx-auto max-w-[1480px]">
          <Link
            href="/shop?store=shakh_store"
            className="group grid overflow-hidden rounded-[1.75rem] border border-orange-100 bg-gradient-to-br from-[#fff6eb] via-white to-[#e9f3fb] shadow-[0_18px_48px_rgba(8,43,88,.1)] transition hover:-translate-y-1 hover:shadow-[0_24px_58px_rgba(8,43,88,.14)] md:grid-cols-[1.2fr_.8fr]"
          >
            <div dir="rtl" className="flex flex-col items-start justify-center p-5 text-right sm:p-8 lg:p-10">
              <span className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-white/85 px-3 py-1.5 text-[11px] font-black text-[#d95e12] shadow-sm">
                <ShieldCheck size={14}/> دوکانی تایبەت بە سوپەر ئەدمین
              </span>
              <p className="mt-4 text-xs font-black tracking-[.18em] text-[#1769aa]">THE OFFICIAL STORE</p>
              <h1 className="mt-2 text-3xl font-black tracking-tight text-[#092d52] sm:text-4xl lg:text-5xl">SHAKH STORE</h1>
              <p className="mt-3 max-w-2xl text-sm font-semibold leading-8 text-slate-600 sm:text-base">
                دوکانی فەرمی شاخ؛ کاڵا و پۆستە تایبەتەکان لە یەک شوێن ببینە و بە ئاسانی زیاد بکە بۆ سەبەتە.
              </p>
              <span className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#f47721] px-5 py-3 text-sm font-black text-white shadow-lg shadow-orange-900/15 transition group-hover:bg-[#e96517]">
                بینینی هەموو پۆستەکان <ArrowLeft size={17}/>
              </span>
            </div>
            <div className="relative min-h-[190px] overflow-hidden bg-gradient-to-br from-[#0a2d50] via-[#14588c] to-[#f47721] sm:min-h-[250px]">
              {products.find((item) => item.image_path)?.image_path ? (
                <img
                  src={publicProductImage(products.find((item) => item.image_path)!.image_path!)}
                  alt="بەرهەمەکانی شاخ ستۆر"
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover opacity-85 transition duration-700 group-hover:scale-105"
                />
              ) : (
                <div dir="rtl" className="absolute inset-0 flex flex-col items-center justify-center text-center text-white">
                  <span className="grid h-20 w-20 place-items-center rounded-3xl border border-white/25 bg-white/10 text-4xl font-black shadow-2xl backdrop-blur-sm">ش</span>
                  <span className="mt-3 text-2xl font-black tracking-wide">شاخ ستۆر</span>
                  <span className="mt-1 text-[10px] font-extrabold tracking-[.28em] text-orange-100">SHAKH STORE</span>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-l from-[#082b58]/55 via-transparent to-[#f47721]/10"/>
              <div className="absolute bottom-4 right-4 rounded-xl border border-white/20 bg-[#082b58]/70 px-3 py-2 text-xs font-black text-white backdrop-blur-sm">
                SHAKH · OFFICIAL STORE
              </div>
            </div>
          </Link>
        </div>
      </section>

      <section id="partner-stores" className="bg-white px-4 py-8 sm:px-7 sm:py-11 lg:px-10">
        <div className="mx-auto max-w-[1480px]">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div dir="rtl" className="text-right">
              <p className="text-xs font-black tracking-widest text-[#f47721] sm:text-sm">دوکانە هاوبەشەکان</p>
              <h2 className="mt-2 text-2xl font-black text-[#0a2d50] sm:text-3xl">دوکانەکانی بەردەست</h2>
              <p className="mt-2 text-sm leading-7 text-slate-500">وێنە، جۆر و شوێنی دوکان ببینە؛ پاشان هەموو پۆستەکانی ئەو دوکانە بکەرەوە.</p>
            </div>
            <Link href="/shop" className="inline-flex items-center gap-2 rounded-xl bg-[#edf4fa] px-4 py-2.5 text-sm font-black text-[#1769aa] transition hover:bg-blue-100">
              هەموو کاڵاکان <ArrowLeft size={15}/>
            </Link>
          </div>
          {merchants.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-[#f8fafc] p-8 text-center text-sm font-semibold text-slate-500">
              لە ئێستادا دوکانی هاوبەشی پەسەندکراو بۆ پیشاندان نییە.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
              {merchants.map((merchant) => {
                const Icon = merchant.merchant_type === "restaurant" ? Utensils
                  : merchant.merchant_type === "butcher_poultry" ? Beef
                  : merchant.merchant_type === "grocery" ? Carrot
                  : Store;
                const coverPath = merchantCoverImages[merchant.id];
                const coverUrl = coverPath ? publicProductImage(coverPath) : null;
                return (
                  <Link
                    key={merchant.id}
                    href={"/shop?store=" + encodeURIComponent(merchant.id)}
                    className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_10px_26px_rgba(8,43,88,.07)] transition duration-300 hover:-translate-y-1 hover:border-orange-200 hover:shadow-[0_18px_38px_rgba(8,43,88,.13)] sm:rounded-3xl"
                  >
                    <div className="relative aspect-[5/3] overflow-hidden bg-gradient-to-br from-[#0a2d50] via-[#1769aa] to-[#f47721]">
                      {coverUrl ? (
                        <img src={coverUrl} alt={merchant.business_name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-110"/>
                      ) : (
                        <div className="grid h-full place-items-center text-white">
                          <span className="grid h-16 w-16 place-items-center rounded-2xl border border-white/25 bg-white/10 shadow-lg backdrop-blur-sm">
                            <Icon size={31}/>
                          </span>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#061f42]/85 via-transparent to-transparent"/>
                      <span className="absolute bottom-3 right-3 rounded-full border border-white/20 bg-[#082b58]/70 px-3 py-1 text-[10px] font-black text-white backdrop-blur-sm">
                        {roleLabels[merchant.merchant_type] || "دوکان"}
                      </span>
                    </div>
                    <div dir="rtl" className="p-3 text-right sm:p-4">
                      <h3 className="truncate text-sm font-black text-[#0a2d50] sm:text-base">{merchant.business_name}</h3>
                      <p className="mt-2 flex min-h-9 items-start gap-1.5 text-[11px] font-semibold leading-5 text-slate-500">
                        <MapPin size={14} className="mt-1 shrink-0 text-[#f47721]"/>
                        <span className="line-clamp-2">{merchant.address?.trim() || "شوێنی دوکان دیاری نەکراوە"}</span>
                      </p>
                      {merchant.description && <p className="mt-1 line-clamp-1 text-[10px] text-slate-400">{merchant.description}</p>}
                      <span className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#fff0e2] px-3 py-2.5 text-xs font-black text-[#d95e12] transition group-hover:bg-[#f47721] group-hover:text-white">
                        بینینی دوکان <ArrowLeft size={14}/>
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <HeroAdvertisementBanner>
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

      <section id="categories" className="mx-auto max-w-[1480px] px-4 pb-12 pt-7 sm:px-7 lg:px-10 lg:pb-16 lg:pt-10">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div dir="rtl" className="text-right">
            <p className="text-xs font-black tracking-widest text-[#f47721] sm:text-sm">بەشەکانی شاخ ستۆر</p>
            <h2 className="mt-2 text-2xl font-black text-[#0a2d50] sm:text-3xl">چی پێویستتە؟</h2>
            <p className="mt-2 text-sm leading-7 text-slate-500">بەشەکەت هەڵبژێرە و لە دوکانە چالاکەکان بگەڕێ.</p>
          </div>
          <Link href="/shop" className="inline-flex items-center gap-2 text-sm font-black text-[#1769aa] transition hover:text-[#f47721]">بینینی هەموو بازاڕ <ArrowLeft size={16}/></Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-4 xl:grid-cols-8">
          {categories.map((category) => {
            const Icon = category.icon;
            const product = products.find((item) => category.keys.includes(item.category_key) && item.image_path);
            const imageSrc = product?.image_path ? publicProductImage(product.image_path) : category.cover;
            return (
              <Link key={category.key} href={["restaurant", "supermarket", "butcher_poultry", "grocery"].includes(category.key) ? "/shop?type=" + encodeURIComponent(category.key) : category.href} className="shakh-category-photo group relative min-h-[168px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_10px_24px_rgba(10,45,80,.07)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_32px_rgba(10,45,80,.14)] sm:min-h-[188px]">
                {imageSrc ? (
                  <img src={imageSrc} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-110"/>
                ) : (
                  <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-[#fff0df] via-white to-[#e7f3fc] text-[#f47721]"><Icon size={48} strokeWidth={1.6}/></div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#061f42]/95 via-[#062b59]/10 to-transparent"/>
                <div dir="rtl" className="absolute inset-x-0 bottom-0 p-3 text-right text-white">
                  <b className="block text-sm font-black leading-6">{category.label}</b>
                  <span className="mt-1 block text-[10px] font-semibold text-white/80">{category.detail}</span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="border-y border-slate-200 bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-[1480px] px-4 sm:px-7 lg:px-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div dir="rtl" className="text-right">
              <p className="text-xs font-black tracking-widest text-[#f47721] sm:text-sm">SHAKH STORE · دوکانی فەرمی</p>
              <h2 className="mt-2 text-2xl font-black text-[#0a2d50] sm:text-3xl">کاڵاکانی شاخ ستۆر</h2>
              <p className="mt-2 text-sm text-slate-500">پۆست و نرخەکانی دوکانی تایبەت بە سوپەر ئەدمین.</p>
            </div>
            <Link href="/shop?store=shakh_store" className="inline-flex items-center gap-2 rounded-xl bg-[#edf4fa] px-4 py-2.5 text-sm font-black text-[#1769aa] transition hover:bg-blue-100">هەموو پۆستەکان <ArrowLeft size={15}/></Link>
          </div>
          {loading ? (
            <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => <div key={index} className="animate-pulse overflow-hidden rounded-2xl bg-slate-100"><div className="aspect-[4/3] bg-slate-200"/><div className="space-y-2 p-4"><div className="h-4 w-3/4 rounded bg-slate-200"/><div className="h-4 w-1/3 rounded bg-slate-200"/></div></div>)}
            </div>
          ) : error ? (
            <p role="status" className="mt-7 rounded-2xl bg-amber-50 p-6 text-center text-sm text-amber-900">{error}</p>
          ) : products.length === 0 ? (
            <div className="mt-7 rounded-2xl border border-dashed border-slate-300 bg-[#f8fafc] p-10 text-center">
              <ShoppingBag className="mx-auto text-slate-300" size={34}/>
              <p className="mt-3 font-bold text-[#102f49]">هێشتا کاڵایەک بۆ پیشاندان نییە</p>
              <p className="mt-2 text-sm text-slate-500">کاتێک فرۆشیارەکان کاڵای بەردەست زیاد بکەن، لێرە دەردەکەون.</p>
            </div>
          ) : (
            <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
              {products.map((product) => (
                <article key={product.id} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl sm:rounded-3xl">
                  <div className="relative grid aspect-[4/3] place-items-center overflow-hidden bg-[#edf3f8]">
                    {product.image_path ? <img src={publicProductImage(product.image_path)} alt={product.title} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105"/> : <ShoppingBag size={34} className="text-[#1769aa]/40"/>}
                    <span className="absolute right-2 top-2 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-black text-[#1769aa] shadow-sm">بەردەست</span>
                  </div>
                  <div dir="rtl" className="p-3 text-right sm:p-4">
                    <h3 className="line-clamp-2 min-h-10 text-sm font-black leading-6 text-[#102f49] sm:text-base">{product.title}</h3>
                    {product.description && <p className="mt-1 line-clamp-1 text-xs text-slate-500">{product.description}</p>}
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <b className="text-sm font-black text-[#f47721] sm:text-base">{Number(product.price_iqd).toLocaleString("en-US")} <span className="text-[10px]">د.ع</span></b>
                      <Link href={"/shop?store=shakh_store&product=" + encodeURIComponent(product.id)} className="inline-flex items-center gap-1 rounded-lg bg-[#edf4fa] px-2.5 py-2 text-[10px] font-black text-[#1769aa] transition hover:bg-blue-100 sm:text-xs">بینین <ArrowLeft size={12}/></Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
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
            <p className="mt-4 max-w-lg text-sm leading-8 text-blue-100">بەپێی ڕۆڵی خۆت بەشی تایبەتت هەیە؛ دوکاندار، کاپتن، کڕیار و سوپەر ئەدمین هەموویان داشبۆرد و ئامرازەکانی خۆیان بەکاردەهێنن.</p>
            <div className="mt-6 flex flex-wrap gap-2 text-xs font-bold">
              {["سوپەر ئەدمین","دوکاندار","کاپتن","کڕیار"].map((role) => <span key={role} className="rounded-full border border-white/20 bg-white/10 px-3 py-2">{role}</span>)}
            </div>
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
                  {["چێشتخانە","سوپەرمارکێت","بەقالی","گەیاندن"].map((v,i)=><div key={v} className="rounded-lg bg-white p-2 text-center text-[8px] font-black shadow-sm"><span className="block text-base">{["🍽️","🛒","🥬","🛵"][i]}</span>{v}</div>)}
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
