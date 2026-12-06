"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LogOut, ShieldCheck, Store, Wallet, Package, Truck, UserRound, Gift, MapPin } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import ShakhBrand from "@/components/shakh-brand";
import { Headset } from "lucide-react";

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
        // Read the role through the server-side SECURITY DEFINER helper as well
        // as the profile row so the role badge never depends on stale client data.
        const currentRole = roleResult.data || profileResult.data.role;
        setProfile({
          ...profileResult.data,
          role: currentRole,
        });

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

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  const roleLabel = profile?.role === "captain" && captainLabel
    ? captainLabel
    : profile ? labels[profile.role] || profile.role : "بارکردن...";

  return (
    <main className="shakh-dashboard-home min-h-screen px-4 py-8">
      <div className="mx-auto max-w-5xl">
        <header className="shakh-dashboard-topbar flex items-center justify-between gap-3">
          <ShakhBrand size="sm" />
          <div className="flex items-center gap-2">
          <Link href="/support" className="inline-flex items-center gap-2 rounded-xl border border-blue-100 bg-white px-3 py-2 text-sm font-bold text-[#1769aa] hover:bg-blue-50"><Headset size={16}/> پشتگیری</Link>
          <button onClick={logout} className="flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-bold"><LogOut size={16}/> دەرچوون</button>
          </div>
        </header>

        <section className="shakh-dashboard-hero mt-8 rounded-3xl bg-gradient-to-l from-shakh-blue to-[#0e477b] p-8 text-white">
          <p className="text-blue-100">داشبۆردی شاخ</p>
          <h1 className="mt-2 text-3xl font-black">{profile?.full_name || "بەکارهێنەر"}</h1>
          <p className="mt-2">{roleLabel}</p>
        </section>

        {error && <p className="mt-5 rounded-xl bg-red-50 p-4 text-red-700">{error}</p>}

        {profile && profile.role !== "customer" && profile.role !== "super_admin" && profile.role !== "admin" && balance <= 0 && <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">بۆ چالاکییەکانی دوکان، جزدانەکەت نابێت بەتاڵ بێت؛ بۆ کاپتنیش کۆمسیۆنی ٢٠٪ی گەیاندن پێشتر لە جزدان کەم دەکرێتەوە. باڵانسی ئێستا: {balance.toLocaleString("en-US")} د.ع. <Link href="/dashboard/wallet" className="font-black underline">پڕکردنەوەی جزدان</Link></div>}

        <div className="shakh-dashboard-cards mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {profile?.role === "super_admin" && (
            <Link href="/dashboard/admin" className="shakh-dashboard-card shakh-dashboard-admin-card order-first rounded-2xl border border-orange-200 bg-orange-50 p-5 shadow-soft sm:col-span-2 lg:col-span-3">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-shakh-orange"><ShieldCheck size={23}/></span>
                <span className="min-w-0">
                  <b className="block text-lg">داشبۆردی سوپەر ئەدمین</b>
                  <span className="mt-1 block text-sm leading-6 text-slate-600">بەڕێوەبردنی دوکان و پۆستەکان، کاپتن، کڕیاران و داواکارییەکان لە یەک پانێڵدا.</span>
                </span>
              </div>
            </Link>
          )}
          {profile?.role === "admin" && (
            <section className="rounded-2xl border border-indigo-100 bg-indigo-50 p-5 shadow-soft sm:col-span-2 lg:col-span-3">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-indigo-700"><ShieldCheck size={23}/></span>
                <div>
                  <b className="block text-lg text-indigo-950">هەژماری ئەدمین</b>
                  <p className="mt-1 text-sm leading-6 text-indigo-900/80">ئەم ڕۆڵە جیاوازە لە سوپەر ئەدمین. دەسەڵاتەکانی بەڕێوەبردن تەنها بە ڕێگەپێدانی تایبەت زیاد دەکرێن.</p>
                </div>
              </div>
            </section>
          )}
          {profile && ["supermarket", "restaurant", "butcher_poultry", "grocery"].includes(profile.role) && (
            <Link href="/dashboard/store/zones" className="shakh-dashboard-card rounded-2xl border border-blue-100 bg-blue-50 p-6 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lg">
              <MapPin className="text-shakh-blue"/>
              <b className="mt-4 block">زۆنەکانی گەیاندنی دوکان</b>
              <p className="mt-1 text-sm leading-6 text-slate-600">ناوچە و کرێی گەیاندنی تایبەت بە دوکانەکەت دیاری بکە.</p>
            </Link>
          )}
          <Link href="/dashboard/profile" className="shakh-dashboard-card rounded-2xl border border-orange-100 bg-orange-50 p-6 shadow-soft">
            <UserRound className="text-shakh-orange"/>
            <b className="mt-4 block">پڕۆفایل و ڕۆڵ</b>
            <p className="mt-1 text-sm text-slate-500">زانیاری کەسی و داواکاری ڕۆڵ</p>
          </Link>
          <Link href="/dashboard/wallet" className="shakh-dashboard-card rounded-2xl bg-white p-6 shadow-soft">
            <Wallet className="text-shakh-orange"/>
            <b className="mt-4 block">جزدان</b>
            <p className="mt-1 text-xl font-black">{balance.toLocaleString("en-US")} د.ع</p>
          </Link>
          <Link href="/dashboard/rewards" className="shakh-dashboard-card rounded-2xl border border-purple-100 bg-gradient-to-br from-purple-50 via-white to-orange-50 p-6 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lg">
            <Gift className="text-purple-700"/>
            <b className="mt-4 block">شێر بکە و خەڵات وەربگرە</b>
            <p className="mt-1 text-sm leading-6 text-slate-500">لینکی تایبەتی دروست بکە، لە TikTok و سۆشیال میدیا شێری بکە و لە کڕینە تەواوبووەکان خەڵات وەربگرە.</p>
          </Link>
          <Link href="/dashboard/orders" className="rounded-2xl bg-white p-6 shadow-soft">
            <Package className="text-shakh-blue"/>
            <b className="mt-4 block">داواکارییەکان</b>
            <p className="mt-1 text-sm text-slate-500">شوێنکەوتن و بەڕێوەبردن</p>
          </Link>
          <Link href="/dashboard/store" className="rounded-2xl bg-white p-6 shadow-soft">
            <Store className="text-shakh-blue"/>
            <b className="mt-4 block">بەشی فرۆشگا</b>
            <p className="mt-1 text-sm text-slate-500">بەپێی ڕۆڵی هەژمارەکەت</p>
          </Link>
          {profile?.role === "captain" && (
            <Link href="/dashboard/deliveries" className="rounded-2xl bg-white p-6 shadow-soft">
              <Truck className="text-shakh-blue"/>
              <b className="mt-4 block">گەیاندنەکان</b>
              <p className="mt-1 text-sm text-slate-500">{roleLabel}</p>
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}
