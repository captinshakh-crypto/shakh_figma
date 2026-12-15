"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Activity, Bike, CalendarDays, FileSpreadsheet, FileText, RefreshCw, Store,
  Wallet, X, History, ShieldCheck
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useShakhLanguage } from "@/lib/i18n";

type SubscriptionPlan = {
  id: string;
  member_kind: "merchant" | "captain";
  role_key: string;
  label: string;
  monthly_fee_iqd: number;
  is_active: boolean;
  updated_at: string;
};

type SubscriptionInvoice = {
  invoice_id: string;
  user_id: string;
  member_kind: "merchant" | "captain";
  role_key: string;
  display_name: string;
  period_start: string;
  amount_iqd: number;
  paid_iqd: number;
  refunded_iqd: number;
  balance_iqd: number;
  due_on: string;
  status: "paid" | "partial" | "unpaid" | "overdue" | "waived" | "cancelled";
};

type SubscriptionTransaction = {
  transaction_id: string;
  invoice_id: string;
  user_id: string;
  display_name: string;
  member_kind: "merchant" | "captain";
  transaction_type: "payment" | "refund";
  amount_iqd: number;
  payment_method: string;
  note: string | null;
  created_at: string;
  created_by_name: string | null;
};

type TrendPoint = {
  day: string;
  entity_kind: "merchant" | "captain";
  entity_id: string;
  entity_label: string;
  value_iqd: number;
};

type ReconciliationRow = {
  category: string;
  label: string;
  wallet_debits_iqd: number;
  platform_ledger_iqd: number;
  refunds_iqd: number;
  difference_iqd: number;
  transactions_count: number;
};

type PlanChange = {
  id: string;
  plan_id: string;
  previous_fee_iqd: number;
  new_fee_iqd: number;
  changed_at: string;
};

const merchantLabels: Record<string, string> = {
  supermarket: "سوپەرمارکێت",
  restaurant: "چێشتخانە",
  butcher_poultry: "گۆشت و سپیاتی",
  grocery: "بەقالی",
};
const captainLabels: Record<string, string> = {
  shakh: "کاپتنی شاخ",
  merchant: "کاپتنی تایبەت بە دوکان",
};
const paymentLabels: Record<string, string> = {
  cash: "کاش",
  fib: "FIB",
  fastpay: "FastPay",
  bank_transfer: "گواستنەوەی بانکی",
  other: "جۆری تر",
};
const metricLabels: Record<string, string> = {
  sales: "کۆی فرۆشتنی دوکان",
  delivery_fees: "کۆی کرێی گەیاندن",
  orders: "ژمارەی ئۆردەر",
  commission: "کۆمسیۆنی دوکان و کاپتن",
  subscription_paid: "ئابونەی وەرگیراو",
  subscription_refunded: "ئابونەی گەڕێندراو",
  commission_refunded: "گەڕاندنەوەی کۆمسیۆن",
};
const chartColors = ["#E87932", "#2563EB", "#159567", "#9333EA", "#D97706", "#0891B2", "#DB2777", "#475569", "#65A30D", "#7C3AED"];

function getBaghdadMonth() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Baghdad",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value ?? "2026";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

function monthStart(month: string) {
  return `${month}-01`;
}

function formatIQD(value: number) {
  return `${Math.round(Number(value) || 0).toLocaleString("en-US")} د.ع`;
}

function formatDate(value: string, locale: string = "ckb") {
  return new Intl.DateTimeFormat(locale === "ckb" ? "ckb-IQ" : locale === "ar" ? "ar-IQ" : "en-US", {
    dateStyle: "medium",
    timeZone: "Asia/Baghdad",
  }).format(new Date(value));
}

function statusLabel(status: string, t: (key: string) => string) {
  const key = `adminFinance.status.${status}`;
  const value = t(key);
  return value === key ? status : value;
}

function statusClass(status: string) {
  if (status === "paid") return "bg-green-50 text-green-700";
  if (status === "overdue") return "bg-red-50 text-red-700";
  if (status === "partial") return "bg-amber-50 text-amber-800";
  if (status === "waived" || status === "cancelled") return "bg-slate-100 text-slate-500";
  return "bg-blue-50 text-blue-700";
}

