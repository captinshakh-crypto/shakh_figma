"use client";

import Link from "next/link";
import ShakhBrand from "@/components/shakh-brand";
import { useShakhLanguage } from "@/lib/i18n";

export default function PrivacyPolicyContent() {
  const { t, direction } = useShakhLanguage();
  const sections = [
    { title: t("privacy.s1.title"), paragraphs: [t("privacy.s1.p1"), t("privacy.s1.p2")] },
    { title: t("privacy.s2.title"), paragraphs: [t("privacy.s2.p1"), t("privacy.s2.p2"), t("privacy.s2.p3"), t("privacy.s2.p4"), t("privacy.s2.p5"), t("privacy.s2.p6")] },
    { title: t("privacy.s3.title"), paragraphs: [t("privacy.s3.p1"), t("privacy.s3.p2")] },
    { title: t("privacy.s4.title"), paragraphs: [t("privacy.s4.p1")] },
    { title: t("privacy.s5.title"), paragraphs: [t("privacy.s5.p1"), t("privacy.s5.p2"), t("privacy.s5.p3")] },
    { title: t("privacy.s6.title"), paragraphs: [t("privacy.s6.p1"), t("privacy.s6.p2")] },
    { title: t("privacy.s7.title"), paragraphs: [t("privacy.s7.p1"), t("privacy.s7.p2")] },
    { title: t("privacy.s8.title"), paragraphs: [t("privacy.s8.p1")] },
  ];

  return (
    <main dir={direction} className="shakh-content-page min-h-screen bg-[#f5f8fc] text-[#102f49]">
      <header className="border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <ShakhBrand size="md" />
          <Link href="/" className="rounded-xl bg-[#0a3157] px-4 py-2.5 text-sm font-bold text-white">{t("privacy.back")}</Link>
        </div>
      </header>
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="rounded-3xl bg-[#0a3157] p-6 text-white sm:p-9">
          <p className="text-xs font-black tracking-widest text-[#ffb36f]">SHAKH STORE · PRIVACY</p>
          <h1 className="mt-3 text-3xl font-black sm:text-4xl">{t("privacy.title")}</h1>
          <p className="mt-3 text-sm leading-8 text-blue-100">{t("privacy.description")}</p>
          <p className="mt-3 text-xs font-bold text-blue-200">{t("privacy.updated")}</p>
        </div>
        <div className="mt-5 space-y-4">
          {sections.map((section) => (
            <section key={section.title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
              <h2 className="text-lg font-black text-[#0a3157]">{section.title}</h2>
              <div className="mt-3 space-y-3">
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph} className="text-sm leading-8 text-slate-600">{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
        <section className="mt-5 rounded-2xl bg-orange-50 p-5 sm:p-7">
          <h2 className="text-lg font-black text-[#9a3b08]">{t("privacy.contactTitle")}</h2>
          <p className="mt-2 text-sm leading-8 text-slate-700">{t("privacy.contactBody")}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href="/delete-account" className="rounded-xl bg-[#f47721] px-4 py-3 text-sm font-black text-white">{t("privacy.deleteAccount")}</Link>
            <a href="https://wa.me/9647504796924" target="_blank" rel="noopener noreferrer" className="rounded-xl border border-orange-200 bg-white px-4 py-3 text-sm font-black text-[#9a3b08]">{t("privacy.support")}</a>
          </div>
        </section>
      </div>
    </main>
  );
}
