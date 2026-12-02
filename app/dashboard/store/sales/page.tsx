"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, PackageCheck, ShoppingBag, TrendingUp } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type SalesBucket = {
  bucket_start: string;
  orders_count: number;
  delivered_count: number;
  units_sold: number;
  sales_iqd: number;
  merchant_commission_iqd: number;
};

type MerchantIdentity = { id: string; business_name: string; merchant_type: string };

const periods = [
  { value: "hour", label: "کاتژمێر" },
  { value: "day", label: "ڕۆژ" },
  { value: "week", label: "هەفتە" },
  { value: "month", label: "مانگ" },
  { value: "year", label: "ساڵ" },
] as const;

const formatIQD = (value: number) => Math.round(value || 0).toLocaleString("en-US") + " د.ع";

function formatBucketDate(value: string, period: string) {
  const date = new Date(value);
  const base: Intl.DateTimeFormatOptions = { timeZone: "Asia/Baghdad" };
  if (period === "hour") return date.toLocaleString("ckb-IQ", { ...base, hour: "2-digit", minute: "2-digit" });
  if (period === "year") return date.toLocaleDateString("ckb-IQ", { ...base, year: "numeric" });
  if (period === "month") return date.toLocaleDateString("ckb-IQ", { ...base, month: "long", year: "numeric" });
  if (period === "week") return date.toLocaleDateString("ckb-IQ", { ...base, month: "short", day: "numeric" });
  return date.toLocaleDateString("ckb-IQ", { ...base, month: "short", day: "numeric" });
}

