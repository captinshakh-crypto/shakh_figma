"use client";

import Link from "next/link";
import ShakhBrand from "@/components/shakh-brand";
import AccountDeletionClient from "@/components/account-deletion-client";
import { useShakhLanguage } from "@/lib/i18n";

export default function DeleteAccountPageContent() {
  const { t, direction } = useShakhLanguage();
  return (
    <main dir={direction} className="shakh-content-page min-h-screen bg-[#f5f8fc] text-[#102f49]">
      <header className="border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <ShakhBrand size="md" />
          <Link href="/" className="rounded-xl bg-[#0a3157] px-4 py-2.5 text-sm font-bold text-white">{t("deleteAccount.back")}</Link>
        </div>
      </header>
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="rounded-3xl bg-[#0a3157] p-6 text-white sm:p-9">
          <p className="text-xs font-black tracking-widest text-[#ffb36f]">SHAKH STORE · ACCOUNT</p>
          <h1 className="mt-3 text-3xl font-black sm:text-4xl">{t("deleteAccount.title")}</h1>
          <p className="mt-3 text-sm leading-8 text-blue-100">{t("deleteAccount.intro")}</p>
        </div>
        <AccountDeletionClient />
        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-black text-[#0a3157]">{t("deleteAccount.whatHappens")}</h2>
          <ul className="mt-3 list-disc space-y-2 pr-5 text-sm leading-7 text-slate-600">
            <li>{t("deleteAccount.bullet1")}</li>
            <li>{t("deleteAccount.bullet2")}</li>
            <li>{t("deleteAccount.bullet3")}</li>
          </ul>
          <p className="mt-4 text-sm leading-7 text-slate-600">{t("deleteAccount.reviewNote")}</p>
        </section>
        <p className="mt-5 text-center text-sm text-slate-500">
          {t("deleteAccount.privacyText")} <Link href="/privacy" className="font-black text-[#1769aa] underline">{t("deleteAccount.privacyLink")}</Link> {t("deleteAccount.read")}
        </p>
      </div>
    </main>
  );
}
