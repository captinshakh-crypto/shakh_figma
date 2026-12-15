"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useShakhLanguage } from "@/lib/i18n";

type DeletionRequest = {
  id: string;
  user_id: string | null;
  account_email: string | null;
  account_full_name: string | null;
  account_phone: string | null;
  account_role: string | null;
  request_note: string | null;
  status: string;
  requested_at: string;
  updated_at: string;
  reviewed_at: string | null;
  admin_note: string | null;
};

const labels: Record<string, string> = {
  pending: "چاوەڕوان",
  in_review: "لە پێداچوونەوەدایە",
  completed: "تەواو کرا",
  rejected: "پەسەند نەکرا",
};

export default function AdminAccountDeletionPage() {
  const { t, direction, locale } = useShakhLanguage();
  const statusText = (status: string) => { const key = `adminDeletion.status.${status}`; const value = t(key); return value === key ? labels[status] || status : value; };
  const [rows, setRows] = useState<DeletionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  async function load() {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { window.location.href = "/login"; return; }
    const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", user.id).single();
    if (profileError || profile?.role !== "super_admin") { window.location.href = "/dashboard"; return; }

    const { data, error } = await supabase.from("account_deletion_requests")
      .select("id,user_id,account_email,account_full_name,account_phone,account_role,request_note,status,requested_at,updated_at,reviewed_at,admin_note")
      .order("requested_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    setRows((data ?? []) as DeletionRequest[]);
    setLoading(false);
  }

  useEffect(() => {
    load().catch(() => {
      setMessage(t("adminDeletion.loadError"));
      setLoading(false);
    });
  }, [t]);

  async function updateRequest(row: DeletionRequest, status: "in_review" | "completed" | "rejected") {
    if (status === "completed") {
      const confirmed = window.confirm(
        t("adminDeletion.confirmComplete")
      );
      if (!confirmed) return;
    }

    setBusyId(row.id);
    setMessage("");
    try {
      const { error } = await createClient().rpc("admin_update_account_deletion_request", {
        p_request_id: row.id,
        p_status: status,
        p_admin_note: status === "in_review" ? "پێداچوونەوە دەستی پێکرد." : undefined,
      });
      if (error) throw error;
      setMessage(status === "completed"
        ? t("adminDeletion.completed")
        : status === "rejected" ? t("adminDeletion.rejected") : t("adminDeletion.started"));
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("adminDeletion.statusError"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main dir={direction} className="shakh-route-admin-account-deletions min-h-screen px-4 py-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/dashboard/admin" className="font-bold text-shakh-blue">← {t("adminDeletion.back")}</Link>
        <h1 className="mt-6 text-3xl font-black text-shakh-ink">{t("adminDeletion.title")}</h1>
        <p className="mt-2 text-sm leading-7 text-slate-500">{t("adminDeletion.subtitle")}</p>

        <section className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="font-black text-amber-950">{t("adminDeletion.beforeComplete")}</h2>
          <ol className="mt-2 list-decimal space-y-1 pr-5 text-sm leading-7 text-amber-900">
            <li>{t("adminDeletion.step1")}</li>
            <li>{t("adminDeletion.step2")}</li>
            <li>{t("adminDeletion.step3")}</li>
            <li>{t("adminDeletion.step4")}</li>
          </ol>
        </section>

        {message && <p role="status" className="mt-4 rounded-xl bg-blue-50 p-4 text-sm text-blue-800">{message}</p>}
        {loading ? <p className="mt-8 text-sm text-slate-500">{t("adminDeletion.loading")}</p> : (
          <div className="mt-6 space-y-3">
            {rows.map((row) => (
              <article key={row.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-slate-500">{t("adminDeletion.request")} · {new Date(row.requested_at).toLocaleString(locale === "ckb" ? "ckb-IQ" : locale === "ar" ? "ar-IQ" : "en-US")}</p>
                    <h2 className="mt-1 text-lg font-black text-[#0a3157]">{row.account_full_name || t("adminDeletion.user")}</h2>
                    <p dir="ltr" className="mt-1 text-left text-sm text-slate-600">{row.account_email || "—"}</p>
                    <p dir="ltr" className="text-left text-sm text-slate-500">{row.account_phone || ""}</p>
                    <p className="mt-1 text-xs text-slate-500">{t("adminDeletion.role")} {row.account_role || "—"} · {t("adminDeletion.id")} {row.user_id || "—"}</p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-black">{statusText(row.status)}</span>
                </div>
                {row.request_note && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm leading-7">{t("adminDeletion.requestNote")} {row.request_note}</p>}
                {row.admin_note && <p className="mt-2 text-xs text-slate-500">{t("adminDeletion.adminNote")} {row.admin_note}</p>}
                {row.status !== "completed" && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {row.status === "pending" && <button disabled={busyId === row.id} onClick={() => updateRequest(row, "in_review")} className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{t("adminDeletion.startReview")}</button>}
                    <button disabled={busyId === row.id} onClick={() => updateRequest(row, "rejected")} className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-800 disabled:opacity-50">{t("adminDeletion.reject")}</button>
                    <button disabled={busyId === row.id} onClick={() => updateRequest(row, "completed")} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{t("adminDeletion.complete")}</button>
                  </div>
                )}
              </article>
            ))}
            {rows.length === 0 && <p className="rounded-2xl bg-white p-6 text-sm text-slate-500">{t("adminDeletion.empty")}</p>}
          </div>
        )}
      </div>
    </main>
  );
}