export default function AdminFinancePage() {
  const { t, direction, locale } = useShakhLanguage();
  const localizedMetricLabels = Object.fromEntries(Object.keys(metricLabels).map((key) => [key, t(`adminFinance.metric.${key}`)])) as Record<string, string>;
  const paymentText = (value: string) => { const key = `adminFinance.payment.${value}`; const translated = t(key); return translated === key ? paymentLabels[value] || value : translated; };
  const merchantText = (value: string) => { const key = `adminFinance.role.${value}`; const translated = t(key); return translated === key ? merchantLabels[value] || value : translated; };
  const captainText = (value: string) => { const key = `adminFinance.role.${value}`; const translated = t(key); return translated === key ? captainLabels[value] || value : translated; };
  // Cast only this page's newly introduced database API until the generated
  // Supabase types are refreshed by the next schema type-generation step.
  const db = createClient();

  const [month, setMonth] = useState(getBaghdadMonth);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [invoices, setInvoices] = useState<SubscriptionInvoice[]>([]);
  const [transactions, setTransactions] = useState<SubscriptionTransaction[]>([]);
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [previousTrend, setPreviousTrend] = useState<TrendPoint[]>([]);
  const [reconciliation, setReconciliation] = useState<ReconciliationRow[]>([]);
  const [planChanges, setPlanChanges] = useState<PlanChange[]>([]);
  const [metric, setMetric] = useState("sales");
  const [entityFilter, setEntityFilter] = useState("all");
  const [selectedInvoice, setSelectedInvoice] = useState<SubscriptionInvoice | null>(null);
  const [transactionType, setTransactionType] = useState<"payment" | "refund">("payment");
  const [transactionAmount, setTransactionAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [transactionNote, setTransactionNote] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    const { data: { user }, error: userError } = await db.auth.getUser();
    if (userError || !user) {
      window.location.href = "/login";
      return;
    }

    const { data: profile, error: profileError } = await db
      .from("profiles")
      .select("role,is_active")
      .eq("id", user.id)
      .single();

    if (profileError || profile?.role !== "super_admin" || profile?.is_active !== true) {
      window.location.href = "/dashboard";
      return;
    }

    const start = monthStart(month);
    const [yearNumber, monthNumber] = month.split("-").map(Number);
    const previousDate = new Date(Date.UTC(yearNumber, monthNumber - 2, 1));
    const previousMonth = `${previousDate.getUTCFullYear()}-${String(previousDate.getUTCMonth() + 1).padStart(2, "0")}`;
    const [planResult, invoiceResult, transactionResult, trendResult, previousTrendResult, reconResult, changeResult] =
      await Promise.all([
        db.from("subscription_plans").select("*").order("member_kind").order("role_key"),
        db.rpc("admin_subscription_report", { p_period_start: start }),
        db.rpc("admin_subscription_transaction_report", { p_period_start: start }),
        db.rpc("admin_finance_market_trend", {
          p_period_start: start,
          p_metric: metric,
          p_entity_kind: entityFilter,
        }),
        db.rpc("admin_finance_market_trend", {
          p_period_start: monthStart(previousMonth),
          p_metric: metric,
          p_entity_kind: entityFilter,
        }),
        db.rpc("admin_finance_reconciliation", { p_period_start: start }),
        db.from("subscription_plan_changes")
          .select("id,plan_id,previous_fee_iqd,new_fee_iqd,changed_at")
          .order("changed_at", { ascending: false })
          .limit(12),
      ]);

    const errors = [
      planResult.error,
      invoiceResult.error,
      transactionResult.error,
      trendResult.error,
      previousTrendResult.error,
      reconResult.error,
      changeResult.error,
    ].filter(Boolean);

    if (errors.length) {
      setMessage(t("adminFinance.reportLoadWarning") + errors.map((error: any) => error.message).join(" · "));
    } else {
      setPlans((planResult.data || []) as SubscriptionPlan[]);
      setInvoices((invoiceResult.data || []) as SubscriptionInvoice[]);
      setTransactions((transactionResult.data || []) as SubscriptionTransaction[]);
      setTrend((trendResult.data || []) as TrendPoint[]);
      setPreviousTrend((previousTrendResult.data || []) as TrendPoint[]);
      setReconciliation((reconResult.data || []) as ReconciliationRow[]);
      setPlanChanges((changeResult.data || []) as PlanChange[]);
    }
    setLoading(false);
  }

  useEffect(() => {
    void load().catch((error) => {
      setMessage(error instanceof Error ? error.message : t("adminFinance.loadError"));
      setLoading(false);
    });
    // The report intentionally reloads when month, metric, or entity filter changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, metric, entityFilter]);

  const subscriptionTotals = useMemo(() => {
    return invoices.reduce((totals, invoice) => {
      const group = invoice.member_kind === "merchant" ? totals.merchants : totals.captains;
      group.invoiced += Number(invoice.amount_iqd);
      group.paid += Number(invoice.paid_iqd);
      group.refunded += Number(invoice.refunded_iqd);
      group.balance += Number(invoice.balance_iqd);
      group.count += 1;
      if (invoice.status === "overdue") group.overdue += 1;
      return totals;
    }, {
      merchants: { invoiced: 0, paid: 0, refunded: 0, balance: 0, count: 0, overdue: 0 },
      captains: { invoiced: 0, paid: 0, refunded: 0, balance: 0, count: 0, overdue: 0 },
    });
  }, [invoices]);

  const commissionRevenue = reconciliation
    .filter((row) => row.category === "merchant_commission" || row.category === "captain_commission")
    .reduce((sum, row) => sum + Math.max(0, Number(row.platform_ledger_iqd) - Number(row.refunds_iqd)), 0);
  const subscriptionRevenue = invoices.reduce(
    (sum, invoice) => sum + Number(invoice.paid_iqd) - Number(invoice.refunded_iqd), 0
  );
  const netRevenue = commissionRevenue + subscriptionRevenue;
  const overdueCount = invoices.filter((invoice) => invoice.status === "overdue").length;
  const unpaidCount = invoices.filter((invoice) => invoice.status === "unpaid" || invoice.status === "partial").length;

  const currentMarketTotal = trend.reduce((sum, point) => sum + Number(point.value_iqd || 0), 0);
  const previousMarketTotal = previousTrend.reduce((sum, point) => sum + Number(point.value_iqd || 0), 0);
  const marketChangePercent = previousMarketTotal > 0
    ? ((currentMarketTotal - previousMarketTotal) / previousMarketTotal) * 100
    : null;
  const formatMetricValue = (value: number) => metric === "orders"
    ? Number(value).toLocaleString("en-US")
    : formatIQD(value);

  const chartSeries = useMemo(() => {
    const groups = new Map<string, { label: string; kind: string; values: Map<string, number>; total: number }>();
    for (const point of trend) {
      const key = point.entity_id;
      const group = groups.get(key) || {
        label: point.entity_label,
        kind: point.entity_kind,
        values: new Map<string, number>(),
        total: 0,
      };
      group.values.set(point.day, Number(point.value_iqd) || 0);
      group.total += Number(point.value_iqd) || 0;
      groups.set(key, group);
    }
    return [...groups.entries()]
      .map(([id, value]) => ({ id, ...value }))
      .sort((a, b) => b.total - a.total);
  }, [trend]);

  const daysInMonth = useMemo(() => {
    const [year, monthNumber] = month.split("-").map(Number);
    return new Date(year, monthNumber, 0).getDate();
  }, [month]);

  const chartMax = Math.max(
    1,
    ...chartSeries.flatMap((series) => [...series.values.values()])
  );

  const chartMetricValue = (series: (typeof chartSeries)[number], day: number) => {
    const key = `${month}-${String(day).padStart(2, "0")}`;
    return series.values.get(key) || 0;
  };

  const chartPath = (series: (typeof chartSeries)[number]) => {
    const points = Array.from({ length: daysInMonth }, (_, index) => {
      const day = index + 1;
      const x = 8 + (day - 1) * (304 / Math.max(1, daysInMonth - 1));
      const y = 94 - (chartMetricValue(series, day) / chartMax) * 82;
      return `${x},${y}`;
    });
    return points.map((point, index) => `${index === 0 ? "M" : "L"} ${point}`).join(" ");
  };

  async function savePlan(plan: SubscriptionPlan) {
    setBusy(true);
    const { error } = await db.rpc("admin_set_subscription_plan", {
      p_member_kind: plan.member_kind,
      p_role_key: plan.role_key,
      p_monthly_fee_iqd: Number(plan.monthly_fee_iqd),
    });
    setMessage(error ? error.message : t("adminFinance.planSaved"));
    setBusy(false);
    if (!error) await load();
  }

  async function generateInvoices() {
    setBusy(true);
    const { data, error } = await db.rpc("admin_generate_monthly_subscription_invoices", {
      p_period_start: monthStart(month),
    });
    if (error) {
      setMessage(t("adminFinance.invoiceGenerateError") + error.message);
    } else {
      setMessage(`${Number(data || 0).toLocaleString("en-US")}${t("adminFinance.invoicesGenerated")}`);
      await load();
    }
    setBusy(false);
  }

  function openTransaction(invoice: SubscriptionInvoice, type: "payment" | "refund") {
    setSelectedInvoice(invoice);
    setTransactionType(type);
    const available = type === "payment"
      ? Number(invoice.balance_iqd)
      : Math.max(0, Number(invoice.paid_iqd) - Number(invoice.refunded_iqd));
    setTransactionAmount(String(available));
    setPaymentMethod("cash");
    setTransactionNote("");
  }

  async function saveTransaction() {
    if (!selectedInvoice) return;
    setBusy(true);
    const { error } = await db.rpc("admin_record_subscription_transaction", {
      p_invoice_id: selectedInvoice.invoice_id,
      p_transaction_type: transactionType,
      p_amount_iqd: Math.round(Number(transactionAmount)),
      p_payment_method: paymentMethod,
      p_note: transactionNote.trim() || undefined,
    });
    if (error) {
      setMessage(t("adminFinance.transactionError") + error.message);
    } else {
      setMessage(transactionType === "payment"
        ? "پارەدانی ئابونە بە سەرکەوتوویی تۆمار کرا."
        : "گەڕاندنەوەی پارە بە سەرکەوتوویی تۆمار کرا.");
      setSelectedInvoice(null);
      await load();
    }
    setBusy(false);
  }

  function exportCsv() {
    const rows: (string | number)[][] = [
      [t("adminFinance.csvTitle"), month],
      [],
      [t("adminFinance.memberName"), t("adminFinance.type"), t("adminFinance.invoiceAmount"), t("adminFinance.paid"), t("adminFinance.refunded"), t("adminFinance.balance"), t("adminFinance.dueDate"), t("adminFinance.status")],
      ...invoices.map((invoice) => [
        invoice.display_name,
        invoice.member_kind === "merchant" ? t("adminFinance.planMerchant") : t("adminFinance.planCaptain"),
        invoice.amount_iqd,
        invoice.paid_iqd,
        invoice.refunded_iqd,
        invoice.balance_iqd,
        invoice.due_on,
        statusLabel(invoice.status, t),
      ]),
      [],
      [t("adminFinance.invoiceHistory")],
      [t("adminFinance.name"), t("adminFinance.transactionType"), t("adminFinance.amount"), t("adminFinance.paymentMethod"), t("adminFinance.date"), t("adminFinance.note")],
      ...transactions.map((item) => [
        item.display_name,
        item.transaction_type === "payment" ? t("adminFinance.transactionPayment") : t("adminFinance.transactionRefund"),
        item.amount_iqd,
        paymentText(item.payment_method),
        item.created_at,
        item.note || "",
      ]),
    ];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `shakh-finance-${month}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main dir={direction} className="min-h-screen bg-slate-50 px-3 py-6 sm:px-5 sm:py-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/dashboard/admin" className="text-sm font-bold text-shakh-blue">← {t("adminFinance.back")}</Link>
            <h1 className="mt-3 text-2xl font-black text-slate-900 sm:text-3xl">{t("adminFinance.title")}</h1>
            <p className="mt-1 text-sm text-slate-500">{t("adminFinance.subtitle")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
              <CalendarDays size={17} className="text-slate-500"/>
              <span className="text-xs font-bold text-slate-600">{t("adminFinance.month")}</span>
              <input aria-label={t("adminFinance.monthAria")} type="month" value={month} onChange={(event) => setMonth(event.target.value)} className="min-w-0 bg-transparent text-sm font-bold outline-none"/>
            </label>
            <button type="button" onClick={() => void load()} disabled={loading || busy} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-700 disabled:opacity-50">
              <RefreshCw size={16}/> {t("adminFinance.refresh")}
            </button>
          </div>
        </div>

        {message && (
          <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-900">
            <span>{message}</span>
            <button type="button" onClick={() => setMessage("")} aria-label={t("adminFinance.close")}><X size={17}/></button>
          </div>
        )}

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-orange-100 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between"><span className="text-sm font-bold text-slate-500">{t("adminFinance.merchantSubscriptions")}</span><Store className="text-orange-500" size={20}/></div>
            <p className="mt-3 text-2xl font-black text-orange-600">{formatIQD(subscriptionTotals.merchants.paid - subscriptionTotals.merchants.refunded)}</p>
            <p className="mt-1 text-xs text-slate-500">{t("adminFinance.collected")} {formatIQD(subscriptionTotals.merchants.paid)} · {t("adminFinance.remaining")} {formatIQD(subscriptionTotals.merchants.balance)}</p>
          </div>
          <div className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between"><span className="text-sm font-bold text-slate-500">{t("adminFinance.captainSubscriptions")}</span><Bike className="text-blue-600" size={20}/></div>
            <p className="mt-3 text-2xl font-black text-blue-700">{formatIQD(subscriptionTotals.captains.paid - subscriptionTotals.captains.refunded)}</p>
            <p className="mt-1 text-xs text-slate-500">{t("adminFinance.collected")} {formatIQD(subscriptionTotals.captains.paid)} · {t("adminFinance.remaining")} {formatIQD(subscriptionTotals.captains.balance)}</p>
          </div>
          <div className="rounded-2xl border border-violet-100 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between"><span className="text-sm font-bold text-slate-500">{t("adminFinance.shakhCommission")}</span><Activity className="text-violet-600" size={20}/></div>
            <p className="mt-3 text-2xl font-black text-violet-700">{formatIQD(commissionRevenue)}</p>
            <p className="mt-1 text-xs text-slate-500">{t("adminFinance.platformRevenueBasis")}</p>
          </div>
          <div className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between"><span className="text-sm font-bold text-slate-500">{t("adminFinance.netRevenue")}</span><Wallet className="text-emerald-600" size={20}/></div>
            <p className="mt-3 text-2xl font-black text-emerald-700">{formatIQD(netRevenue)}</p>
            <p className="mt-1 text-xs text-slate-500">{t("adminFinance.netFormula")}</p>
          </div>
        </section>

        <section className="grid gap-3 lg:grid-cols-2">
          <div className="rounded-2xl border border-orange-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-black text-slate-900">{t("adminFinance.merchantSubscriptions")}</h2>
              <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-orange-700">{subscriptionTotals.merchants.count} {t("adminFinance.invoiceCount")}</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">{t("adminFinance.invoiced")}</p><b className="mt-1 block text-lg">{formatIQD(subscriptionTotals.merchants.invoiced)}</b></div>
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">{t("adminFinance.refundAmount")}</p><b className="mt-1 block text-lg">{formatIQD(subscriptionTotals.merchants.refunded)}</b></div>
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">{t("adminFinance.received")}</p><b className="mt-1 block text-lg text-green-700">{formatIQD(subscriptionTotals.merchants.paid)}</b></div>
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">{t("adminFinance.toCollect")}</p><b className="mt-1 block text-lg text-red-700">{formatIQD(subscriptionTotals.merchants.balance)}</b></div>
            </div>
            <p className="mt-3 text-xs text-slate-500">{t("adminFinance.merchantInvoiceNote")}</p>
          </div>
          <div className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-black text-slate-900">{t("adminFinance.captainSubscriptions")}</h2>
              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">{subscriptionTotals.captains.count} {t("adminFinance.invoiceCount")}</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">{t("adminFinance.invoiced")}</p><b className="mt-1 block text-lg">{formatIQD(subscriptionTotals.captains.invoiced)}</b></div>
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">{t("adminFinance.refundAmount")}</p><b className="mt-1 block text-lg">{formatIQD(subscriptionTotals.captains.refunded)}</b></div>
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">{t("adminFinance.received")}</p><b className="mt-1 block text-lg text-green-700">{formatIQD(subscriptionTotals.captains.paid)}</b></div>
              <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">{t("adminFinance.toCollect")}</p><b className="mt-1 block text-lg text-red-700">{formatIQD(subscriptionTotals.captains.balance)}</b></div>
            </div>
            <p className="mt-3 text-xs text-slate-500">{t("adminFinance.captainPlanNote")}</p>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-black">{t("adminFinance.planSettings")}</h2>
              <p className="mt-1 text-sm text-slate-500">{t("adminFinance.planSettingsNote")}</p>
            </div>
            <button type="button" disabled={busy || loading} onClick={() => void generateInvoices()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-shakh-orange px-4 py-2 text-sm font-black text-white disabled:opacity-50">
              <CalendarDays size={17}/> {t("adminFinance.generateInvoices")}
            </button>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {plans.map((plan) => (
              <div key={plan.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3">
                <div className="min-w-0">
                  <p className="font-bold text-slate-800">{plan.label}</p>
                  <p className="text-xs text-slate-500">{plan.member_kind === "merchant" ? t("adminFinance.planMerchant") : t("adminFinance.planCaptain")}</p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    aria-label={`${t("adminFinance.planFeeAria")}${plan.label}`}
                    type="number"
                    min="0"
                    step="1"
                    value={plan.monthly_fee_iqd}
                    onChange={(event) => setPlans((current) => current.map((item) =>
                      item.id === plan.id ? { ...item, monthly_fee_iqd: Math.max(0, Number(event.target.value) || 0) } : item
                    ))}
                    className="w-32 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left font-bold"
                  />
                  <span className="text-xs text-slate-500">{t("adminFinance.iqd")}</span>
                  <button type="button" disabled={busy} onClick={() => void savePlan(plan)} className="rounded-lg bg-shakh-blue px-3 py-2 text-xs font-black text-white disabled:opacity-50">{t("adminFinance.save")}</button>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs leading-6 text-slate-500">{t("adminFinance.invoiceSnapshotNote")}</p>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-black">{t("adminFinance.invoicesTitle")}</h2>
              <p className="mt-1 text-sm text-slate-500">{t("adminFinance.overdue")} {overdueCount} · {t("adminFinance.unpaid")} {unpaidCount}</p><p className="mt-2 text-xs leading-6 text-slate-500">{t("adminFinance.reminderSchedule")}</p>
            </div>
            <div className="flex gap-2 print:hidden">
              <button type="button" onClick={exportCsv} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700"><FileSpreadsheet size={16}/> {t("adminFinance.csv")}</button>
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700"><FileText size={16}/> {t("adminFinance.pdf")}</button>
            </div>
          </div>
          {loading ? <p className="mt-5 text-sm text-slate-500">{t("adminFinance.loadingReport")}</p> : invoices.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-slate-200 p-7 text-center">
              <p className="font-bold text-slate-700">{t("adminFinance.noInvoices")}</p>
              <p className="mt-1 text-sm text-slate-500">{t("adminFinance.noInvoicesHint")}</p>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[860px] text-sm">
                <thead><tr className="border-b text-right text-xs text-slate-500">
                  <th className="px-3 py-3">{t("adminFinance.merchantCaptain")}</th><th className="px-3 py-3">{t("adminFinance.type")}</th><th className="px-3 py-3">{t("adminFinance.invoiceAmount")}</th><th className="px-3 py-3">{t("adminFinance.paid")}</th><th className="px-3 py-3">{t("adminFinance.refunded")}</th><th className="px-3 py-3">{t("adminFinance.balance")}</th><th className="px-3 py-3">{t("adminFinance.dueDate")}</th><th className="px-3 py-3">{t("adminFinance.status")}</th><th className="px-3 py-3 print:hidden">{t("adminFinance.action")}</th>
                </tr></thead>
                <tbody>
                  {invoices.map((invoice) => (
                    <tr key={invoice.invoice_id} className="border-b border-slate-100">
                      <td className="px-3 py-3 font-bold text-slate-800">{invoice.display_name}</td>
                      <td className="px-3 py-3 text-slate-600">{invoice.member_kind === "merchant" ? merchantText(invoice.role_key) : captainText(invoice.role_key)}</td>
                      <td className="px-3 py-3 tabular-nums">{formatIQD(invoice.amount_iqd)}</td>
                      <td className="px-3 py-3 font-bold text-green-700 tabular-nums">{formatIQD(invoice.paid_iqd)}</td>
                      <td className="px-3 py-3 font-bold text-blue-700 tabular-nums">{formatIQD(invoice.refunded_iqd)}</td>
                      <td className="px-3 py-3 font-bold text-red-700 tabular-nums">{formatIQD(invoice.balance_iqd)}</td>
                      <td className="px-3 py-3 text-slate-600">{formatDate(invoice.due_on, locale)}</td>
                      <td className="px-3 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusClass(invoice.status)}`}>{statusLabel(invoice.status, t)}</span></td>
                      <td className="px-3 py-3 print:hidden">
                        <div className="flex gap-1.5">
                          <button type="button" disabled={invoice.balance_iqd <= 0 || invoice.status === "waived" || invoice.status === "cancelled"} onClick={() => openTransaction(invoice,"payment")} className="rounded-lg bg-green-50 px-2.5 py-2 text-xs font-bold text-green-800 disabled:opacity-40">{t("adminFinance.pay")}</button>
                          <button type="button" disabled={invoice.paid_iqd <= invoice.refunded_iqd} onClick={() => openTransaction(invoice,"refund")} className="rounded-lg bg-blue-50 px-2.5 py-2 text-xs font-bold text-blue-800 disabled:opacity-40">{t("adminFinance.refund")}</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-black">{t("adminFinance.marketChart")}</h2>
              <p className="mt-1 text-sm text-slate-500">{t("adminFinance.marketChartNote")}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label={t("adminFinance.metricAria")} value={metric} onChange={(event) => setMetric(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-bold">
                {Object.entries(localizedMetricLabels).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              <select aria-label={t("adminFinance.filterAria")} value={entityFilter} onChange={(event) => setEntityFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-bold">
                <option value="all">{t("adminFinance.all")}</option><option value="merchant">{t("adminFinance.onlyMerchant")}</option><option value="captain">{t("adminFinance.onlyCaptain")}</option>
              </select>
            </div>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
              <p className="text-xs text-slate-500">{t("adminFinance.thisMonth")}</p>
              <b className="mt-1 block text-lg text-slate-900">{formatMetricValue(currentMarketTotal)}</b>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
              <p className="text-xs text-slate-500">{t("adminFinance.previousMonth")}</p>
              <b className="mt-1 block text-lg text-slate-700">{formatMetricValue(previousMarketTotal)}</b>
            </div>
            <div className={`rounded-xl border p-3 ${marketChangePercent === null ? "border-slate-100 bg-slate-50" : marketChangePercent >= 0 ? "border-green-100 bg-green-50" : "border-red-100 bg-red-50"}`}>
              <p className="text-xs text-slate-500">{t("adminFinance.monthlyChange")}</p>
              <b className="mt-1 block text-lg">{marketChangePercent === null ? t("adminFinance.noComparison") : `${marketChangePercent > 0 ? "+" : ""}${marketChangePercent.toFixed(1)}٪`}</b>
              {marketChangePercent !== null && <p className="mt-1 text-xs text-slate-500">{formatMetricValue(currentMarketTotal - previousMarketTotal)} {t("adminFinance.difference")}</p>}
            </div>
          </div>
          <div className="mt-5 rounded-xl bg-slate-50 p-3 sm:p-4">
            {chartSeries.length === 0 ? <p className="py-12 text-center text-sm text-slate-500">{t("adminFinance.noChartData")}</p> : (
              <>
                <div className="flex items-center justify-between text-xs text-slate-500"><span>{localizedMetricLabels[metric]}</span><span>{month}</span></div>
                <svg viewBox="0 0 320 110" role="img" aria-label={`هێڵکاری ${localizedMetricLabels[metric]}`} className="mt-2 h-48 w-full overflow-visible">
                  {[15,35,55,75,95].map((y) => <line key={y} x1="8" y1={y} x2="312" y2={y} stroke="currentColor" opacity=".12" strokeDasharray="3 4"/>)}
                  {chartSeries.map((series,index) => (
                    <path key={series.id} d={chartPath(series)} fill="none" stroke={chartColors[index % chartColors.length]} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
                  ))}
                </svg>
                <div className="mt-1 flex justify-between text-[11px] text-slate-400"><span>{locale === "en" ? "1" : "١"}</span><span>{locale === "en" ? "15" : "١٥"}</span><span>{daysInMonth}</span></div>
                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
                  {chartSeries.map((series,index) => (
                    <span key={series.id} className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                      <span className="h-2.5 w-2.5 rounded-full" style={{backgroundColor:chartColors[index % chartColors.length]}}/>
                      {series.label}
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>
          <p className="mt-3 text-xs leading-6 text-slate-500">{t("adminFinance.metricsList")}</p>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2"><ShieldCheck className="text-shakh-blue" size={20}/><h2 className="text-lg font-black">{t("adminFinance.reconciliation")}</h2></div>
          <p className="mt-1 text-sm text-slate-500">{t("adminFinance.reconciliationNote")}</p>
          <div className="mt-4 grid gap-3 lg:grid-cols-3">
            {reconciliation.map((row) => (
              <div key={row.category} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                <p className="text-sm font-black text-slate-800">{row.category === "merchant_commission" ? t("adminFinance.storeCommission") : row.category === "captain_commission" ? t("adminFinance.captainCommission") : t("adminFinance.subscription")}</p>
                <p className="mt-2 text-xs text-slate-500">{row.label}</p>
                <div className="mt-3 space-y-2 text-sm">
                  <div className="flex justify-between gap-2"><span className="text-slate-500">{row.category === "subscription" ? t("adminFinance.invoiced") : t("adminFinance.walletDeduction")}</span><b>{formatIQD(row.wallet_debits_iqd)}</b></div>
                  <div className="flex justify-between gap-2"><span className="text-slate-500">{row.category === "subscription" ? t("adminFinance.received") : t("adminFinance.platformLedger")}</span><b>{formatIQD(row.platform_ledger_iqd)}</b></div>
                  <div className="flex justify-between gap-2"><span className="text-slate-500">{t("adminFinance.refunds")}</span><b>{formatIQD(row.refunds_iqd)}</b></div>
                </div>
                <div className={`mt-3 rounded-lg px-3 py-2 ${row.difference_iqd === 0 ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-900"}`}>
                  <div className="flex items-center justify-between gap-2 text-xs font-bold"><span>{row.category === "subscription" ? t("adminFinance.subscriptionBalance") : t("adminFinance.reconciliationDifference")}</span><span>{formatIQD(row.difference_iqd)}</span></div>
                  <p className="mt-1 text-[11px]">{row.difference_iqd === 0 ? t("adminFinance.recordsMatch") : t("adminFinance.reviewTransactions")}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-black"><History size={18}/> {t("adminFinance.transactionHistory")}</h2>
            {transactions.length === 0 ? <p className="mt-4 text-sm text-slate-500">{t("adminFinance.noTransactions")}</p> : (
              <div className="mt-3 max-h-96 space-y-2 overflow-y-auto">
                {transactions.map((item) => (
                  <div key={item.transaction_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-800">{item.display_name}</p>
                      <p className="mt-1 text-xs text-slate-500">{formatDate(item.created_at, locale)} · {paymentText(item.payment_method)}</p>
                      {item.note && <p className="mt-1 text-xs text-slate-500">{item.note}</p>}
                    </div>
                    <div className="text-left">
                      <p className={`font-black ${item.transaction_type === "refund" ? "text-blue-700" : "text-green-700"}`}>{formatIQD(item.amount_iqd)}</p>
                      <p className="text-[11px] text-slate-500">{item.transaction_type === "refund" ? t("adminFinance.transactionRefund") : t("adminFinance.transactionPayment")}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-black">{t("adminFinance.planHistory")}</h2>
            {planChanges.length === 0 ? <p className="mt-4 text-sm text-slate-500">{t("adminFinance.noPlanChanges")}</p> : (
              <div className="mt-3 max-h-96 space-y-2 overflow-y-auto">
                {planChanges.map((change) => {
                  const plan = plans.find((item) => item.id === change.plan_id);
                  return (
                    <div key={change.id} className="rounded-xl bg-slate-50 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold">{plan?.label || t("adminFinance.planName")}</span>
                        <span className="text-[11px] text-slate-500">{formatDate(change.changed_at, locale)}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{formatIQD(change.previous_fee_iqd)} ← {formatIQD(change.new_fee_iqd)}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <footer className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-xs leading-6 text-blue-900">
          <b>{t("adminFinance.recordPolicyTitle")}</b> {t("adminFinance.recordPolicy")}
        </footer>
      </div>

      {selectedInvoice && (
        <div className="fixed inset-0 z-[160] flex items-center justify-center bg-slate-950/65 p-3 sm:p-6">
          <section role="dialog" aria-modal="true" aria-labelledby="subscription-transaction-title" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="subscription-transaction-title" className="text-lg font-black">{transactionType === "payment" ? t("adminFinance.recordPaymentTitle") : t("adminFinance.recordRefundTitle")}</h2>
                <p className="mt-1 text-sm text-slate-500">{selectedInvoice.display_name}</p>
              </div>
              <button type="button" onClick={() => setSelectedInvoice(null)} className="rounded-full bg-slate-100 p-2 text-slate-600" aria-label={t("adminFinance.close")}><X size={18}/></button>
            </div>
            <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">{t("adminFinance.invoiceAmountLabel")}</span><b>{formatIQD(selectedInvoice.amount_iqd)}</b></div>
              <div className="mt-2 flex justify-between"><span className="text-slate-500">{t("adminFinance.remainingLabel")}</span><b>{formatIQD(selectedInvoice.balance_iqd)}</b></div>
            </div>
            <div className="mt-4 space-y-3">
              <label className="block text-sm font-bold">{t("adminFinance.amountLabel")}
                <input type="number" min="1" step="1" value={transactionAmount} onChange={(event) => setTransactionAmount(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 p-3"/>
              </label>
              <label className="block text-sm font-bold">{t("adminFinance.paymentMethodLabel")}
                <select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3">
                  <option value="cash">{paymentText("cash")}</option><option value="fib">FIB</option><option value="fastpay">FastPay</option><option value="bank_transfer">{paymentText("bank_transfer")}</option><option value="other">{paymentText("other")}</option>
                </select>
              </label>
              <label className="block text-sm font-bold">{t("adminFinance.noteOptional")}
                <textarea value={transactionNote} onChange={(event) => setTransactionNote(event.target.value)} rows={2} className="mt-1 w-full rounded-xl border border-slate-200 p-3"/>
              </label>
              <div className="flex gap-2">
                <button type="button" disabled={busy || !Number.isFinite(Number(transactionAmount)) || Number(transactionAmount) <= 0} onClick={() => void saveTransaction()} className="min-h-11 flex-1 rounded-xl bg-shakh-orange px-4 font-black text-white disabled:opacity-50">{busy ? t("adminFinance.recording") : t("adminFinance.saveTransaction")}</button>
                <button type="button" onClick={() => setSelectedInvoice(null)} className="min-h-11 rounded-xl border border-slate-200 px-4 font-bold text-slate-700">{t("adminFinance.cancel")}</button>
              </div>
            </div>
          </section>
        </div>
      )}

      <style jsx global>{`
        @media print {
          body { background: #fff !important; }
          .print\\:hidden { display: none !important; }
          main { padding: 0 !important; }
          main > div { max-width: none !important; }
          section, footer { break-inside: avoid; box-shadow: none !important; }
          button, input, select, textarea { display: none !important; }
        }
      `}</style>
    </main>
  );
}
