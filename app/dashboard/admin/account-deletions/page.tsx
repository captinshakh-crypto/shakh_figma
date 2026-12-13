"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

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
      setMessage("نەتوانرا داواکارییەکان باربکرێن.");
      setLoading(false);
    });
  }, []);

  async function updateRequest(row: DeletionRequest, status: "in_review" | "completed" | "rejected") {
    if (status === "completed") {
      const confirmed = window.confirm(
        "تەنها دوای سڕینەوە/ناشناسکردنی زانیارییە پەیوەندیدارەکان و لابردنی Auth user ئەم داواکارییە تەواو کراوە دیاری بکە. ئایا ئەو کارانەت تەواو کردووە؟"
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
        ? "داواکاری تەواو کرا و ناسنامەی ڕاستەوخۆ لە تۆماری داواکاری سڕایەوە."
        : status === "rejected" ? "داواکاری ڕەتکرایەوە." : "داواکاری خرایە ژێر پێداچوونەوە.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "گۆڕینی دۆخی داواکاری سەرکەوتوو نەبوو.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main dir="rtl" className="shakh-rebuilt-page shakh-page-dashboard-admin-account-deletions shakh-route-admin-account-deletions min-h-screen px-4 py-8" data-shakh-route="dashboard-admin-account-deletions">
      <div className="mx-auto max-w-5xl">
        <Link href="/dashboard/admin" className="font-bold text-shakh-blue">← داشبۆردی سوپەر ئەدمین</Link>
        <h1 className="mt-6 text-3xl font-black text-shakh-ink">داواکارییەکانی سڕینەوەی هەژمار</h1>
        <p className="mt-2 text-sm leading-7 text-slate-500">تەنها سوپەر ئەدمین دەتوانێت ئەم داواکارییانە ببینێت و دۆخیان بگۆڕێت.</p>

        <section className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="font-black text-amber-950">پێش نیشانکردنی «تەواو کرا»</h2>
          <ol className="mt-2 list-decimal space-y-1 pr-5 text-sm leading-7 text-amber-900">
            <li>ئۆردەری چالاک، داواکاریی کاشکردن و باڵانسی جزدان بپشکنە و هەر مامەڵەیەکی پێویست یەکلا بکەرەوە.</li>
            <li>زانیاریی کەسی، شوێنی GPS، پەیوەندیی Push و پڕۆفایل/زانیاریی دوکان بسڕەوە یان بە شێوەیەکی پارێزراو ناشناسی بکە.</li>
            <li>لە Supabase Auth هەژماری پەیوەندیدار بسڕەوە. مێژووی دارایی/ئۆردەر کە پێویستیی یاسایی یان ژمێریاری بە هەڵگرتنی هەیە بە سنووری پێویست بپارێزە.</li>
            <li>تەنها دوای تەواوبوونی ئەم کارانە، دۆخی داواکاری بکە بە «تەواو کرا»؛ ناسنامەی ئاشکرا لە تۆماری داواکاری پاک دەکرێتەوە.</li>
          </ol>
        </section>

        {message && <p role="status" className="mt-4 rounded-xl bg-blue-50 p-4 text-sm text-blue-800">{message}</p>}
        {loading ? <p className="mt-8 text-sm text-slate-500">بارکردن...</p> : (
          <div className="mt-6 space-y-3">
            {rows.map((row) => (
              <article key={row.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-slate-500">داواکاری · {new Date(row.requested_at).toLocaleString("ckb-IQ")}</p>
                    <h2 className="mt-1 text-lg font-black text-[#0a3157]">{row.account_full_name || "بەکارهێنەر"}</h2>
                    <p dir="ltr" className="mt-1 text-left text-sm text-slate-600">{row.account_email || "—"}</p>
                    <p dir="ltr" className="text-left text-sm text-slate-500">{row.account_phone || ""}</p>
                    <p className="mt-1 text-xs text-slate-500">ڕۆڵ: {row.account_role || "—"} · ID: {row.user_id || "—"}</p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-black">{labels[row.status] || row.status}</span>
                </div>
                {row.request_note && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm leading-7">تێبینی بەکارهێنەر: {row.request_note}</p>}
                {row.admin_note && <p className="mt-2 text-xs text-slate-500">تێبینی ئەدمین: {row.admin_note}</p>}
                {row.status !== "completed" && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {row.status === "pending" && <button disabled={busyId === row.id} onClick={() => updateRequest(row, "in_review")} className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">دەستپێکردنی پێداچوونەوە</button>}
                    <button disabled={busyId === row.id} onClick={() => updateRequest(row, "rejected")} className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-800 disabled:opacity-50">ڕەتکردنەوە</button>
                    <button disabled={busyId === row.id} onClick={() => updateRequest(row, "completed")} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">پاش سڕینەوە، تەواو کرا</button>
                  </div>
                )}
              </article>
            ))}
            {rows.length === 0 && <p className="rounded-2xl bg-white p-6 text-sm text-slate-500">هێشتا داواکاریی سڕینەوە نییە.</p>}
          </div>
        )}
      </div>
    </main>
  );
}
