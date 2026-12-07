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

type ProductCategory = {
  id: string;
  store_type: string;
  category_key: string;
  name: string;
};

const storeCategoryGroups = [
  { value: "supermarket", label: "سوپەرمارکێت", detail: "خواردەمەنی و پێداویستییەکانی ماڵ", icon: Store },
  { value: "restaurant", label: "چێشتخانە", detail: "خواردن، گریل، خواردنەوە و شیرینی", icon: Utensils },
  { value: "butcher_poultry", label: "گۆشت و سپیاتی", detail: "جۆرەکانی گۆشت، مریشک و بەهارات", icon: Beef },
  { value: "grocery", label: "بەقالی", detail: "سەوزەوات، میوە و پێداویستیی ڕۆژانە", icon: Carrot },
  { value: "shakh_store", label: "شاخ ستۆر", detail: "بەرهەم و پێداویستییە تایبەتەکانی شاخ ستۆر", icon: ShoppingBag },
];

const categoryArtwork: Record<string, { emoji: string; image?: string }> = {
  supermarket: { emoji: "🛒" },
  restaurant: { emoji: "🍽️" },
  grocery: { emoji: "🥬" },
  butcher_poultry: { emoji: "🥩" },
  groceries: { emoji: "🌾", image: "/category-covers/groceries.svg" },
  cleaning: { emoji: "🧴", image: "/category-covers/cleaning.svg" },
  biscuits_snacks: { emoji: "🍪", image: "/category-covers/biscuits-snacks.svg" },
  beverages: { emoji: "🧃", image: "/category-covers/beverages.svg" },
  dairy: { emoji: "🥛", image: "/category-covers/dairy.svg" },
  personal_care: { emoji: "🧼" },
  frozen: { emoji: "🧊" },
  sweets: { emoji: "🍫" },
  bread_bakery: { emoji: "🥖" },
  baby_care: { emoji: "🍼" },
  household: { emoji: "🏠" },
  tea_coffee: { emoji: "☕" },
  breakfast: { emoji: "🍳" },
  meals: { emoji: "🍛", image: "/category-covers/main-meals.svg" },
  grills: { emoji: "🍢" },
  fast_food: { emoji: "🌯", image: "/category-covers/fast-food.svg" },
  sides: { emoji: "🍟", image: "/category-covers/fried-foods.svg" },
  drinks: { emoji: "🥤", image: "/category-covers/beverages.svg" },
  desserts: { emoji: "🍰" },
  extras: { emoji: "🧀" },
  beef: { emoji: "🥩" },
  lamb: { emoji: "🐑" },
  chicken: { emoji: "🍗" },
  poultry: { emoji: "🦃" },
  ground_meat: { emoji: "🥩" },
  prepared_meat: { emoji: "🍖" },
  spices: { emoji: "🌶️" },
  herbs: { emoji: "🌿" },
  vegetables: { emoji: "🥬" },
  fruits: { emoji: "🍎" },
  leafy_greens: { emoji: "🥗" },
  potatoes_onions: { emoji: "🥔" },
  staples: { emoji: "🌾" },
  dairy_eggs: { emoji: "🥚" },
  pickles: { emoji: "🫙" },
  general: { emoji: "📦" },
  electronics: { emoji: "💻" },
  accessories: { emoji: "🎧" },
  kitchen_tools: { emoji: "🍳" },
};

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

