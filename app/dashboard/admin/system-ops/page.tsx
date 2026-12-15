"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Activity, AlertTriangle, Ban, CheckCircle2, CircleDollarSign,
  ExternalLink, LoaderCircle, RefreshCw, ShieldCheck, Wrench,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Tables } from "@/lib/supabase/database.types";
import { useShakhLanguage } from "@/lib/i18n";

type OpsService = Tables<"ops_services">;
type OpsIncident = Tables<"ops_incidents">;
type OpsAction = Tables<"ops_actions">;
type OpsPayment = Tables<"ops_payment_approvals">;
type OpsSettings = Tables<"ops_agent_settings">;

type PaymentForm = {
  provider: string;
  description: string;
  reason: string;
  amount: string;
  currency: string;
  feeAmount: string;
  invoiceUrl: string;
  reference: string;
  dueAt: string;
  impact: string;
};

const emptyPayment: PaymentForm = {
  provider: "",
  description: "",
  reason: "",
  amount: "",
  currency: "USD",
  feeAmount: "0",
  invoiceUrl: "",
  reference: "",
  dueAt: "",
  impact: "",
};

const serviceLabels: Record<string, string> = {
  shakh_site: "وێبگەی شاخ",
  supabase: "Supabase Database و Auth",
  github: "GitHub و CI/CD",
  vercel: "Vercel و Production",
  resend: "Resend و ئیمەیڵ",
  domain: "Domain و SSL",
  push: "Push Notifications",
};

const statusLabels: Record<string, string> = {
  healthy: "ئاسایی",
  warning: "ئاگاداری",
  degraded: "خراپبوونی کارکردن",
  failed: "شکستی هێناوە",
  unconfigured: "هێشتا پەیوەست نەکراوە",
  unknown: "نەزانراو",
};

const statusStyles: Record<string, string> = {
  healthy: "border-green-200 bg-green-50 text-green-800",
  warning: "border-amber-200 bg-amber-50 text-amber-800",
  degraded: "border-orange-200 bg-orange-50 text-orange-800",
  failed: "border-red-200 bg-red-50 text-red-800",
  unconfigured: "border-slate-200 bg-slate-100 text-slate-700",
  unknown: "border-slate-200 bg-white text-slate-500",
};

function formatDate(value: string | null, locale: string, t: (key: string) => string) {
  if (!value) return t("adminOps.notChecked");
  return new Date(value).toLocaleString(locale === "ckb" ? "ckb-IQ" : locale === "ar" ? "ar-IQ" : "en-US", { dateStyle: "medium", timeStyle: "short" });
}

function details(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [] as [string, string][];
  return Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== null && item !== undefined && typeof item !== "object")
    .slice(0, 5)
    .map(([key, item]) => [key.replaceAll("_", " "), String(item)] as [string, string]);
}

