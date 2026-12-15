"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useShakhLanguage } from "@/lib/i18n";

type Entry = {
  id: string;
  entry_type: string;
  amount_iqd: number;
  direction: string;
  note: string | null;
  created_at: string;
};

type Payout = {
  id: string;
  amount_iqd: number;
  status: string;
  payout_method: string;
  owner_paid_iqd: number | null;
  platform_share_iqd: number | null;
  created_at: string;
};

function formatIQD(value: number, locale: string) {
  return value.toLocaleString("en-US") + (locale === "en" ? " IQD" : " د.ع");
}

export default function WalletPage() {
  const { t, direction, locale } = useShakhLanguage();
  const [balance, setBalance] = useState(0);
  const [referralBalance, setReferralBalance] = useState(0);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [amount, setAmount] = useState("10000");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [payoutMethod, setPayoutMethod] = useState("fastpay");
  const [isRewardOwner, setIsRewardOwner] = useState(false);
  const [receipt, setReceipt] = useState<File | null>(null);
  const [requestBusy, setRequestBusy] = useState(false);
  const [payoutBusy, setPayoutBusy] = useState(false);

  const pendingReferral = useMemo(
    () => payouts.filter((item) => item.status === "pending").reduce((sum, item) => sum + Number(item.amount_iqd || 0), 0),
    [payouts]
  );
  const availableReferral = Math.max(0, referralBalance - pendingReferral);
  const ownerCashAmount = Math.floor(availableReferral * 0.75);
  const shakhShareAmount = availableReferral - ownerCashAmount;

  async function load() {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      window.location.href = "/login";
      return;
    }

    const [wallet, ledger, campaigns, payoutRows] = await Promise.all([
      supabase.from("wallets").select("balance_iqd,referral_balance_iqd").eq("user_id", user.id).maybeSingle(),
      supabase.from("wallet_ledger").select("id,entry_type,amount_iqd,direction,note,created_at")
        .eq("wallet_user_id", user.id).order("created_at", { ascending: false }).limit(40),
      supabase.from("reward_campaigns").select("id").eq("owner_user_id", user.id).limit(1),
      supabase.from("payout_requests")
        .select("id,amount_iqd,status,payout_method,owner_paid_iqd,platform_share_iqd,created_at")
        .eq("requester_user_id", user.id).order("created_at", { ascending: false }).limit(20),
    ]);

    if (wallet.error) throw wallet.error;
    if (ledger.error) throw ledger.error;
    if (campaigns.error) throw campaigns.error;
    if (payoutRows.error) throw payoutRows.error;

    setBalance(Number(wallet.data?.balance_iqd || 0));
    setReferralBalance(Number(wallet.data?.referral_balance_iqd || 0));
    setEntries((ledger.data || []) as Entry[]);
    setIsRewardOwner((campaigns.data || []).length > 0);
    setPayouts((payoutRows.data || []) as Payout[]);
  }

  useEffect(() => {
    load().catch(() => setMessage(t("wallet.loadError")));
  }, []);

  async function requestTopup() {
    if (!receipt) {
      setMessage(t("wallet.receiptRequired"));
      return;
    }
    if (!Number.isSafeInteger(Number(amount)) || Number(amount) <= 0) {
      setMessage(t("wallet.amountInvalid"));
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(receipt.type) || receipt.size > 5 * 1024 * 1024) {
      setMessage(t("wallet.receiptInvalid"));
      return;
    }

    setRequestBusy(true);
    const supabase = createClient();
    let path = "";
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error(t("wallet.loginAgain"));
      const ext = receipt.type === "application/pdf" ? "pdf"
        : receipt.type === "image/png" ? "png"
        : receipt.type === "image/webp" ? "webp" : "jpg";
      path = user.id + "/" + crypto.randomUUID() + "." + ext;

      const { error: uploadError } = await supabase.storage.from("wallet-receipts").upload(path, receipt, {
        contentType: receipt.type,
        upsert: false,
      });
      if (uploadError) throw uploadError;

      const { data: requestId, error } = await supabase.rpc("request_wallet_topup", {
        p_amount_iqd: Number(amount),
        ...(note ? { p_note: note } : {}),
        p_receipt_path: path,
      });
      if (error) throw error;
      if (requestId) {
        await supabase.functions.invoke("send-wallet-email", {
          body: { request_id: requestId, event: "topup_requested" },
        });
      }

      setMessage(t("wallet.topupSuccess"));
      setNote("");
      setReceipt(null);
      const fileInput = document.getElementById("wallet-receipt") as HTMLInputElement | null;
      if (fileInput) fileInput.value = "";
      await load();
    } catch (error) {
      if (path) await supabase.storage.from("wallet-receipts").remove([path]);
      setMessage(error instanceof Error ? error.message : t("wallet.topupError"));
    } finally {
      setRequestBusy(false);
    }
  }

  async function requestReferralPayout() {
    if (availableReferral <= 0) {
      setMessage(t("wallet.noPayoutAvailable"));
      return;
    }
    setPayoutBusy(true);
    setMessage("");
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("request_wallet_payout", {
        p_amount_iqd: availableReferral,
        p_method: payoutMethod,
        p_note: "داواکاری کاشکردنی تەواوی باڵانسی شێر و خەڵات",
      });
      if (error) throw error;
      setMessage(t("wallet.payoutSuccess"));
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("wallet.payoutError"));
    } finally {
      setPayoutBusy(false);
    }
  }

  return (
    <main dir={direction} className="shakh-route-wallet min-h-screen px-4 py-8">
      <div className="mx-auto max-w-3xl">
        <Link href="/dashboard" className="font-bold text-shakh-blue">← {t("wallet.back")}</Link>
        <h1 className="mt-6 text-3xl font-black">{t("wallet.title")}</h1>

        <section className="mt-6 rounded-3xl bg-gradient-to-l from-shakh-blue to-[#0e477b] p-7 text-white">
          <p className="text-blue-100">{t("wallet.total")}</p>
          <p className="mt-2 text-4xl font-black">{formatIQD(balance, locale)}</p>
          <p className="mt-3 text-sm text-blue-100">{t("wallet.note")}</p>
        </section>

        {message && <p role="status" className="mt-4 rounded-xl bg-blue-50 p-4 text-sm text-blue-800">{message}</p>}

        <section className="mt-6 rounded-2xl bg-white p-6 shadow-soft">
          <h2 className="text-xl font-black">{t("wallet.topupTitle")}</h2>
          <p className="mt-1 text-sm leading-7 text-slate-500">
            {t("wallet.topupDescription")}
          </p>
          <div className="mt-4 rounded-xl bg-orange-50 p-4 text-sm">
            <b>{t("wallet.transfer")}</b>
            <p className="mt-1 font-mono text-lg" dir="ltr">07736999576</p>
            <p className="mt-1 text-xs text-slate-600">{t("wallet.receiptNote")}</p>
          </div>
          <input type="number" min="1" value={amount} onChange={(event) => setAmount(event.target.value)}
            className="mt-4 w-full rounded-xl border p-3" placeholder={t("wallet.amountPlaceholder")}/>
          <input value={note} onChange={(event) => setNote(event.target.value)}
            placeholder={t("wallet.notePlaceholder")} className="mt-3 w-full rounded-xl border p-3"/>
          <label className="mt-3 block text-sm font-bold">
            {t("wallet.receiptLabel")}
            <input id="wallet-receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={(event) => setReceipt(event.target.files?.[0] || null)}
              className="mt-2 block w-full rounded-xl border p-3 text-sm font-normal"/>
          </label>
          {receipt && <p className="mt-2 text-xs text-green-700">{t("wallet.fileSelected")} {receipt.name}</p>}
          <button disabled={requestBusy || !receipt} onClick={() => void requestTopup()}
            className="mt-4 rounded-xl bg-shakh-orange px-5 py-3 font-bold text-white disabled:opacity-50">
            {requestBusy ? t("wallet.sending") : t("wallet.submitReceipt")}
          </button>
        </section>

        {isRewardOwner && (
          <section className="mt-6 overflow-hidden rounded-2xl border border-purple-200 bg-white shadow-soft">
            <div className="bg-gradient-to-l from-[#6d28d9] via-[#9333ea] to-[#f47721] p-5 text-white">
              <p className="text-sm font-bold text-purple-100">{t("wallet.rewardTitle")}</p>
              <h2 className="mt-1 text-3xl font-black">{formatIQD(referralBalance, locale)}</h2>
              <p className="mt-1 text-sm text-white/85">{t("wallet.rewardBalanceText")}</p>
            </div>
            <div className="space-y-4 p-5">
              <p className="text-sm leading-7 text-slate-600">
                {t("wallet.rewardDescription")}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-purple-50 p-3">
                  <p className="text-xs text-purple-700">{t("wallet.available")}</p>
                  <b className="mt-1 block text-lg text-purple-900">{formatIQD(availableReferral, locale)}</b>
                </div>
                <div className="rounded-xl bg-amber-50 p-3">
                  <p className="text-xs text-amber-700">{t("wallet.pending")}</p>
                  <b className="mt-1 block text-lg text-amber-900">{formatIQD(pendingReferral, locale)}</b>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <h3 className="font-black">{t("wallet.distribution")}</h3>
                <div className="mt-3 flex items-center justify-between text-sm">
                  <span>{t("wallet.you")}</span><b className="text-green-700">{formatIQD(ownerCashAmount, locale)}</b>
                </div>
                <div className="mt-2 flex items-center justify-between text-sm">
                  <span>{t("wallet.shakh")}</span><b>{formatIQD(shakhShareAmount, locale)}</b>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-orange-100">
                  <div className="h-full rounded-full bg-gradient-to-l from-green-500 to-emerald-600" style={{ width: "75%" }}/>
                </div>
                <p className="mt-2 text-xs leading-6 text-slate-500">
                  {t("wallet.example")}
                </p>
              </div>

              <label className="block text-sm font-bold">{t("wallet.payoutLocation")}
                <select value={payoutMethod} onChange={(event) => setPayoutMethod(event.target.value)}
                  className="mt-2 w-full rounded-xl border border-slate-200 p-3">
                  <option value="fastpay">FastPay</option>
                  <option value="fib">FIB</option>
                </select>
              </label>
              <button disabled={payoutBusy || availableReferral <= 0} onClick={() => void requestReferralPayout()}
                className="w-full rounded-xl bg-gradient-to-l from-[#6d28d9] to-[#f47721] px-5 py-3 font-black text-white shadow-md disabled:cursor-not-allowed disabled:opacity-45">
                {payoutBusy ? t("wallet.sending") : t("wallet.requestPayout")}
              </button>
            </div>

            {payouts.length > 0 && (
              <div className="border-t border-slate-100 p-5">
                <h3 className="font-black">{t("wallet.payoutHistory")}</h3>
                <div className="mt-3 space-y-3">
                  {payouts.map((item) => (
                    <div key={item.id} className="rounded-xl border border-slate-100 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <b>{formatIQD(Number(item.amount_iqd), locale)}</b>
                        <span className={item.status === "approved" ? "rounded-full bg-green-50 px-2 py-1 text-xs font-bold text-green-700" : item.status === "pending" ? "rounded-full bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700" : "rounded-full bg-red-50 px-2 py-1 text-xs font-bold text-red-700"}>
                          {t(`wallet.payoutStatus.${item.status}`) === `wallet.payoutStatus.${item.status}` ? item.status : t(`wallet.payoutStatus.${item.status}`)}
                        </span>
                      </div>
                      {item.status === "approved" && (
                        <p className="mt-2 text-xs text-slate-600">{t("wallet.ownerPaid")} {formatIQD(Number(item.owner_paid_iqd || 0), locale)} · {t("wallet.shakhShare")} {formatIQD(Number(item.platform_share_iqd || 0), locale)}</p>
                      )}
                      <p className="mt-1 text-xs text-slate-400">{new Date(item.created_at).toLocaleString(locale === "ckb" ? "ckb-IQ" : locale === "ar" ? "ar-IQ" : "en-US")} · {item.payout_method.toUpperCase()}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        <section className="mt-6 rounded-2xl bg-white p-6 shadow-soft">
          <h2 className="text-xl font-black">{t("wallet.ledger")}</h2>
          {entries.length === 0
            ? <p className="mt-4 text-sm text-slate-500">{t("wallet.noLedger")}</p>
            : entries.map((item) => (
              <div key={item.id} className="flex justify-between gap-3 border-b py-3">
                <div>
                  <b className="text-sm">{item.note || item.entry_type}</b>
                  <p className="text-xs text-slate-400">{new Date(item.created_at).toLocaleString(locale === "ckb" ? "ckb-IQ" : locale === "ar" ? "ar-IQ" : "en-US")}</p>
                </div>
                <b className={item.direction === "credit" ? "shrink-0 text-green-600" : "shrink-0 text-red-600"}>
                  {item.direction === "credit" ? "+" : "−"}{formatIQD(Number(item.amount_iqd), locale)}
                </b>
              </div>
            ))}
        </section>
      </div>
    </main>
  );
}
