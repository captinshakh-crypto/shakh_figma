"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Activity, ArrowLeft, BadgeCheck, ClipboardList, Gift, Headset,
  MapPin, ShieldCheck, ShoppingBag, Store, Truck, UserRound, Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useShakhLanguage } from "@/lib/i18n";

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
  const { t, direction } = useShakhLanguage();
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
          if (captain?.captain_type === "shakh") setCaptainLabel("shakh");
          else if (captain?.captain_type === "merchant" && captain.merchant_id) {
            const { data: merchant } = await supabase.from("merchant_profiles")
              .select("business_name").eq("id", captain.merchant_id).maybeSingle();
            if (active) setCaptainLabel("store:" + (merchant?.business_name || ""));
          }
        }
      } catch {
        if (active) setError(t("dash.loadError"));
      }
    }
    void load();
    return () => { active = false; };
  }, [t]);

  const roleLabel = profile?.role === "captain" && captainLabel === "shakh" ? t("dash.captainShakh")
    : profile?.role === "captain" && captainLabel.startsWith("store:") ? `${t("dash.captainStore")} ${captainLabel.slice(6)}`
    : profile ? ({ super_admin: t("dash.admin"), admin: t("dash.adminRole"), captain: t("dash.captain"), customer: t("dash.customer"), supermarket: t("dash.supermarket"), restaurant: t("dash.restaurant"), butcher_poultry: t("dash.butcher"), grocery: t("dash.grocery") }[profile.role] || profile.role) : t("dash.loading");
  const role = profile?.role || "customer";
  const isMerchant = ["supermarket", "restaurant", "butcher_poultry", "grocery"].includes(role);
  const mainHref = role === "super_admin" || role === "admin"
    ? "/dashboard/admin"
    : role === "captain" ? "/dashboard/deliveries"
    : isMerchant ? "/dashboard/store"
    : "/dashboard/orders";
  const mainAction = role === "super_admin" || role === "admin"
    ? t("dash.goAdmin")
    : role === "captain" ? t("dash.deliveries")
    : isMerchant ? t("dash.managePosts")
    : t("dash.trackOrders");

  return (
    <main className="shakh-route-dashboard-home shakh-dashboard-overview min-h-screen" dir={direction}>
      <div className="shakh-overview-shell">
        <header className="shakh-overview-heading">
          <div className="shakh-overview-heading-copy">
            <span className="shakh-overview-eyebrow"><Activity size={14}/> {t("dash.panel")}</span>
            <h1>{t("dash.welcome")}, <strong>{profile?.full_name || t("dash.user")}</strong></h1>
            <p>{t("dash.intro")}</p>
          </div>
          <div className="shakh-overview-heading-actions">
            <span className="shakh-overview-role"><span />{roleLabel}</span>
            <Link href="/support" className="shakh-overview-help"><Headset size={16}/> {t("dash.support")}</Link>
          </div>
        </header>

        <section className="shakh-overview-hero">
          <div className="shakh-overview-hero-copy">
            <span className="shakh-overview-hero-kicker"><BadgeCheck size={14}/> SHAKH WORKSPACE</span>
            <h2>{role === "super_admin" ? t("dash.adminHero") : t("dash.userHero")}</h2>
            <p>{role === "super_admin"
              ? t("dash.adminDesc")
              : t("dash.userDesc")}</p>
            <div className="shakh-overview-hero-actions">
              <Link href={mainHref} className="shakh-overview-primary-action">{mainAction}<ArrowLeft size={17}/></Link>
              <Link href="/shop" className="shakh-overview-secondary-action"><ShoppingBag size={16}/> {t("dash.market")}</Link>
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
              <b>{t("dash.walletWarning")}</b>
              <p>{t("dash.walletDesc")} {balance.toLocaleString("en-US")} د.ع.</p>
            </div>
            <Link href="/dashboard/wallet">{t("dash.topup")} <ArrowLeft size={15}/></Link>
          </div>
        )}

        <section className="shakh-overview-section">
          <div className="shakh-overview-section-heading">
            <div><span>SHORTCUTS</span><h2>{t("dash.shortcuts")}</h2></div>
            <p>{t("dash.shortcutDesc")}</p>
          </div>

          <div className="shakh-overview-grid">
            {(role === "super_admin" || role === "admin") && (
              <Link href="/dashboard/admin" className="shakh-overview-card shakh-overview-card-orange">
                <span className="shakh-overview-card-icon"><ShieldCheck size={23}/></span>
                <span className="shakh-overview-card-copy"><b>{t("dash.system")}</b><small>{t("dash.systemDesc")}</small></span>
                <ArrowLeft className="shakh-overview-card-arrow" size={18}/>
              </Link>
            )}
            {(role === "super_admin" || isMerchant) && (
              <Link href="/dashboard/store" className="shakh-overview-card shakh-overview-card-blue">
                <span className="shakh-overview-card-icon"><Store size={23}/></span>
                <span className="shakh-overview-card-copy"><b>{role === "super_admin" ? "{t("dash.shakhStorePosts")}" : "{t("dash.posts")}"}</b><small>{t("dash.productsDesc")}</small></span>
                <ArrowLeft className="shakh-overview-card-arrow" size={18}/>
              </Link>
            )}
            <Link href="/dashboard/orders" className="shakh-overview-card">
              <span className="shakh-overview-card-icon"><ClipboardList size={23}/></span>
              <span className="shakh-overview-card-copy"><b>{role === "customer" ? "{t("dash.myOrders")}" : "{t("dash.manageOrders")}"}</b><small>{t("dash.orderDesc")}</small></span>
              <ArrowLeft className="shakh-overview-card-arrow" size={18}/>
            </Link>
            {role === "captain" && (
              <Link href="/dashboard/deliveries" className="shakh-overview-card shakh-overview-card-orange">
                <span className="shakh-overview-card-icon"><Truck size={23}/></span>
                <span className="shakh-overview-card-copy"><b>{t("dash.delivery")}</b><small>{roleLabel} · ئۆردەرە چالاکەکان</small></span>
                <ArrowLeft className="shakh-overview-card-arrow" size={18}/>
              </Link>
            )}
            {isMerchant && (
              <Link href="/dashboard/store/zones" className="shakh-overview-card">
                <span className="shakh-overview-card-icon"><MapPin size={23}/></span>
                <span className="shakh-overview-card-copy"><b>{t("dash.zones")}</b><small>{t("dash.zonesDesc")}</small></span>
                <ArrowLeft className="shakh-overview-card-arrow" size={18}/>
              </Link>
            )}
            <Link href="/dashboard/wallet" className="shakh-overview-card shakh-overview-card-wallet">
              <span className="shakh-overview-card-icon"><Wallet size={23}/></span>
              <span className="shakh-overview-card-copy"><b>{t("dash.wallet")}</b><small>{balance.toLocaleString("en-US")} د.ع · {t("dash.currentBalance")}</small></span>
              <ArrowLeft className="shakh-overview-card-arrow" size={18}/>
            </Link>
            <Link href="/dashboard/profile" className="shakh-overview-card">
              <span className="shakh-overview-card-icon"><UserRound size={23}/></span>
              <span className="shakh-overview-card-copy"><b>{t("dash.profile")}</b><small>{t("dash.profileDesc")}</small></span>
              <ArrowLeft className="shakh-overview-card-arrow" size={18}/>
            </Link>
            <Link href="/dashboard/rewards" className="shakh-overview-card">
              <span className="shakh-overview-card-icon"><Gift size={23}/></span>
              <span className="shakh-overview-card-copy"><b>{t("dash.rewards")}</b><small>{t("dash.rewardsDesc")}</small></span>
              <ArrowLeft className="shakh-overview-card-arrow" size={18}/>
            </Link>
            <Link href="/shop" className="shakh-overview-card">
              <span className="shakh-overview-card-icon"><ShoppingBag size={23}/></span>
              <span className="shakh-overview-card-copy"><b>{t("dash.marketplace")}</b><small>{t("dash.marketDesc")}</small></span>
              <ArrowLeft className="shakh-overview-card-arrow" size={18}/>
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