export default function SystemOperationsPage() {
  const { t, direction, locale } = useShakhLanguage();
  const serviceText = (key: string, fallback: string) => { const translated = t(`adminOps.service.${key}`); return translated === `adminOps.service.${key}` ? fallback : translated; };
  const statusText = (key: string, fallback: string) => { const translated = t(`adminOps.status.${key}`); return translated === `adminOps.status.${key}` ? fallback : translated; };
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [services, setServices] = useState<OpsService[]>([]);
  const [incidents, setIncidents] = useState<OpsIncident[]>([]);
  const [actions, setActions] = useState<OpsAction[]>([]);
  const [payments, setPayments] = useState<OpsPayment[]>([]);
  const [settings, setSettings] = useState<OpsSettings | null>(null);
  const [form, setForm] = useState<PaymentForm>(emptyPayment);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [savingPayment, setSavingPayment] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        window.location.assign("/login");
        return;
      }
      const { data: profile, error: profileError } = await supabase
        .from("profiles").select("role,is_active").eq("id", user.id).maybeSingle();
      if (profileError || profile?.role !== "super_admin" || profile.is_active !== true) {
        window.location.assign("/dashboard");
        return;
      }

      const [serviceResult, incidentResult, actionResult, paymentResult, settingResult] = await Promise.all([
        supabase.from("ops_services").select("*").order("service_key"),
        supabase.from("ops_incidents").select("*").neq("state", "resolved").order("last_seen_at", { ascending: false }).limit(40),
        supabase.from("ops_actions").select("*").order("started_at", { ascending: false }).limit(30),
        supabase.from("ops_payment_approvals").select("*").order("created_at", { ascending: false }).limit(30),
        supabase.from("ops_agent_settings").select("*").eq("singleton", true).single(),
      ]);

      const firstError = serviceResult.error || incidentResult.error || actionResult.error || paymentResult.error || settingResult.error;
      if (firstError) throw firstError;
      setServices((serviceResult.data || []) as OpsService[]);
      setIncidents((incidentResult.data || []) as OpsIncident[]);
      setActions((actionResult.data || []) as OpsAction[]);
      setPayments((paymentResult.data || []) as OpsPayment[]);
      setSettings(settingResult.data as OpsSettings);
      setAuthorized(true);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : t("adminOps.loadError"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(true), 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const counts = useMemo(() => ({
    healthy: services.filter((s) => s.status === "healthy").length,
    attention: services.filter((s) => ["warning", "degraded", "unconfigured"].includes(s.status)).length,
    failed: services.filter((s) => s.status === "failed").length,
    open: incidents.filter((i) => i.state !== "resolved").length,
    pendingPayments: payments.filter((p) => p.status === "pending").length,
  }), [services, incidents, payments]);

  async function runScan() {
    setScanning(true);
    setError("");
    setMessage("");
    try {
      const { data, error: invokeError } = await createClient().functions.invoke("shakh-ops-monitor", {
        body: { source: "manual" },
      });
      if (invokeError) throw invokeError;
      setMessage(data?.summary ? t("adminOps.scanComplete") + data.summary : t("adminOps.scanDone"));
      await load(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("adminOps.scanError"));
    } finally {
      setScanning(false);
    }
  }

  async function updateSettings(enabled: boolean, autoRepairEnabled: boolean) {
    setWorkingId("settings");
    setError("");
    setMessage("");
    try {
      const { error: rpcError } = await createClient().rpc("ops_admin_set_settings", {
        p_enabled: enabled,
        p_auto_repair_enabled: autoRepairEnabled,
      });
      if (rpcError) throw rpcError;
      setMessage(t("adminOps.settingsSaved"));
      await load(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("adminOps.settingsError"));
    } finally {
      setWorkingId(null);
    }
  }

  async function incidentAction(id: string, action: "ack" | "resolve") {
    setWorkingId(id);
    setError("");
    setMessage("");
    try {
      const rpc = action === "ack" ? "ops_admin_ack_incident" : "ops_admin_resolve_incident";
      const { error: rpcError } = await createClient().rpc(rpc, { p_incident_id: id });
      if (rpcError) throw rpcError;
      setMessage(action === "ack" ? t("adminOps.incidentAck") : t("adminOps.incidentResolved"));
      await load(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("adminOps.actionError"));
    } finally {
      setWorkingId(null);
    }
  }

  async function createPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingPayment(true);
    setError("");
    setMessage("");
    try {
      const { error: rpcError } = await createClient().rpc("ops_admin_create_payment_request", {
        p_provider: form.provider,
        p_description: form.description,
        p_reason: form.reason,
        p_amount: Number(form.amount),
        p_currency: form.currency,
        p_invoice_url: form.invoiceUrl.trim() || undefined,
        p_request_reference: form.reference.trim() || undefined,
        p_fee_amount: Number(form.feeAmount || 0),
        p_due_at: form.dueAt ? new Date(form.dueAt).toISOString() : undefined,
        p_impact_if_unpaid: form.impact.trim() || undefined,
      });
      if (rpcError) throw rpcError;
      setForm(emptyPayment);
      setShowPaymentForm(false);
      setMessage(t("adminOps.paymentSubmitted"));
      await load(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("adminOps.paymentCreateError"));
    } finally {
      setSavingPayment(false);
    }
  }

  async function paymentAction(id: string, action: "authorize" | "reject") {
    const payment = payments.find((item) => item.id === id);
    if (!payment) return;
    const verb = action === "authorize" ? t("adminOps.authorize") : t("adminOps.rejectPayment");
    const detailsText = [
      t("adminOps.company") + payment.provider,
      t("adminOps.amount") + Number(payment.amount).toLocaleString("en-US") + " " + payment.currency,
      t("adminOps.extraFee") + Number(payment.fee_amount).toLocaleString("en-US") + " " + payment.currency,
      t("adminOps.reason") + payment.reason,
    ].join("\n");
    if (!window.confirm(verb + "؟\n\n" + detailsText + "\n\nئەم کردارە تەنها ڕێگەپێدان تۆمار دەکات؛ پارە بە خۆکاری ناکێشرێت.")) return;

    setWorkingId(id);
    setError("");
    setMessage("");
    try {
      const rpc = action === "authorize" ? "ops_admin_authorize_payment" : "ops_admin_reject_payment";
      const { data, error: rpcError } = await createClient().rpc(rpc, { p_payment_id: id });
      if (rpcError) throw rpcError;
      setMessage(action === "authorize"
        ? t("adminOps.authorized")
        : t("adminOps.rejected"));
      await load(true);
      if (action === "authorize" && data?.invoice_url) {
        // The approved invoice link stays visible in the payment card; do not auto-charge.
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t("adminOps.paymentStatusError"));
    } finally {
      setWorkingId(null);
    }
  }

  if (loading) return <main dir={direction} className="shakh-route-admin-system-ops min-h-screen px-4 py-10"><div className="mx-auto max-w-7xl rounded-2xl bg-white p-8 text-center text-slate-500">{t("adminOps.loading")}</div></main>;
  if (!authorized) return <main dir={direction} className="min-h-screen px-4 py-10"><div className="mx-auto max-w-7xl rounded-2xl bg-white p-8 text-center text-red-700">{error || t("adminOps.checkingAuth")}</div></main>;

  return (
    <main dir={direction} className="min-h-screen px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div dir={direction} className="text-right">
            <Link href="/dashboard/admin" className="text-sm font-bold text-blue-700">← {t("adminOps.back")}</Link>
            <div className="mt-4 flex items-center gap-3">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#0a2d50] text-white"><Activity size={25}/></span>
              <div>
                <h1 className="text-2xl font-black text-[#0a2d50] sm:text-3xl">{t("adminOps.title")}</h1>
                <p className="mt-1 text-sm text-slate-500">Shakh Autonomous Operations & Recovery</p>
              </div>
            </div>
          </div>
          <button type="button" onClick={() => void runScan()} disabled={scanning} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#f47721] px-4 py-3 text-sm font-black text-white shadow-sm disabled:opacity-60">
            {scanning ? <LoaderCircle size={18} className="animate-spin"/> : <RefreshCw size={18}/>}
            {scanning ? t("adminOps.manualScanning") : t("adminOps.manualScan")}
          </button>
        </div>

        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800">{error}</div>}
        {message && <div role="status" className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm font-semibold text-green-800">{message}</div>}

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5" dir={direction}>
          <div className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm"><p className="text-xs font-bold text-slate-500">{t("adminOps.services")}</p><b className="mt-2 block text-3xl text-[#0a2d50]">{services.length}</b></div>
          <div className="rounded-2xl border border-green-200 bg-green-50 p-4"><p className="text-xs font-bold text-green-700">{t("adminOps.healthy")}</p><b className="mt-2 block text-3xl text-green-800">{counts.healthy}</b></div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4"><p className="text-xs font-bold text-amber-700">{t("adminOps.attention")}</p><b className="mt-2 block text-3xl text-amber-800">{counts.attention}</b></div>
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4"><p className="text-xs font-bold text-red-700">{t("adminOps.failedCritical")}</p><b className="mt-2 block text-3xl text-red-800">{counts.failed}</b></div>
          <div className="rounded-2xl border border-orange-200 bg-orange-50 p-4"><p className="text-xs font-bold text-orange-700">{t("adminOps.pendingPayments")}</p><b className="mt-2 block text-3xl text-orange-800">{counts.pendingPayments}</b></div>
        </section>

        <section className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm" dir={direction}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-black text-[#0a2d50]"><ShieldCheck size={20}/> {t("adminOps.agentControl")}</h2>
              <p className="mt-1 text-sm text-slate-500">{t("adminOps.agentCron")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className={"rounded-full border px-3 py-1.5 text-xs font-black " + (settings?.enabled ? statusStyles.healthy : statusStyles.failed)}>{settings?.enabled ? t("adminOps.monitorEnabled") : t("adminOps.monitorDisabled")}</span>
              <span className={"rounded-full border px-3 py-1.5 text-xs font-black " + (settings?.auto_repair_enabled ? statusStyles.healthy : statusStyles.warning)}>{settings?.auto_repair_enabled ? t("adminOps.autoRepairEnabled") : t("adminOps.autoRepairDisabled")}</span>
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-sm font-black text-slate-800">{t("adminOps.monitoringAlerts")}</p>
              <p className="mt-1 text-xs leading-6 text-slate-500">{t("adminOps.monitoringHelp")}</p>
              <button type="button" disabled={workingId === "settings" || !settings} onClick={() => void updateSettings(!settings!.enabled, settings!.auto_repair_enabled)} className={"mt-3 rounded-lg px-3 py-2 text-xs font-black text-white disabled:opacity-50 " + (settings?.enabled ? "bg-red-600" : "bg-green-600")}>{settings?.enabled ? t("adminOps.stopAgent") : t("adminOps.enableAgent")}</button>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-sm font-black text-slate-800">{t("adminOps.autoRepair")}</p>
              <p className="mt-1 text-xs leading-6 text-slate-500">{t("adminOps.autoRepairHelp")}</p>
              <button type="button" disabled={workingId === "settings" || !settings} onClick={() => void updateSettings(settings!.enabled, !settings!.auto_repair_enabled)} className={"mt-3 rounded-lg px-3 py-2 text-xs font-black text-white disabled:opacity-50 " + (settings?.auto_repair_enabled ? "bg-amber-600" : "bg-green-600")}>{settings?.auto_repair_enabled ? t("adminOps.disableAutoRepair") : t("adminOps.enableAutoRepair")}</button>
            </div>
          </div>
          <div className="mt-4 grid gap-2 text-xs text-slate-500 sm:grid-cols-3">
            <p>{t("adminOps.lastScan")} <b className="text-slate-800">{formatDate(settings?.last_run_at ?? null, locale, t)}</b></p>
            <p>{t("adminOps.lastHeartbeat")} <b className="text-slate-800">{formatDate(settings?.last_heartbeat_at ?? null, locale, t)}</b></p>
            <p>{t("adminOps.lastRun")} <b className="text-slate-800">{settings?.last_run_status || t("adminOps.status.unknown")} · {settings?.last_run_summary || ""}</b></p>
          </div>
        </section>

        <section className="space-y-3" dir={direction}>
          <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-black text-[#0a2d50]">{t("adminOps.servicesStatus")}</h2><button type="button" onClick={() => void load()} disabled={refreshing} className="inline-flex items-center gap-1 text-xs font-bold text-blue-700">{refreshing ? <LoaderCircle size={14} className="animate-spin"/> : <RefreshCw size={14}/>} نوێکردنەوە</button></div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {services.map((service) => {
              const meta = details(service.safe_details);
              return <article key={service.service_key} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="font-black text-[#0a2d50]">{serviceText(service.service_key, service.display_name)}</h3>
                  <span className={"rounded-full border px-2.5 py-1 text-[11px] font-black " + (statusStyles[service.status] || statusStyles.unknown)}>{statusText(service.status, statusLabels.unknown)}</span>
                </div>
                {service.last_error && <p className="mt-3 text-xs leading-6 text-red-700">{service.last_error}</p>}
                {meta.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{meta.map(([key, value]) => <span key={key} className="rounded-md bg-slate-50 px-2 py-1 text-[10px] text-slate-600">{key}: {value}</span>)}</div>}
                <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                  <span>{t("adminOps.lastCheck")} {formatDate(service.last_checked_at, locale, t)}</span>
                  {service.last_http_status && <span>HTTP {service.last_http_status}</span>}
                </div>
              </article>;
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" dir={direction}>
          <div className="flex items-center gap-2"><AlertTriangle size={20} className="text-amber-600"/><h2 className="text-lg font-black text-[#0a2d50]">{t("adminOps.incidents")} ({incidents.length})</h2></div>
          {incidents.length === 0 ? <p className="mt-4 rounded-xl bg-green-50 p-4 text-sm text-green-800">{t("adminOps.noOpenIncidents")}</p> : <div className="mt-4 space-y-3">
            {incidents.map((incident) => <article key={incident.id} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2"><b className="text-sm text-slate-900">{incident.title}</b><span className={"rounded-full border px-2 py-1 text-[10px] font-black " + (incident.severity === "critical" ? statusStyles.failed : statusStyles.warning)}>{incident.severity === "critical" ? t("adminOps.critical") : t("adminOps.warning")}</span><span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">{incident.state === "acknowledged" ? t("adminOps.acknowledged") : t("adminOps.open")}</span></div>
                <span className="text-[11px] text-slate-400">{formatDate(incident.last_seen_at, locale, t)}</span>
              </div>
              <p className="mt-2 text-sm leading-7 text-slate-700">{incident.summary}</p>
              {incident.recommended_action && <p className="mt-2 rounded-lg bg-amber-50 p-3 text-xs leading-6 text-amber-900"><b>{t("adminOps.recommendedAction")}</b> {incident.recommended_action}</p>}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] text-slate-400">{t("adminOps.occurrences")} {incident.occurrences}</span>
                <div className="flex gap-2">
                  {incident.state === "open" && <button type="button" disabled={workingId === incident.id} onClick={() => void incidentAction(incident.id,"ack")} className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-black text-blue-800 disabled:opacity-50">{t("adminOps.ackButton")}</button>}
                  <button type="button" disabled={workingId === incident.id} onClick={() => void incidentAction(incident.id,"resolve")} className="rounded-lg bg-green-50 px-3 py-2 text-xs font-black text-green-800 disabled:opacity-50">{t("adminOps.resolve")}</button>
                </div>
              </div>
            </article>)}
          </div>}
        </section>

        <section className="rounded-2xl border border-orange-200 bg-white p-5 shadow-sm" dir={direction}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="flex items-center gap-2 text-lg font-black text-[#0a2d50]"><CircleDollarSign size={20} className="text-orange-600"/> {t("adminOps.payments")} ({payments.length})</h2><p className="mt-1 text-xs leading-6 text-slate-500">{t("adminOps.paymentsDescription")}</p></div>
            <button type="button" onClick={() => setShowPaymentForm((value) => !value)} className="rounded-lg bg-orange-600 px-3 py-2 text-xs font-black text-white">{showPaymentForm ? t("adminOps.closeForm") : t("adminOps.createPayment")}</button>
          </div>

          {showPaymentForm && <form onSubmit={createPayment} className="mt-4 grid gap-3 rounded-xl border border-orange-100 bg-orange-50/40 p-4 sm:grid-cols-2">
            <label className="shakh-required-label text-sm font-bold">{t("adminOps.provider")} *
              <input required maxLength={80} value={form.provider} onChange={(e) => setForm({...form,provider:e.target.value})} placeholder={t("adminOps.providerPlaceholder")} className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900"/>
            </label>
            <label className="shakh-required-label text-sm font-bold">{t("adminOps.paymentTitle")} *
              <input required maxLength={240} value={form.description} onChange={(e) => setForm({...form,description:e.target.value})} placeholder={t("adminOps.paymentTitlePlaceholder")} className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900"/>
            </label>
            <label className="shakh-required-label text-sm font-bold sm:col-span-2">{t("adminOps.paymentReason")} *
              <textarea required maxLength={1000} rows={2} value={form.reason} onChange={(e) => setForm({...form,reason:e.target.value})} placeholder={t("adminOps.paymentReasonPlaceholder")} className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900"/>
            </label>
            <label className="shakh-required-label text-sm font-bold">{t("adminOps.amountRequired")} *
              <input required type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({...form,amount:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900"/>
            </label>
            <label className="shakh-required-label text-sm font-bold">{t("adminOps.currency")} *
              <select value={form.currency} onChange={(e) => setForm({...form,currency:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900"><option value="USD">USD — {t("adminOps.currencyUSD")}</option><option value="IQD">IQD — {t("adminOps.currencyIQD")}</option><option value="EUR">EUR — {t("adminOps.currencyEUR")}</option><option value="GBP">GBP — {t("adminOps.currencyGBP")}</option></select>
            </label>
            <label className="text-sm font-bold text-slate-700">{t("adminOps.extraFees")}
              <input type="number" min="0" step="0.01" value={form.feeAmount} onChange={(e) => setForm({...form,feeAmount:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900"/>
            </label>
            <label className="text-sm font-bold text-slate-700">{t("adminOps.invoiceNumber")}
              <input value={form.reference} onChange={(e) => setForm({...form,reference:e.target.value})} className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900"/>
            </label>
            <label className="text-sm font-bold text-slate-700 sm:col-span-2">{t("adminOps.invoiceLink")}
              <input type="url" value={form.invoiceUrl} onChange={(e) => setForm({...form,invoiceUrl:e.target.value})} placeholder="https://..." dir="ltr" className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-3 text-left text-sm text-slate-900"/>
            </label>
            <label className="text-sm font-bold text-slate-700">{t("adminOps.dueDate")}
              <input type="datetime-local" value={form.dueAt} onChange={(e) => setForm({...form,dueAt:e.target.value})} dir="ltr" className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900"/>
            </label>
            <label className="text-sm font-bold text-slate-700">{t("adminOps.nonPaymentImpact")}
              <input value={form.impact} onChange={(e) => setForm({...form,impact:e.target.value})} placeholder={t("adminOps.impactPlaceholder")} className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900"/>
            </label>
            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] leading-6 text-slate-500">{t("adminOps.recordingNoCharge")}</p>
              <button type="submit" disabled={savingPayment} className="rounded-xl bg-[#f47721] px-5 py-3 text-sm font-black text-white disabled:opacity-50">{savingPayment ? t("adminOps.saving") : t("adminOps.submitPayment")}</button>
            </div>
          </form>}

          <div className="mt-4 space-y-3">
            {payments.length === 0 ? <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">{t("adminOps.noPaymentRequests")}</p> : payments.map((payment) => (
              <article key={payment.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><div className="flex flex-wrap items-center gap-2"><b className="text-sm text-slate-900">{payment.provider} · {payment.description}</b><span className={"rounded-full border px-2 py-1 text-[10px] font-black " + (payment.status === "pending" ? statusStyles.warning : payment.status === "authorized" ? statusStyles.healthy : payment.status === "rejected" ? statusStyles.failed : statusStyles.unknown)}>{payment.status === "pending" ? t("adminOps.pendingAuthorization") : payment.status === "authorized" ? t("adminOps.authorizedPendingPayment") : payment.status === "rejected" ? t("adminOps.paymentRejected") : payment.status === "paid" ? t("adminOps.paid") : t("adminOps.expired")}</span></div>
                    <p className="mt-2 text-sm font-black text-[#0a2d50]">{Number(payment.amount).toLocaleString("en-US")} {payment.currency}{Number(payment.fee_amount) > 0 ? " + " + Number(payment.fee_amount).toLocaleString("en-US") + " " + payment.currency + t("adminOps.extraFeeSuffix") : ""}</p>
                    <p className="mt-1 text-xs leading-6 text-slate-600">{payment.reason}</p>
                    {payment.impact_if_unpaid && <p className="mt-1 text-xs text-amber-800">{t("adminOps.nonPaymentImpact")}: {payment.impact_if_unpaid}</p>}
                    <p className="mt-1 text-[11px] text-slate-400">{t("adminOps.invoiceRef")} {payment.request_reference || t("adminOps.invoiceNumberMissing")} · {t("adminOps.requestedAt")} {formatDate(payment.created_at, locale, t)} · {t("adminOps.due")} {formatDate(payment.due_at, locale, t)}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {payment.status === "pending" && <>
                    <button type="button" disabled={workingId === payment.id} onClick={() => void paymentAction(payment.id,"authorize")} className="inline-flex items-center gap-1 rounded-lg bg-green-600 px-3 py-2 text-xs font-black text-white disabled:opacity-50"><CheckCircle2 size={14}/> {t("adminOps.authorizeButton")}</button>
                    <button type="button" disabled={workingId === payment.id} onClick={() => void paymentAction(payment.id,"reject")} className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-3 py-2 text-xs font-black text-red-800 disabled:opacity-50"><Ban size={14}/> {t("adminOps.rejectButton")}</button>
                  </>}
                  {payment.status === "authorized" && payment.invoice_url && <a href={payment.invoice_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-2 text-xs font-black text-blue-800">{t("adminOps.openInvoice")} <ExternalLink size={14}/></a>}
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" dir={direction}>
          <h2 className="flex items-center gap-2 text-lg font-black text-[#0a2d50]"><Wrench size={20}/> {t("adminOps.actionHistory")}</h2>
          {actions.length === 0 ? <p className="mt-4 text-sm text-slate-500">{t("adminOps.noActions")}</p> : <div className="mt-3 divide-y divide-slate-100">
            {actions.map((action) => <div key={action.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0"><b className="block text-sm text-slate-800">{action.summary}</b><span className="mt-1 block text-[10px] text-slate-400">{action.action_type} · {formatDate(action.started_at, locale, t)}</span></div>
              <span className={"rounded-full border px-2.5 py-1 text-[10px] font-black " + (action.status === "succeeded" ? statusStyles.healthy : action.status === "failed" ? statusStyles.failed : statusStyles.warning)}>{action.status === "succeeded" ? t("adminOps.actionStatus.succeeded") : action.status === "failed" ? t("adminOps.actionStatus.failed") : action.status === "started" ? t("adminOps.actionStatus.started") : action.status === "awaiting_approval" ? t("adminOps.actionStatus.awaiting") : t("adminOps.actionStatus.notExecuted")}</span>
            </div>)}
          </div>}
        </section>

        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 shadow-sm" dir={direction}>
          <div className="flex items-center gap-2"><AlertTriangle size={20} className="text-amber-700"/><h2 className="text-lg font-black text-amber-950">{t("adminOps.technicalConnections")}</h2></div>
          <p className="mt-2 text-xs leading-6 text-amber-900">{t("adminOps.technicalNote")}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-white bg-white p-3"><b className="text-sm text-[#0a2d50]">VERCEL_TOKEN</b><p className="mt-1 text-[11px] leading-5 text-slate-500">{t("adminOps.vercelToken")}</p></div>
            <div className="rounded-xl border border-white bg-white p-3"><b className="text-sm text-[#0a2d50]">RESEND_API_KEY</b><p className="mt-1 text-[11px] leading-5 text-slate-500">{t("adminOps.resendKey")}</p></div>
            <div className="rounded-xl border border-white bg-white p-3"><b className="text-sm text-[#0a2d50]">GITHUB_TOKEN</b><p className="mt-1 text-[11px] leading-5 text-slate-500">{t("adminOps.githubToken")}</p></div>
          </div>
          <a href="https://supabase.com/dashboard/project/zafspwzqxxddbfmtjziq/functions/secrets" target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0a2d50] px-4 py-3 text-xs font-black text-white">{t("adminOps.openSecrets")} <ExternalLink size={15}/></a>
        </section>

        <p className="rounded-xl bg-slate-50 p-4 text-xs leading-7 text-slate-500" dir={direction}>
          {t("adminOps.securityBoundary")}
        </p>
      </div>
    </main>
  );
}