export default function MerchantSalesPage() {
  const [merchant, setMerchant] = useState<MerchantIdentity | null>(null);
  const [period, setPeriod] = useState<string>("day");
  const [buckets, setBuckets] = useState<SalesBucket[]>([]);
  const [loadingIdentity, setLoadingIdentity] = useState(true);
  const [loadingSales, setLoadingSales] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function loadMerchant() {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        window.location.href = "/login";
        return;
      }
      const [profileResult, merchantResult] = await Promise.all([
        supabase.from("profiles").select("role").eq("id", user.id).single(),
        supabase.from("merchant_profiles")
          .select("id,business_name,merchant_type,approval_status")
          .eq("user_id", user.id)
          .eq("approval_status", "approved")
          .maybeSingle(),
      ]);
      if (!active) return;
      const role = profileResult.data?.role;
      const allowedRoles = ["supermarket", "restaurant", "butcher_poultry", "grocery"];
      if (profileResult.error || !merchantResult.data || !allowedRoles.includes(role || "") || merchantResult.data.merchant_type !== role) {
        window.location.href = "/dashboard";
        return;
      }
      setMerchant({
        id: merchantResult.data.id,
        business_name: merchantResult.data.business_name,
        merchant_type: merchantResult.data.merchant_type,
      });
      setLoadingIdentity(false);
    }
    void loadMerchant().catch(() => {
      if (active) {
        setMessage("نەتوانرا زانیاری دوکان باربکرێت.");
        setLoadingIdentity(false);
      }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!merchant) return;
    let active = true;
    setLoadingSales(true);
    setMessage("");
    async function loadSales() {
      try {
        const { data, error } = await createClient().rpc("merchant_sales_chart", { p_period: period });
        if (!active) return;
        if (error) {
          setMessage("نەتوانرا ئاماری فرۆشتن باربکرێت: " + error.message);
          setBuckets([]);
        } else {
          setBuckets((data || []) as SalesBucket[]);
        }
      } catch {
        if (!active) return;
        setMessage("کێشەیەک لە وەرگرتنی ئاماری فرۆشتن ڕوویدا.");
        setBuckets([]);
      } finally {
        if (active) setLoadingSales(false);
      }
    }
    void loadSales();
    return () => { active = false; };
  }, [merchant, period]);

  const totals = useMemo(() => buckets.reduce((sum, item) => ({
    delivered: sum.delivered + Number(item.delivered_count || 0),
    units: sum.units + Number(item.units_sold || 0),
    sales: sum.sales + Number(item.sales_iqd || 0),
    commission: sum.commission + Number(item.merchant_commission_iqd || 0),
  }), { delivered: 0, units: 0, sales: 0, commission: 0 }), [buckets]);

  const maxSales = Math.max(1, ...buckets.map((item) => Number(item.sales_iqd || 0)));
  const chartBuckets = buckets.slice(-48);

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900">
      <div className="mx-auto max-w-6xl">
        <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-bold text-shakh-blue">
          <ArrowRight size={17}/> گەڕانەوە بۆ داشبۆرد
        </Link>
        <header className="mt-6 rounded-3xl bg-gradient-to-l from-[#062b59] to-[#1769aa] p-6 text-white sm:p-8">
          <div className="flex flex-wrap items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10"><TrendingUp size={25}/></span>
            <div>
              <p className="text-sm text-blue-100">ڕاپۆرتی تایبەت بە دوکان</p>
              <h1 className="mt-1 text-2xl font-black sm:text-3xl">{merchant?.business_name || "ئاماری فرۆشتن"}</h1>
            </div>
          </div>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-blue-100">
            تەنها فرۆشتنی ئۆردەرە گەیەنراو و تسویەکراوەکان بۆ ئەم دوکانە پیشان دەدرێت. ماوەی هەڵبژێردراو هەموو ژمارە و هێڵکارییەکان نوێ دەکاتەوە.
          </p>
        </header>

        {message && <p role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{message}</p>}

        {loadingIdentity ? <p className="mt-8 rounded-2xl bg-white p-8 text-center text-slate-500">زانیاری دوکان بار دەکرێت...</p> : (
          <>
            <section className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
              <div>
                <h2 className="font-black">ماوەی ڕاپۆرت</h2>
                <p className="mt-1 text-xs text-slate-500">هەڵبژاردنێک بکە بۆ گۆڕینی ئامارەکان</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {periods.map((item) => (
                  <button key={item.value} type="button" onClick={() => setPeriod(item.value)}
                    aria-pressed={period === item.value}
                    className={"rounded-xl px-4 py-2 text-sm font-bold transition " + (period === item.value ? "bg-shakh-blue text-white shadow-sm" : "bg-slate-100 text-slate-700 hover:bg-blue-50")}>
                    {item.label}
                  </button>
                ))}
              </div>
            </section>

            <section className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <article className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
                <PackageCheck className="text-shakh-blue"/>
                <p className="mt-3 text-sm text-slate-500">ئۆردەری گەیەنراو</p>
                <p className="mt-1 text-2xl font-black tabular-nums">{totals.delivered.toLocaleString("en-US")}</p>
              </article>
              <article className="rounded-2xl border border-orange-100 bg-white p-5 shadow-sm">
                <ShoppingBag className="text-shakh-orange"/>
                <p className="mt-3 text-sm text-slate-500">دانەی فرۆشراو</p>
                <p className="mt-1 text-2xl font-black tabular-nums">{totals.units.toLocaleString("en-US")}</p>
              </article>
              <article className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
                <TrendingUp className="text-emerald-700"/>
                <p className="mt-3 text-sm text-slate-500">کۆی فرۆشتن</p>
                <p className="mt-1 text-2xl font-black tabular-nums">{formatIQD(totals.sales)}</p>
              </article>
              <article className="rounded-2xl border border-violet-100 bg-white p-5 shadow-sm">
                <TrendingUp className="text-violet-700"/>
                <p className="mt-3 text-sm text-slate-500">کۆی کۆمسیۆنی دوکان</p>
                <p className="mt-1 text-2xl font-black tabular-nums">{formatIQD(totals.commission)}</p>
              </article>
            </section>

            <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl font-black">هێڵکاری فرۆشتن</h2>
                  <p className="mt-1 text-sm text-slate-500">بەهای فرۆشتنی گەیەنراوەکان بەپێی کات</p>
                </div>
                {loadingSales && <span className="text-xs font-bold text-shakh-blue">نوێکردنەوە...</span>}
              </div>
              <div className="mt-6 flex h-60 items-end gap-1 overflow-hidden rounded-xl border border-slate-100 bg-slate-50 px-2 pb-2 pt-4 sm:gap-2 sm:px-4">
                {chartBuckets.length === 0 ? (
                  <p className="m-auto text-sm text-slate-400">{loadingSales ? "بارکردنی ئامار..." : "لەو ماوەیەدا فرۆشتنی گەیەنراو نییە."}</p>
                ) : chartBuckets.map((item) => {
                  const height = Math.max(3, Number(item.sales_iqd || 0) / maxSales * 100);
                  return (
                    <div key={item.bucket_start} className="flex h-full min-w-0 flex-1 flex-col justify-end">
                      <div title={formatBucketDate(item.bucket_start, period) + " · " + formatIQD(Number(item.sales_iqd))}
                        className="w-full rounded-t-md bg-gradient-to-t from-[#1769aa] to-[#55a8e6] transition-all"
                        style={{ height: height + "%" }}/>
                    </div>
                  );
                })}
              </div>
              {chartBuckets.length > 0 && <div className="mt-3 flex justify-between gap-2 text-[11px] text-slate-400">
                <span>{formatBucketDate(chartBuckets[0].bucket_start, period)}</span>
                <span>{formatBucketDate(chartBuckets[chartBuckets.length - 1].bucket_start, period)}</span>
              </div>}
            </section>

            <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-xl font-black">وردەکاریی بەشەکانی کات</h2>
              {buckets.length === 0 ? <p className="mt-4 text-sm text-slate-500">هیچ داتایەک لە ماوەی هەڵبژێردراودا نییە.</p> : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[600px] text-sm">
                    <thead><tr className="border-b text-right text-slate-500"><th className="p-3">کات</th><th className="p-3">ئۆردەر</th><th className="p-3">دانە</th><th className="p-3">فرۆشتن</th><th className="p-3">کۆمسیۆن</th></tr></thead>
                    <tbody>{buckets.slice().reverse().map((item) => (
                      <tr key={item.bucket_start} className="border-b last:border-0">
                        <td className="p-3 font-medium">{formatBucketDate(item.bucket_start, period)}</td>
                        <td className="p-3">{Number(item.delivered_count).toLocaleString("en-US")}</td>
                        <td className="p-3">{Number(item.units_sold).toLocaleString("en-US")}</td>
                        <td className="p-3 font-black">{formatIQD(Number(item.sales_iqd))}</td>
                        <td className="p-3">{formatIQD(Number(item.merchant_commission_iqd))}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