function HomeProductRail({
  eyebrow, title, description, href, products, merchants,
}: {
  eyebrow: string;
  title: string;
  description: string;
  href: string;
  products: Product[];
  merchants: Merchant[];
}) {
  if (!products.length) return null;
  return (
    <section className="shakh-home-catalog-section">
      <div className="mx-auto max-w-[1480px] px-4 py-9 sm:px-7 sm:py-12 lg:px-10">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div dir="rtl" className="text-right">
            <p className="text-xs font-black tracking-widest text-[#f47721]">{eyebrow}</p>
            <h2 className="mt-2 text-2xl font-black text-[#0a2d50] sm:text-3xl">{title}</h2>
            <p className="mt-2 text-sm leading-7 text-slate-500">{description}</p>
          </div>
          <Link href={href} className="inline-flex items-center gap-2 rounded-xl bg-[#edf4fa] px-4 py-2.5 text-xs font-black text-[#1769aa] transition hover:bg-blue-100">
            هەموو کاڵاکان <ArrowLeft size={14}/>
          </Link>
        </div>
        <div className="shakh-product-rail" dir="rtl">
          {products.map((product) => {
            const merchant = product.merchant_id ? merchants.find((item) => item.id === product.merchant_id) : null;
            const storeName = product.is_shakh_store ? "شاخ ستۆر" : merchant?.business_name || "دوکان";
            return (
              <article key={product.id} className="shakh-home-product-card group">
                <Link href={"/shop?product=" + encodeURIComponent(product.id)} aria-label={"بینینی " + product.title} className="block">
                  <div className="shakh-home-product-image-wrap">
                    {product.image_path
                      ? <img src={publicProductImage(product.image_path)} alt={product.title} loading="lazy" className="shakh-home-product-image transition duration-500 group-hover:scale-105"/>
                      : <ShoppingBag size={34} className="text-[#1769aa]/40"/>}
                    <span className="shakh-home-product-stock">بەردەست</span>
                  </div>
                  <div dir="rtl" className="p-3 text-right sm:p-4">
                    <span className="block truncate text-[10px] font-extrabold text-[#1769aa]">{storeName}</span>
                    <h3 className="mt-1 line-clamp-2 min-h-10 text-sm font-black leading-6 text-[#102f49]">{product.title}</h3>
                    {product.description && <p className="mt-1 line-clamp-1 text-[11px] text-slate-500">{product.description}</p>}
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <b className="text-sm font-black text-[#f47721]">{Number(product.price_iqd).toLocaleString("en-US")} <span className="text-[10px]">د.ع</span></b>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#edf4fa] px-2.5 py-2 text-[10px] font-black text-[#1769aa]">بینین <ArrowLeft size={11}/></span>
                    </div>
                  </div>
                </Link>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [latestProducts, setLatestProducts] = useState<Product[]>([]);
  const [popularProducts, setPopularProducts] = useState<Product[]>([]);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [catalogCategories, setCatalogCategories] = useState<ProductCategory[]>([]);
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
        const [productResult, merchantResult, coverResult, latestResult, popularResult, categoryResult] = await Promise.all([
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
          supabase.from("products")
            .select("id,title,description,price_iqd,image_path,category_key,is_shakh_store,merchant_id")
            .eq("is_available", true)
            .eq("approval_status", "approved")
            .order("created_at", { ascending: false })
            .limit(10),
          supabase.from("products")
            .select("id,title,description,price_iqd,image_path,category_key,is_shakh_store,merchant_id")
            .eq("is_available", true)
            .eq("approval_status", "approved")
            .order("views_count", { ascending: false })
            .order("created_at", { ascending: false })
            .limit(10),
          supabase.from("product_categories")
            .select("id,store_type,category_key,name")
            .eq("is_active", true)
            .order("sort_order")
            .order("name"),
        ]);
        if (!active) return;
        if (!categoryResult.error) setCatalogCategories((categoryResult.data || []) as ProductCategory[]);
        if (productResult.error) {
          setError("لە ئێستادا نەتوانرا کاڵاکانی شاخ ستۆر باربکرێن. تکایە دواتر هەوڵ بدەرەوە.");
        } else {
          setProducts((productResult.data || []) as Product[]);
        }
        if (!merchantResult.error) setMerchants((merchantResult.data || []) as Merchant[]);
        if (!latestResult.error) setLatestProducts((latestResult.data || []) as Product[]);
        if (!popularResult.error) setPopularProducts((popularResult.data || []) as Product[]);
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
        <div className="shakh-home-header-content mx-auto flex flex-wrap max-w-[1480px] items-center justify-between gap-3 px-3 py-2 sm:px-6 lg:px-8">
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
        <div className="h-[3px] bg-gradient-to-l from-[#ffb21d] via-[#f47721] to-[#1769aa]"/>
      </header>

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

      <section id="partner-stores" className="shakh-store-section">
        <div className="mx-auto max-w-[1480px] px-4 py-8 sm:px-7 sm:py-11 lg:px-10">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div dir="rtl" className="text-right">
              <p className="text-xs font-black tracking-widest text-[#f47721] sm:text-sm">دوکانە هاوبەشەکان</p>
              <h2 className="mt-2 text-2xl font-black text-[#0a2d50] sm:text-3xl">دوکانەکانی بەردەست</h2>
              <p className="mt-2 text-sm leading-7 text-slate-500">دوکانەکەت هەڵبژێرە بۆ بینینی هەموو کاڵا و پۆستەکانی.</p>
            </div>
            <Link href="/shop" className="inline-flex items-center gap-2 rounded-xl bg-[#edf4fa] px-4 py-2.5 text-sm font-black text-[#1769aa] transition hover:bg-blue-100">
              هەموو کاڵاکان <ArrowLeft size={15}/>
            </Link>
          </div>
          <div className="shakh-store-rail" dir="rtl" aria-label="دوکانە بەردەستەکان">
            <Link
              href="/shop?store=shakh_store"
              className="shakh-store-orbit shakh-store-orbit-featured"
              aria-label="کردنەوەی شاخ ستۆر"
            >
              <span className="shakh-store-orbit-image shakh-store-orbit-brand">
                <img src="/shakh-app-icon.png" alt="لۆگۆی شاخ ستۆر" loading="eager"/>
                <span className="shakh-store-brand-en">SHAKH STORE</span>
              </span>
              <b>شاخ ستۆر</b>
              <small>دوکانی فەرمی</small>
            </Link>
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
                  className="shakh-store-orbit"
                  aria-label={"کردنەوەی دوکانی " + merchant.business_name}
                >
                  <span className="shakh-store-orbit-image">
                    {coverUrl ? (
                      <img src={coverUrl} alt={merchant.business_name} loading="lazy"/>
                    ) : (
                      <span className="shakh-store-orbit-fallback" aria-hidden="true"><Icon size={34} strokeWidth={1.7}/></span>
                    )}
                  </span>
                  <b>{merchant.business_name}</b>
                  <small>{roleLabels[merchant.merchant_type] || "دوکان"}</small>
                </Link>
              );
            })}
          </div>
          {merchants.length === 0 && (
            <p className="mt-4 text-center text-xs font-medium text-slate-400">لە ئێستادا دوکانی هاوبەشی پەسەندکراو بۆ پیشاندان نییە.</p>
          )}
        </div>
      </section>



      <section id="categories" className="mx-auto max-w-[1480px] px-4 pb-12 pt-7 sm:px-7 lg:px-10 lg:pb-16 lg:pt-10">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div dir="rtl" className="text-right">
            <p className="text-xs font-black tracking-widest text-[#f47721] sm:text-sm">پۆلێنی کاتەگۆرییەکان</p>
            <h2 className="mt-2 text-2xl font-black text-[#0a2d50] sm:text-3xl">هەر دوکانێک بە بەشە تایبەتەکانی خۆی</h2>
            <p className="mt-2 text-sm leading-7 text-slate-500">کاتەگۆرییەکانی سوپەرمارکێت، چێشتخانە، گۆشت و بەقالی لە یەکتر جیاکراونەتەوە.</p>
          </div>
          <Link href="/shop" className="inline-flex items-center gap-2 text-sm font-black text-[#1769aa] transition hover:text-[#f47721]">بینینی هەموو بازاڕ <ArrowLeft size={16}/></Link>
        </div>

        <div className="space-y-6">
          {storeCategoryGroups.map((group) => {
            const Icon = group.icon;
            const groupCategories = catalogCategories.filter((item) => item.store_type === group.value);
            if (groupCategories.length === 0) return null;
            return (
              <section key={group.value} className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3" dir="rtl">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-orange-50 text-[#f47721]"><Icon size={23}/></span>
                    <div className="text-right">
                      <h3 className="text-base font-black text-[#0a2d50] sm:text-lg">{group.label}</h3>
                      <p className="mt-1 text-xs text-slate-500">{group.detail}</p>
                    </div>
                  </div>
                  <Link href={"/shop?type=" + encodeURIComponent(group.value)} className="inline-flex items-center gap-1 rounded-xl bg-[#edf4fa] px-3 py-2 text-xs font-black text-[#1769aa] transition hover:bg-blue-100">
                    هەموو کاڵاکان <ArrowLeft size={13}/>
                  </Link>
                </div>
                <div className="shakh-category-rail" dir="rtl">
                  {groupCategories.map((category) => {
                    const art = categoryArtwork[category.category_key] || { emoji: "🧺" };
                    const href = "/shop?type=" + encodeURIComponent(group.value) + "&categoryKey=" + encodeURIComponent(category.category_key);
                    return (
                      <Link key={category.id} href={href} className="shakh-category-orbit group">
                        <span className="shakh-category-orbit-image">
                          {art.image ? <img src={art.image} alt="" loading="lazy"/> : <span aria-hidden="true" className="text-3xl">{art.emoji}</span>}
                        </span>
                        <b>{category.name}</b>
                        <small>{group.label}</small>
                      </Link>
                    );
                  })}
                </div>
              </section>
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
            <div className="shakh-product-rail mt-7" dir="rtl">
              {Array.from({ length: 4 }).map((_, index) => <div key={index} className="shakh-home-product-card animate-pulse p-4"><div className="shakh-home-product-image-wrap bg-slate-200"/><div className="mt-4 space-y-2"><div className="mx-auto h-4 w-3/4 rounded bg-slate-200"/><div className="mx-auto h-4 w-1/3 rounded bg-slate-200"/></div></div>)}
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
            <div className="shakh-product-rail mt-7" dir="rtl">
              {products.map((product) => (
                <article key={product.id} className="shakh-home-product-card group">
                  <Link href={"/shop?store=shakh_store&product=" + encodeURIComponent(product.id)} aria-label={"بینینی " + product.title} className="block">
                    <div className="shakh-home-product-image-wrap">
                      {product.image_path
                        ? <img src={publicProductImage(product.image_path)} alt={product.title} loading="lazy" className="shakh-home-product-image transition duration-500 group-hover:scale-105"/>
                        : <ShoppingBag size={34} className="text-[#1769aa]/40"/>}
                      <span className="shakh-home-product-stock">بەردەست</span>
                    </div>
                    <div dir="rtl" className="p-3 text-right sm:p-4">
                      <span className="block truncate text-[10px] font-extrabold text-[#1769aa]">SHAKH STORE · شاخ ستۆر</span>
                      <h3 className="mt-1 line-clamp-2 min-h-10 text-sm font-black leading-6 text-[#102f49] sm:text-base">{product.title}</h3>
                      {product.description && <p className="mt-1 line-clamp-1 text-xs text-slate-500">{product.description}</p>}
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <b className="text-sm font-black text-[#f47721] sm:text-base">{Number(product.price_iqd).toLocaleString("en-US")} <span className="text-[10px]">د.ع</span></b>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#edf4fa] px-2.5 py-2 text-[10px] font-black text-[#1769aa] transition group-hover:bg-blue-100 sm:text-xs">بینین <ArrowLeft size={12}/></span>
                      </div>
                    </div>
                  </Link>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <HomeProductRail
        eyebrow="تازەترین زیادکراوەکان"
        title="نوێترین کاڵاکان"
        description="تازەترین بەرهەمە بەردەستەکان لە شاخ و دوکانە هاوبەشەکان."
        href="/shop"
        products={latestProducts}
        merchants={merchants}
      />
      <HomeProductRail
        eyebrow="هەڵبژاردەکانی کڕیاران"
        title="زۆرترین بینراو و پێشنیارکراو"
        description="کاڵاکان بەپێی ژمارەی بینین لە سەرەوەوە ڕیزکراون."
        href="/shop"
        products={popularProducts}
        merchants={merchants}
      />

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
