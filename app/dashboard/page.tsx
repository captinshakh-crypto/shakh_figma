"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowLeft,
  Bike,
  Boxes,
  ClipboardList,
  Gift,
  Headset,
  MapPin,
  Package,
  ShieldCheck,
  ShoppingBag,
  Store,
  UserRound,
  Wallet,
  ChartNoAxesCombined,
  Megaphone,
  Users,
  Settings,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import ShakhBrand from "@/components/shakh-brand";

const labels: Record<string, string> = {
  super_admin: "سوپەر ئەدمین",
  admin: "ئەدمین",
  captain: "کاپتن",
  customer: "کڕیار",
  supermarket: "سوپەرمارکێت",
  restaurant: "چێشتخانە",
  butcher_poultry: "گۆشت و سپیاتی",
  grocery: "بەقالی",
};

type DashboardCard = {
  href: string;
  title: string;
  description: string;
  Icon: LucideIcon;
  primary?: boolean;
};

function cardsForRole(role: string): DashboardCard[] {
  if (role === "super_admin") {
    return [
      { href: "/dashboard/admin", title: "ناوەندی کۆنترۆڵی شاخ", description: "پوختەی فرۆشتن، داهات و چاودێری هەموو پلاتفۆرم.", Icon: ShieldCheck, primary: true },
      { href: "/dashboard/store", title: "شاخ ستۆر", description: "بەرهەم و پۆستەکانی دوکانی فەرمی شاخ.", Icon: Store },
      { href: "/dashboard/admin/products", title: "پۆست و بەرهەمەکان", description: "پشکنین، کۆمسیۆن و بەڕێوەبردنی پۆستەکان.", Icon: Boxes },
      { href: "/dashboard/orders", title: "هەموو ئۆردەرەکان", description: "دۆخی داواکاری و مێژووی گەیاندن.", Icon: ClipboardList },
      { href: "/dashboard/admin/captain-applications", title: "داواکاری کاپتن", description: "پەسەندکردن و ڕەتکردنەوەی داواکارییەکان.", Icon: Bike },
      { href: "/dashboard/admin/finance", title: "دارایی و ڕاپۆرت", description: "کۆمسیۆن، ئابونە، داهات و حسابات.", Icon: ChartNoAxesCombined },
      { href: "/dashboard/admin/users", title: "بەکارهێنەران", description: "هەژمار و ڕۆڵەکانی بەکارهێنەران.", Icon: Users },
      { href: "/dashboard/admin/zones", title: "زۆنەکانی گەیاندن", description: "ناوچە، سنوور و کرێی گەیاندن.", Icon: MapPin },
      { href: "/dashboard/admin/advertisements", title: "ڕیکلام و بانەر", description: "ڕێکخستنی بانەری لاپەڕەی سەرەکی.", Icon: Megaphone },
      { href: "/dashboard/admin/system-ops", title: "چاودێری سیستەم", description: "کێشە، ئاگاداری و چاودێری خزمەتگوزاری.", Icon: Settings },
    ];
  }

  if (["supermarket", "restaurant", "butcher_poultry", "grocery"].includes(role)) {
    return [
      { href: "/dashboard/store", title: "دوکان و بەرهەمەکان", description: "کاڵا زیاد بکە، نرخ و وێنە بگۆڕە و بەردەستی بەرهەمەکان کۆنترۆڵ بکە.", Icon: Store, primary: true },
      { href: "/dashboard/orders", title: "داواکارییە نوێکان", description: "ئۆردەر وەربگرە، ئامادەی بکە و دۆخی نوێی تۆمار بکە.", Icon: ClipboardList },
      { href: "/dashboard/store/zones", title: "زۆنی گەیاندن", description: "ناوچە و کرێی گەیاندنی دوکانەکەت ڕێکبخە.", Icon: MapPin },
      { href: "/dashboard/rewards", title: "شێر و خەڵات", description: "لینکی تایبەت دروست بکە و خەڵاتەکانت ببینە.", Icon: Gift },
      { href: "/dashboard/profile", title: "پڕۆفایل", description: "زانیاری هەژمار و پەیوەندییەکانت نوێ بکەرەوە.", Icon: UserRound },
    ];
  }

  if (role === "captain") {
    return [
      { href: "/dashboard/deliveries", title: "گەیاندنە چالاکەکان", description: "داواکاری وەرگرە، شوێنەکە ببینە و گەیاندن تەواو بکە.", Icon: Bike, primary: true },
      { href: "/dashboard/orders", title: "مێژووی ئۆردەرەکان", description: "داواکارییە پێشووەکان و دۆخی گەیاندن ببینە.", Icon: ClipboardList },
      { href: "/dashboard/profile", title: "پڕۆفایل", description: "زانیاری هەژمار و جۆری کاپتنی خۆت ببینە.", Icon: UserRound },
    ];
  }

  if (role === "customer") {
    return [
      { href: "/shop", title: "دەستپێکردنی کڕین", description: "دوکانەکان و کاڵاکان ببینە و ئەوەی دەتەوێت هەڵبژێرە.", Icon: ShoppingBag, primary: true },
      { href: "/cart", title: "سەبەتەی کڕین", description: "کاڵاکانت بپشکنە و داواکارییەکەت تەواو بکە.", Icon: Package },
      { href: "/dashboard/orders", title: "داواکارییەکانم", description: "دۆخی ئۆردەر و بەدواداچوونی گەیاندن.", Icon: ClipboardList },
      { href: "/dashboard/rewards", title: "شێر و خەڵات", description: "لینکی شێرکردن و خەڵاتەکانت بەڕێوەببە.", Icon: Gift },
      { href: "/dashboard/profile", title: "پڕۆفایل", description: "ناو، ژمارەی تەلەفۆن و زانیاری هەژمار.", Icon: UserRound },
    ];
  }

  return [
    { href: "/dashboard/orders", title: "داواکارییەکان", description: "بەدواداچوونی داواکارییەکان.", Icon: ClipboardList, primary: true },
    { href: "/dashboard/wallet", title: "جزدان", description: "باڵانس و مامەڵەکان.", Icon: Wallet },
    { href: "/dashboard/profile", title: "پڕۆفایل", description: "زانیاری هەژمار.", Icon: UserRound },
  ];
}

