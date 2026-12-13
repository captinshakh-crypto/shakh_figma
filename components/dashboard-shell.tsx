"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Activity,
  Bike,
  Boxes,
  ClipboardList,
  Gift,
  Headset,
  Home,
  LayoutDashboard,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  PackageCheck,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tags,
  Truck,
  UserRound,
  Users,
  Wallet,
  X,
} from "lucide-react";
import ShakhBrand from "@/components/shakh-brand";
import { createClient } from "@/lib/supabase/client";

type DashboardItem = {
  href: string;
  label: string;
  Icon: LucideIcon;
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

export default function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [role, setRole] = useState("customer");
  const [fullName, setFullName] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadAccount() {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const [roleResult, profileResult] = await Promise.all([
          supabase.rpc("current_app_role"),
          supabase.from("profiles").select("full_name,role").eq("id", user.id).maybeSingle(),
        ]);
        if (!active) return;
        setRole((typeof roleResult.data === "string" ? roleResult.data : null) || profileResult.data?.role || "customer");
        setFullName(profileResult.data?.full_name || "");
      } catch {
        // The page-level authorization remains the source of truth if profile loading fails.
      }
    }
    void loadAccount();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [mobileOpen]);

  const primaryItems: DashboardItem[] = [
    { href: "/dashboard", label: "داشبۆرد", Icon: LayoutDashboard },
    ...(role === "super_admin" ? [
      { href: "/dashboard/admin", label: "پوختەی سوپەر ئەدمین", Icon: ShieldCheck },
    ] : []),
  ];

  const managementItems: DashboardItem[] = useMemo(() => {
    if (role === "super_admin") {
      return [
        { href: "/dashboard/store", label: "شاخ ستۆر و بەرهەمەکان", Icon: Store },
        { href: "/dashboard/admin/products", label: "پۆست و کاڵاکان", Icon: Boxes },
        { href: "/dashboard/admin/reward-tickets", label: "پرێنتی تیڕۆپشکی خەڵات", Icon: Gift },
        { href: "/dashboard/admin/advertisements", label: "ڕیکلامی Hero", Icon: Megaphone },
        { href: "/dashboard/admin/system-ops", label: "چاودێری و چارەسەری خۆکار", Icon: Activity },
        { href: "/dashboard/admin/categories", label: "کاتەگۆرییەکان", Icon: Tags },
        { href: "/dashboard/admin/orders", label: "ئۆردەرەکانی شاخ ستۆر", Icon: PackageCheck },
        { href: "/dashboard/orders", label: "هەموو داواکارییەکان", Icon: ClipboardList },
        { href: "/dashboard/admin/captains", label: "کاپتنەکان", Icon: Bike },
        { href: "/dashboard/admin/captain-applications", label: "داواکارییەکانی کاپتن", Icon: Truck },
        { href: "/dashboard/admin/users", label: "بەکارهێنەران و ڕۆڵەکان", Icon: Users },
        { href: "/dashboard/admin/zones", label: "زۆنەکانی گەیاندن", Icon: MapPin },
      ];
    }
    if (["supermarket", "restaurant", "butcher_poultry", "grocery"].includes(role)) {
      return [
        { href: "/dashboard/store", label: "پۆست و کاڵاکان", Icon: Store },
        { href: "/dashboard/orders", label: "داواکارییەکان", Icon: ClipboardList },
        { href: "/dashboard/store/zones", label: "زۆنی گەیاندن", Icon: MapPin },
      ];
    }
    if (role === "captain") {
      return [
        { href: "/dashboard/deliveries", label: "گەیاندنەکان", Icon: Truck },
        { href: "/dashboard/orders", label: "مێژووی داواکارییەکان", Icon: ClipboardList },
      ];
    }
    return [
      { href: "/dashboard/orders", label: "داواکارییەکانم", Icon: ClipboardList },
    ];
  }, [role]);

  const accountItems: DashboardItem[] = [
    { href: "/dashboard/wallet", label: "جزدان و مامەڵەکان", Icon: Wallet },
    { href: "/dashboard/rewards", label: "شێر و خەڵات", Icon: Gift },
    { href: "/dashboard/profile", label: "پڕۆفایل و هەژمار", Icon: UserRound },
  ];

  const allItems = [...primaryItems, ...managementItems, ...accountItems];
  const activeItem = allItems
    .filter((item) => pathname === item.href || pathname.startsWith(item.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const activeHref = activeItem?.href;
  const pageTitle = activeItem?.label || "داشبۆردی شاخ";

  async function logout() {
    await createClient().auth.signOut();
    setMobileOpen(false);
    router.push("/");
    router.refresh();
  }

  function renderGroup(title: string, items: DashboardItem[]) {
    if (!items.length) return null;
    return (
      <section className="shakh-dashboard-nav-group" aria-label={title}>
        <p className="shakh-dashboard-nav-heading">{title}</p>
        <nav className="shakh-dashboard-nav-list">
          {items.map(({ href, label, Icon }) => {
            const active = activeHref === href;
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setMobileOpen(false)}
                aria-current={active ? "page" : undefined}
                className={"shakh-dashboard-nav-link" + (active ? " is-active" : "")}
              >
                <span className="shakh-dashboard-nav-icon"><Icon size={18} strokeWidth={active ? 2.5 : 2} /></span>
                <span className="min-w-0 flex-1">{label}</span>
                {active && <span className="shakh-dashboard-nav-indicator" aria-hidden="true" />}
              </Link>
            );
          })}
        </nav>
      </section>
    );
  }

  return (
    <div className={"shakh-dashboard-shell shakh-dashboard-role-" + role} data-role={role} dir="rtl">
      <button
        type="button"
        aria-label="داخستنی مینۆ"
        aria-hidden={!mobileOpen}
        tabIndex={mobileOpen ? 0 : -1}
        className={"shakh-dashboard-backdrop" + (mobileOpen ? " is-open" : "")}
        onClick={() => setMobileOpen(false)}
      />

      <aside className={"shakh-dashboard-sidebar" + (mobileOpen ? " is-open" : "")} aria-label="مینۆی داشبۆرد">
        <div className="shakh-dashboard-brand">
          <Link href="/" aria-label="گەڕانەوە بۆ لاپەڕەی سەرەکی شاخ" onClick={() => setMobileOpen(false)} className="inline-flex min-w-0 items-center rounded-xl transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300">
            <ShakhBrand size="sm" />
          </Link>
          <button
            type="button"
            className="shakh-dashboard-close"
            aria-label="داخستنی مینۆ"
            onClick={() => setMobileOpen(false)}
          >
            <X size={20} />
          </button>
        </div>

        <div className="shakh-dashboard-account">
          <span className="shakh-dashboard-account-mark"><UserRound size={19} /></span>
          <span className="min-w-0 flex-1">
            <b className="block truncate text-sm">{fullName || "بەخێربێیت"}</b>
            <span className="mt-1 block text-[11px] text-blue-100">{roleLabels[role] || "بەکارهێنەر"}</span>
          </span>
        </div>

        <div className="shakh-dashboard-nav-scroll">
          {renderGroup("سەرەکی", primaryItems)}
          {renderGroup(role === "super_admin" ? "بەڕێوەبردنی سیستەم" : "کار و خزمەتگوزاری", managementItems)}
          {renderGroup("هەژمار و دارایی", accountItems)}
        </div>

        <div className="shakh-dashboard-sidebar-footer">
          <Link href="/" onClick={() => setMobileOpen(false)} className="shakh-dashboard-support-link">
            <Home size={18} />
            <span>گەڕانەوە بۆ سەرەکی شاخ</span>
          </Link>
          <Link href="/support" onClick={() => setMobileOpen(false)} className="shakh-dashboard-support-link">
            <Headset size={18} />
            <span>پشتگیری و یارمەتی</span>
          </Link>
          <button type="button" onClick={() => void logout()} className="shakh-dashboard-logout">
            <LogOut size={18} />
            <span>دەرچوون لە هەژمار</span>
          </button>
          <span className="shakh-dashboard-version">SHAKH STORE · DASHBOARD</span>
        </div>
      </aside>

      <div className="shakh-dashboard-main">
        <header className="shakh-dashboard-commandbar">
          <div className="shakh-dashboard-commandbar__identity">
            <Link href="/" aria-label="گەڕانەوە بۆ شاخ" className="shakh-dashboard-commandbar__brand">
              <ShakhBrand size="sm" />
            </Link>
            <span className="shakh-dashboard-commandbar__separator" aria-hidden="true" />
            <div className="shakh-dashboard-commandbar__heading" dir="rtl">
              <span>پانێڵی بەڕێوەبردن</span>
              <strong>{pageTitle}</strong>
            </div>
          </div>
          <div className="shakh-dashboard-commandbar__actions">
            <span className="shakh-dashboard-commandbar__role">{roleLabels[role] || "بەکارهێنەر"}</span>
            <Link href="/shop" className="shakh-dashboard-commandbar__link"><ShoppingBag size={17}/><span>بازاڕ</span></Link>
            <Link href="/support" className="shakh-dashboard-commandbar__link"><Headset size={17}/><span>یارمەتی</span></Link>
            <button type="button" className="shakh-dashboard-menu-button" aria-label="کردنەوەی مینۆی داشبۆرد" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}>
              <Menu size={21} /><span>مینۆ</span>
            </button>
          </div>
        </header>
          <div className="shakh-dashboard-topbar-brand">
            <Link href="/" aria-label="گەڕانەوە بۆ لاپەڕەی سەرەکی شاخ" className="min-w-0 rounded-lg transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300">
              <ShakhBrand size="sm" />
            </Link>
            <span className="shakh-dashboard-topbar-divider" aria-hidden="true"/>
            <div className="shakh-dashboard-topbar-title" dir="rtl">
              <span>پانێڵی بەڕێوەبردن</span>
              <b>{pageTitle}</b>
            </div>
          </div>
          <div className="shakh-dashboard-topbar-actions">
            <span className="shakh-dashboard-role-pill">{roleLabels[role] || "بەکارهێنەر"}</span>
            <Link href="/shop" className="shakh-dashboard-topbar-link">
              <ShoppingBag size={17}/>
              <span>بازاڕ</span>
            </Link>
            <Link href="/support" className="shakh-dashboard-topbar-link">
              <Headset size={17}/>
              <span>یارمەتی</span>
            </Link>
            <button
              type="button"
              className="shakh-dashboard-menu-button"
              aria-label="کردنەوەی مینۆی داشبۆرد"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={21} />
              <span>مینۆ</span>
            </button>
          </div>
        </header>
        <div className="shakh-dashboard-page">{children}</div>
      </div>
    </div>
  );
}
