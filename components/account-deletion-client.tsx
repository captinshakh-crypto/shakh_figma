"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type AccountDeletionRequest = {
  id: string;
  status: string;
  requested_at: string;
  request_note: string | null;
};

type AccountSummary = {
  email: string | null;
  role: string | null;
};

const statusLabels: Record<string, string> = {
  pending: "لە چاوەڕوانی پێداچوونەوەدایە",
  in_review: "لە پێداچوونەوەدایە",
  completed: "تەواو کرا",
  rejected: "پەسەند نەکرا",
};

export default function AccountDeletionClient() {
  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState<AccountSummary | null>(null);
  const [request, setRequest] = useState<AccountDeletionRequest | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user) {
      setAccount(null);
      setRequest(null);
      setLoading(false);
      return;
    }

    const [{ data: profile, error: profileError }, { data: requests, error: requestError }] = await Promise.all([
      supabase.from("profiles").select("email,role").eq("id", user.id).maybeSingle(),
      supabase.from("account_deletion_requests")
        .select("id,status,requested_at,request_note")
        .eq("user_id", user.id)
        .order("requested_at", { ascending: false })
        .limit(1),
    ]);

    if (profileError) throw profileError;
    if (requestError) throw requestError;

    const role = profile?.role ?? null;
    setAccount({ email: profile?.email ?? user.email ?? null, role });
    setIsSuperAdmin(role === "super_admin");
    setRequest(requests?.[0] ?? null);
    setLoading(false);
  }, []);

  useEffect(() => {
    load().catch(() => {
      setMessage("نەتوانرا زانیاری هەژمار باربکرێت. تکایە دووبارە هەوڵ بدەرەوە.");
      setLoading(false);
    });
  }, [load]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (isSuperAdmin) {
      setMessage("بۆ پاراستنی دەستگەیشتنی بەڕێوەبردنی شاخ، سڕینەوەی هەژماری سوپەر ئەدمین دەبێت لەگەڵ پشتگیری ڕێکبخرێت.");
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      const { error } = await createClient().rpc("request_account_deletion", {
        p_note: note.trim() || undefined,
      });
      if (error) throw error;
      setNote("");
      setMessage("داواکارییەکەت بە سەرکەوتوویی تۆمار کرا. تیمی شاخ پێداچوونەوەی بۆ دەکات؛ تا تەواوبوونی پێداچوونەوە، هەژمارەکەت بەردەوام دەبێت.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "ناردنی داواکاری سەرکەوتوو نەبوو.");
    } finally {
      setBusy(false);
    }
  }

  const canSubmit = !request || request.status === "rejected";

  return (
    <div className="mt-6 space-y-5">
      {message && <p role="status" className="rounded-xl bg-blue-50 p-4 text-sm leading-7 text-blue-900">{message}</p>}

      {loading ? (
        <p className="rounded-2xl bg-white p-5 text-sm text-slate-500">بارکردنی زانیاری هەژمار...</p>
      ) : !account ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-xl font-black">بۆ ناردنی داواکاری بچۆ ژوورەوە</h2>
          <p className="mt-2 text-sm leading-7 text-slate-600">بۆ ئەوەی دڵنیابین داواکارییەکە لەلایەن خاوەنی هەژمارەکەوە نێردراوە، تکایە بە هەمان هەژماری شاخ بچۆ ژوورەوە.</p>
          <Link href="/login?next=%2Fdelete-account" className="mt-4 inline-flex rounded-xl bg-[#f47721] px-5 py-3 font-black text-white">چوونەژوورەوە</Link>
        </section>
      ) : isSuperAdmin ? (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <h2 className="text-lg font-black text-amber-950">پێویستی بە ڕێکخستنی تایبەت هەیە</h2>
          <p className="mt-2 text-sm leading-7 text-amber-900">هەژماری سوپەر ئەدمین دەسەڵاتی بەڕێوەبردنی پلاتفۆرمی شاخی هەیە. بۆ ڕێگری لە داخستنی هەژماری سەرەکی، داواکاری سڕینەوەی ئەم هەژمارە لە ڕێگەی پشتگیری بەڕێوەدەبرێت.</p>
          <a href="https://wa.me/9647504796924?text=I%20need%20help%20with%20a%20Shakh%20Store%20administrator%20account%20deletion%20request" target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex rounded-xl bg-white px-5 py-3 font-black text-amber-900">پەیوەندی بە پشتگیری</a>
        </section>
      ) : (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-xs font-bold text-slate-500">هەژماری چوونەژوورەوە</p>
          <p dir="ltr" className="mt-1 text-left font-black text-[#0a3157]">{account.email ?? "—"}</p>

          {request && (
            <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <b className="text-sm text-blue-950">دۆخی داواکاریی پێشوو</b>
                <span className="rounded-full bg-white px-3 py-1 text-xs font-black text-blue-800">{statusLabels[request.status] || request.status}</span>
              </div>
              <p className="mt-2 text-xs text-blue-800">بەروار: {new Date(request.requested_at).toLocaleString("ckb-IQ")}</p>
              {request.request_note && <p className="mt-2 text-sm leading-6 text-blue-900">تێبینی: {request.request_note}</p>}
            </div>
          )}

          {canSubmit ? (
            <form onSubmit={submit} className="mt-5 space-y-4">
              <label className="block text-sm font-bold text-[#102f49]">
                تێبینی بۆ تیمی پشتگیری (ئارەزوومەندانە)
                <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} rows={3} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-[#f47721]" placeholder="ئەگەر هۆکارێکت هەیە، لێرە بنووسە..."/>
              </label>
              <label className="flex items-start gap-3 rounded-xl bg-red-50 p-4 text-sm leading-7 text-red-950">
                <input type="checkbox" required className="mt-2"/>
                <span>تێدەگەم ئەم داواکارییە هەژمارەکەم دەخاتە پێداچوونەوە؛ هەندێک مێژووی ئۆردەر و ژمێریاری دەتوانێت بەپێی پێویستی یاسایی و دارایی بمێنێتەوە.</span>
              </label>
              <button disabled={busy} className="rounded-xl bg-red-600 px-5 py-3 font-black text-white disabled:opacity-50">
                {busy ? "ناردن..." : "ناردنی داواکاری سڕینەوە"}
              </button>
            </form>
          ) : (
            <p className="mt-5 rounded-xl bg-amber-50 p-4 text-sm leading-7 text-amber-900">داواکارییەکی چاوەڕوانکراوت هەیە. دووبارە داواکاری نانێردرێت تا داواکاریی ئێستا یەکلاکەرێتەوە.</p>
          )}
        </section>
      )}

      <section className="rounded-2xl bg-slate-50 p-5">
        <h2 className="font-black text-[#0a3157]">ئەگەر نەتوانیت بچیتە ژوورەوە</h2>
        <p className="mt-2 text-sm leading-7 text-slate-600">داواکاری سڕینەوە لە واتسئاپ بنێرە. بۆ پشتڕاستکردنەوە، ئیمەیڵ یان ژمارەی مۆبایلی هەژمارەکەت و زانیاری پێویست لە چاتی پشتگیری بنێرە.</p>
        <a href="https://wa.me/9647504796924?text=I%20want%20to%20request%20deletion%20of%20my%20Shakh%20Store%20account" target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-black text-emerald-800">ناردنی داواکاری لە واتسئاپ</a>
      </section>
    </div>
  );
}
