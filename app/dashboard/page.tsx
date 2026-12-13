"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Activity, ArrowLeft, BadgeCheck, ClipboardList, Gift, Headset,
  MapPin, ShieldCheck, ShoppingBag, Store, Truck, UserRound, Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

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

export default function DashboardPage() {
  const [profile, setProfile] = useState<{ full_name: string | null; role: string } | null>(null);
  const [balance, setBalance] = useState(0);
  const [captainLabel, setCaptainLabel] = useState("");
  const [error, setError] = useState("");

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
      } catch {
        if (active) setError("نەتوانرا زانیاری هەژمار باربکرێت.");
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  const roleLabel = profile?.role === "captain" && captainLabel
    ? captainLabel
    : profile ? labels[profile.role] || profile.role : "بارکردن...";
  const role = profile?.role || "customer";
  const isMerchant = ["supermarket", "restaurant", "butcher_poultry", "grocery"].includes(role);
  const mainHref = role === "super_admin" || role === "admin"
    ? "/dashboard/admin"
    : role === "captain" ? "/dashboard/deliveries"
    : isMerchant ? "/dashboard/store"
    : "/dashboard/orders";
  const mainAction = role === "super_admin" || role === "admin"
    ? "چوونە بەشی بەڕێوەبردن"
    : role === "captain" ? "بینینی گەیاندنەکان"
    : isMerchant ? "بەڕێوەبردنی پۆستەکان"
    : "شوێنکەوتنی داواکارییەکان";

  return (
    <main className="shakh-rebuilt-page shakh-page-dashboard shakh-route-dashboard-home shakh-dashboard-overview min-h-screen" data-shakh-route="dashboard" data-shakh-role={role} dir="rtl">
      <div className="shakh-overview-shell">
        <header className="shakh-overview-heading">
          <div className="shakh-overview-heading-copy">
            <span className="shakh-overview-eyebrow"><Activity size={14}/> پانێڵی بەڕێوەبردنی شاخ</span>
            <h1>بەخێربێیت، <strong>{profile?.full_name || "بەکارهێنەر"}</strong></h1>
            <p>{role === "super_admin" ? "پوختەی داهات، بازاڕ، دوکان و بەکارهێنەران لە شوێنێکی یەکگرتوودا." : role === "captain" ? "گەیاندنە چالاکەکان، شوێنی کڕیار و دۆخی ئۆردەرەکانت بەڕێوەببە." : isMerchant ? "فرۆشتن، پۆستەکان، ئۆردەر و جزدانی " + roleLabel + " لە یەک شوێندا." : "داواکارییەکانت، شوێنی گەیاندن و مێژووی کڕینەکانت بە ئاسانی ببینە."}</p>
          </div>
          <div className="shakh-overview-heading-actions">
            <span className="shakh-overview-role"><span />{roleLabel}</span>
            <Link href="/support" className="shakh-overview-help"><Headset size={16}/> پشتگیری</Link>
          </div>
        </header>

        <section className="shakh-overview-hero">
          <div className="shakh-overview-hero-copy">
            <span className="shakh-overview-hero-kicker"><BadgeCheck size={14}/> SHAKH WORKSPACE</span>
            <h2>{role === "super_admin" ? "کۆنترۆڵی بازاڕ، لە یەک پانێڵدا" : role === "captain" ? "هەموو گەیاندنەکانت لە یەک شوێندا" : isMerchant ? "فرۆشگاکەت بە شێوەیەکی زیرەکانە بەڕێوەببە" : "کڕین و داواکارییەکانت ئاسانتر بکە"}</h2>
            <p>{role === "super_admin"
              ? "پوختەی سیستەم، پۆستەکان، داواکارییەکان و بەڕێوەبردنی بەکارهێنەران لە شوێنێکی یەکگرتوودا."
              : role === "captain" ? "داواکارییە بەردەستەکان و ئۆردەرە دیاریکراوەکانت بە خێرایی ببینە و شوێنکەوتنی GPS بەکاربهێنە." : isMerchant ? "کاڵاکان زیاد و نوێ بکەرەوە، ئۆردەرەکانت جێبەجێ بکە و فرۆشتنەکانت چاودێری بکە." : "داواکارییەکانت بەدواداچوون بکە و زانیاری گەیاندنت بەڕۆژ بهێڵەوە."}</p>
            <div className="shakh-overview-hero-actions">
              <Link href={mainHref} className="shakh-overview-primary-action">{mainAction}<ArrowLeft size={17}/></Link>
              <Link href="/shop" className="shakh-overview-secondary-action"><ShoppingBag size={16}/> بینینی بازاڕ</Link>
            </div>
          </div>
          <div className="shakh-overview-hero-art" aria-hidden="true">
            <span className="shakh-overview-art-ring shakh-overview-art-ring-one"/>
            <span className="shakh-overview-art-ring shakh-overview-art-ring-two"/>
            <span className="shakh-overview-art-mark">ش</span>
            <span className="shakh-overview-art-caption">SHAKH · MARKETPLACE</span>
          </div>
        </section>

        {error && <p role="alert" className="shakh-overview-alert shakh-overview-alert-error">{error}</p>}

        {profile && profile.role !== "customer" && profile.role !== "super_admin" && profile.role !== "admin" && balance <= 0 && (
          <div className="shakh-overview-alert shakh-overview-alert-warning">
            <Wallet size={19}/>
            <div>
              <b>جزدانەکەت پێویستی بە پڕکردنەوە هەیە</b>
              <p>بۆ چالاکییەکانی دوکان، جزدانەکەت نابێت بەتاڵ بێت؛ باڵانسی ئێستا: {balance.toLocaleString("en-US")} د.ع.</p>
            </div>
            <Link href="/dashboard/wallet">پڕکردنەوە <ArrowLeft size={15}/></Link>
          </div>
        )}

        <section className="shakh-overview-section">
          <div className="shakh-overview-section-heading">
            <div><span>SHORTCUTS</span><h2>دەستپێکردنی خێرا</h2></div>
            <p>بەشە گرنگەکان بە یەک کرتە بکەرەوە</p>
          </div>

          <div className="shakh-overview-grid">
            {(role === "super_admin" || role === "admin") && (
              <Link href="/dashboard/admin" className="shakh-overview-card shakh-overview-card-orange">
                <span className="shakh-overview-card-icon"><ShieldCheck size={23}/></span>
                <span className="shakh-overview-card-copy"><b>بەڕێوەبردنی سیستەم</b><small>پوختە، ڕاپۆرت و کۆنترۆڵی بازاڕ</small></span>
                <ArrowLeft className="shakh-overview-card-arrow" size={18}/>
              </Link>
            )}
            {(role === "super_admin" || isMerchant) && (
              <Link href="/dashboard/store" className="shakh-overview-card shakh-overview-card-blue">
                <span className="shakh-overview-card-icon"><Store size={23}/></span>
                <span className="shakh-overview-card-copy"><b>{role === "super_admin" ? "شاخ ستۆر و پۆستەکان" : "پۆست و کاڵاکان"}</b><small>زیادکردن، دەستکاریکردن و بەڕێوەبردنی بەرهەم</small></span>
                <ArrowLeft className="shakh-overview-card-arrow" size={18}/>
              </Link>
            )}
            <Link href="/dashboard/orders" className="shakh-overview-card">
              <span className="shakh-overview-card-icon"><ClipboardList size={23}/></span>
              <span className="shakh-overview-card-copy"><b>{role === "customer" ? "داواکارییەکانم" : "بەڕێوەبردنی داواکارییەکان"}</b><small>بینینی دۆخ و مێژووی داواکاری</small></span>
              <ArrowLeft className="shakh-overview-card-arrow" size={18}/>
            </Link>
            {role === "captain" && (
              <Link href="/dashboard/deliveries" className="shakh-overview-card shakh-overview-card-orange">
                <span className="shakh-overview-card-icon"><Truck size={23}/></span>
                <span className="shakh-overview-card-copy"><b>گەیاندنەکان</b><small>{roleLabel} · ئۆردەرە چالاکەکان</small></span>
                <ArrowLeft className="shakh-overview-card-arrow" size={18}/>
              </Link>
            )}
            {isMerchant && (
              <Link href="/dashboard/store/zones" className="shakh-overview-card">
                <span className="shakh-overview-card-icon"><MapPin size={23}/></span>
                <span className="shakh-overview-card-copy"><b>زۆنەکانی گەیاندن</b><small>ناوچە و کرێی گەیاندنی دوکانەکەت</small></span>
                <ArrowLeft className="shakh-overview-card-arrow" size={18}/>
              </Link>
            )}
            <Link href="/dashboard/wallet" className="shakh-overview-card shakh-overview-card-wallet">
              <span className="shakh-overview-card-icon"><Wallet size={23}/></span>
              <span className="shakh-overview-card-copy"><b>جزدان و مامەڵەکان</b><small>{balance.toLocaleString("en-US")} د.ع · باڵانسی ئێستا</small></span>
              <ArrowLeft className="shakh-overview-card-arrow" size={18}/>
            </Link>
            <Link href="/dashboard/profile" className="shakh-overview-card">
              <span className="shakh-overview-card-icon"><UserRound size={23}/></span>
              <span className="shakh-overview-card-copy"><b>پڕۆفایل و هەژمار</b><small>زانیاری کەسی و ڕێکخستنەکان</small></span>
              <ArrowLeft className="shakh-overview-card-arrow" size={18}/>
            </Link>
            <Link href="/dashboard/rewards" className="shakh-overview-card">
              <span className="shakh-overview-card-icon"><Gift size={23}/></span>
              <span className="shakh-overview-card-copy"><b>شێر و خەڵات</b><small>لینکی شێرکردن و خەڵاتی بەدەستهاتوو</small></span>
              <ArrowLeft className="shakh-overview-card-arrow" size={18}/>
            </Link>
            <Link href="/shop" className="shakh-overview-card">
              <span className="shakh-overview-card-icon"><ShoppingBag size={23}/></span>
              <span className="shakh-overview-card-copy"><b>بازاڕی شاخ</b><small>کاڵا و فرۆشگاکان ببینە</small></span>
              <ArrowLeft className="shakh-overview-card-arrow" size={18}/>
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
