"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useShakhLanguage } from "@/lib/i18n";

export default function ResetPasswordPage() {\n  const { t, direction } = useShakhLanguage();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [ready, setReady] = useState<boolean | null>(null);
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "INITIAL_SESSION") setReady(!!session);
      if ((event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") && session) setReady(true);
    });

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      setReady(!!data.session);
      if (error) {
        setMessageError(true);
        setMessage("نەتوانرا سێشنەکە پشتڕاست بکرێتەوە. تکایە لینکی نوێ داوا بکە.");
      }
    }).catch(() => {
      if (active) {
        setReady(false);
        setMessageError(true);
        setMessage("پشکنینی لینکی {t("reset.submit")} سەرکەوتوو نەبوو.");
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const error = new URLSearchParams(window.location.search).get("error");
    if (error) {
      setReady(false);
      setMessageError(true);
      setMessage(
        error === "missing_code"
          ? "لینکی ئیمەیڵەکە کۆدی پشتڕاستکردنەوەی تێدا نییە."
          : error === "missing_token"
            ? "لینکی ئیمەیڵەکە ناسنامەی پشتڕاستکردنەوەی تێدا نییە."
            : "کۆدی لینکی {t("reset.submit")} نەیتوانی سێشن دروست بکات. تکایە لینکی نوێ داوا بکە."
      );
    }
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < 8) {
      setMessageError(true);
      setMessage("وشەی نهێنی دەبێت لانیکەم ٨ پیت بێت.");
      return;
    }
    if (password !== confirm) {
      setMessageError(true);
      setMessage("دوو وشەی نهێنییەکە یەکسان نین.");
      return;
    }

    setBusy(true);
    setMessage("");
    setMessageError(false);
    try {
      const { error } = await createClient().auth.updateUser({ password });
      if (error) {
        setMessageError(true);
        setMessage("{t("reset.submit")} سەرکەوتوو نەبوو. تکایە لینکی نوێ داوا بکە.");
      } else {
        setMessage("وشەی نهێنی بە سەرکەوتوویی گۆڕدرا.");
        window.setTimeout(() => window.location.replace("/dashboard"), 1200);
      }
    } catch {
      setMessageError(true);
      setMessage("هەڵەیەک ڕوویدا. تکایە دووبارە هەوڵ بدەرەوە.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main dir={direction} className="shakh-auth-page grid min-h-screen place-items-center px-4 py-10">
      <section className="w-full max-w-md rounded-3xl bg-white p-7 shadow-soft">
        <Link href="/login" className="font-bold text-shakh-blue">← {t("forgot.back")}</Link>
        <h1 className="mt-7 text-2xl font-black">{t("reset.title")}</h1>

        {ready === null ? (
          <p className="mt-4 text-sm text-slate-600">{t("reset.wait")}</p>
        ) : !ready ? (
          <div className="mt-4 space-y-3">
            <p className="text-sm text-slate-600">لینکی {t("reset.submit")} پشتڕاست نەکراوەتەوە یان بەسەرچووە.</p>
            <Link className="inline-block rounded-xl bg-shakh-orange px-4 py-3 font-bold text-white" href="/forgot-password">{t("reset.request")}</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="block text-sm font-bold">{t("auth.password")}
              <input required minLength={8} autoComplete="new-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"/>
            </label>
            <label className="block text-sm font-bold">{t("reset.confirm")}
              <input required minLength={8} autoComplete="new-password" type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"/>
            </label>
            <button disabled={busy} className="w-full rounded-xl bg-shakh-orange px-4 py-3 font-bold text-white disabled:opacity-50">
              {busy ? "{t("auth.wait")}" : "{t("reset.submit")}"}
            </button>
          </form>
        )}

        {message && <p role="status" aria-live="polite" className={`mt-4 rounded-xl p-3 text-sm ${messageError ? "bg-red-50 text-red-800" : "bg-blue-50 text-blue-800"}`}>{message}</p>}
      </section>
    </main>
  );
}