export default function DashboardPage() {
  const [profile, setProfile] = useState<{ full_name: string | null; role: string } | null>(null);
  const [balance, setBalance] = useState(0);
  const [captainLabel, setCaptainLabel] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) { window.location.href = "/login"; return; }
        const [profileResult, roleResult] = await Promise.all([
          supabase.from("profiles").select("full_name,role").eq("id", user.id).single(),
          supabase.rpc("current_app_role"),
        ]);
        if (profileResult.error) throw profileResult.error;
        if (roleResult.error) throw roleResult.error;
        if (!active || !profileResult.data) return;
        const currentRole = roleResult.data || profileResult.data.role;
        setProfile({ ...profileResult.data, role: currentRole });

        const wallet = await supabase.from("wallets").select("balance_iqd").eq("user_id", user.id).maybeSingle();
        if (!active) return;
        setBalance(wallet.data?.balance_iqd || 0);

        if (currentRole === "captain") {
          const { data: captain } = await supabase.from("captain_profiles")
            .select("captain_type,merchant_id").eq("user_id", user.id).maybeSingle();
          if (!active) return;
          if (captain?.captain_type === "shakh") setCaptainLabel("کاپتنی شاخ");
          else if (captain?.captain_type === "merchant" && captain.merchant_id) {
            const { data: merchant } = await supabase.from("merchant_profiles")
              .select("business_name").eq("id", captain.merchant_id).maybeSingle();
            if (active) setCaptainLabel("کاپتنی تایبەت بە " + (merchant?.business_name || "دوکان"));
          }
        }
        if (active) setLoading(false);
      } catch {
        if (active) {
          setError("نەتوانرا زانیاری هەژمار باربکرێت.");
          setLoading(false);
        }
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  const role = profile?.role || "customer";
  const roleLabel = role === "captain" && captainLabel
    ? captainLabel
    : profile ? labels[role] || role : "بارکردن...";
  const isMerchant = ["supermarket", "restaurant", "butcher_poultry", "grocery"].includes(role);
  const roleIntro = role === "super_admin"
    ? "چاودێری پلاتفۆرم، دارایی و خزمەتگوزارییەکان لە یەک ناوەندەوە بەڕێوەببە."
    : isMerchant
      ? "کاڵاکانت نوێ بکەرەوە، داواکارییەکان بەڕێوەببە و زۆنی گەیاندن ڕێکبخە."
      : role === "captain"
        ? "داواکارییەکان وەربگرە، ڕێگاکە بەدواداچوون بکە و گەیاندن بە سەلامەتی تەواو بکە."
        : role === "customer"
          ? "دوکان هەڵبژێرە، سەبەتە پڕ بکە و داواکارییەکەت بەدواداچوون بکە."
          : "خزمەتگوزارییە بەردەستەکان لە داشبۆردەوە بەڕێوەببە.";
  const cards = useMemo(() => cardsForRole(role), [role]);
  const isMerchant = ["supermarket", "restaurant", "butcher_poultry", "grocery"].includes(role);
  const needsWalletNotice = (isMerchant || role === "captain") && balance <= 0;
  const roleIcon = role === "super_admin" ? ShieldCheck
    : role === "captain" ? Bike
    : isMerchant ? Store
    : role === "customer" ? ShoppingBag
    : UserRound;
  const RoleIcon = roleIcon;

  return (
    <main className="shakh-route-dashboard-home shakh-dashboard-home min-h-screen">
      <div className="shakh-dashboard-home-inner" dir="rtl">
        <div className="shakh-dashboard-home-topline">
          <div className="shakh-dashboard-home-brand"><ShakhBrand size="sm" /></div>
          <Link href="/support" className="shakh-dashboard-home-help"><Headset size={17}/> پشتگیری و یارمەتی</Link>
        </div>

        <section className="shakh-dashboard-home-welcome">
          <div className="min-w-0">
            <span className="shakh-dashboard-home-eyebrow">SHAKH · {roleLabel}</span>
            <h1>{profile?.full_name || "بەخێربێیت"}</h1>
            <p>{roleIntro}</p>
          </div>
          <span className="shakh-dashboard-home-rolemark"><RoleIcon size={34}/></span>
        </section>

        {error && <p role="alert" className="shakh-dashboard-home-notice">{error}</p>}

        {loading ? (
          <section className="shakh-dashboard-home-loading" aria-label="بارکردنی داشبۆرد">
            <span />
            <span />
            <span />
          </section>
        ) : !profile ? (
          <section className="shakh-dashboard-home-empty" role="status">
            <ShieldCheck size={28}/>
            <b>نەتوانرا زانیاری هەژمار پشتڕاست بکرێتەوە</b>
            <p>تکایە دووبارە بچۆرە ژوورەوە و هەوڵ بدەرەوە.</p>
            <Link href="/login">چوونەژوورەوە <ArrowLeft size={15}/></Link>
          </section>
        ) : (
          <>
        {needsWalletNotice && (
          <div className="shakh-dashboard-home-notice">
            {isMerchant
              ? "بۆ چالاکییەکانی دوکان، جزدانەکەت نابێت بەتاڵ بێت."
              : "بۆ وەرگرتنی ئۆردەری گەیاندن، کۆمسیۆنی ٢٠٪ی گەیاندن پێشەکی لە جزدان کەم دەکرێتەوە و باڵانسی پێویست دەبێت."}
            {" "}باڵانسی ئێستا: {balance.toLocaleString("en-US")} د.ع.
            {" "}<Link href="/dashboard/wallet" className="font-black underline">پڕکردنەوەی جزدان</Link>
          </div>
        )}

        {role === "admin" && (
          <div className="shakh-dashboard-home-notice">
            <b>هەژماری ئەدمین:</b> ئەم ڕۆڵە جیاوازە لە سوپەر ئەدمین؛ تەنها ئەو کردار و دەسەڵاتانە دەبینیت کە بە تایبەتی پێت دراون.
          </div>
        )}

        <div className="shakh-dashboard-home-section-head">
          <div>
            <h2>{role === "customer" ? "لە کوێ دەست پێ بکەیت؟" : role === "captain" ? "کارەکانی گەیاندن" : isMerchant ? "بەڕێوەبردنی دوکان" : "بەشەکانی بەڕێوەبردن"}</h2>
            <p>{role === "customer" ? "هەموو ئەوەی پێویستتە لە شوێنێکی ڕوون." : "کارە گرنگەکان لە یەک شوێن و بە دوگمەی ئاسان."}</p>
          </div>
        </div>

        <div className="shakh-dashboard-home-grid">
          {cards.map(({ href, title, description, Icon, primary }, index) => (
            <Link key={href} href={href} className={"shakh-dashboard-home-card" + (primary ? " shakh-dashboard-home-card-primary" : "")} data-action-index={index}>
              <span className="shakh-dashboard-home-card-top">
                <span className="shakh-dashboard-home-card-icon"><Icon size={22}/></span>
                <span className="shakh-dashboard-home-step">{String(index + 1).padStart(2, "0")}</span>
              </span>
              <b>{title}</b>
              <p>{description}</p>
              <span className="shakh-dashboard-home-card-arrow">کردنەوەی بەش <ArrowLeft size={16}/></span>
            </Link>
          ))}
        </div>

        <div className="shakh-dashboard-home-section-head">
          <div><h2>پوختەی جزدان</h2><p>باڵانسی ئێستای هەژمارەکەت</p></div>
          <Link href="/dashboard/wallet" className="shakh-dashboard-home-help">وردەکاری <ArrowLeft size={15}/></Link>
        </div>
        <Link href="/dashboard/wallet" className="shakh-dashboard-home-wallet">
          <span className="flex items-center gap-3"><span className="shakh-dashboard-home-card-icon"><Wallet size={20}/></span><span><b className="block text-sm">جزدان</b><span className="mt-1 block text-xs text-slate-500">باڵانسی بەردەست</span></span></span>
          <span className="shakh-dashboard-home-wallet-value">{balance.toLocaleString("en-US")} د.ع <ArrowLeft size={17}/></span>
        </Link>
          </>
        )}
      </div>
    </main>
  );
}
