import type { Metadata } from "next";
import Link from "next/link";
import ShakhBrand from "@/components/shakh-brand";
import AccountDeletionClient from "@/components/account-deletion-client";

export const metadata: Metadata = {
  title: "سڕینەوەی هەژمار",
  description: "داوای سڕینەوەی هەژمار و زانیاریی کەسی لە شاخ ستۆر بکە.",
  alternates: { canonical: "/delete-account" },
  robots: { index: true, follow: true },
};

export default function DeleteAccountPage() {
  return (
    <main dir="rtl" className="shakh-rebuilt-page shakh-page-delete-account shakh-content-page min-h-screen bg-[#f5f8fc] text-[#102f49]" data-shakh-route="delete-account">
      <header className="border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <ShakhBrand size="md" />
          <Link href="/" className="rounded-xl bg-[#0a3157] px-4 py-2.5 text-sm font-bold text-white">گەڕانەوە بۆ سەرەتا</Link>
        </div>
      </header>
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="rounded-3xl bg-[#0a3157] p-6 text-white sm:p-9">
          <p className="text-xs font-black tracking-widest text-[#ffb36f]">SHAKH STORE · ACCOUNT</p>
          <h1 className="mt-3 text-3xl font-black sm:text-4xl">داواکاری سڕینەوەی هەژمار</h1>
          <p className="mt-3 text-sm leading-8 text-blue-100">دەتوانیت لەو پەڕەیەوە داوای سڕینەوەی هەژمار و زانیاریی پەیوەندیدار بە هەژمارەکەت بکەیت. ئەم پەڕەیە بەبێ دامەزراندنی ئەپیش دەستپێگەیشتن پێی هەیە.</p>
        </div>

        <AccountDeletionClient />

        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-black text-[#0a3157]">لە کاتی سڕینەوەدا چی ڕوودەدات؟</h2>
          <ul className="mt-3 list-disc space-y-2 pr-5 text-sm leading-7 text-slate-600">
            <li>زانیاریی ناسنامە و پڕۆفایل، ژمارەی مۆبایل، ناونیشان و شوێنی GPS کە پێویستیان بە هەڵگرتن نەماوە دەسڕدرێنەوە یان دەکرێنە ناشناس.</li>
            <li>زانیارییەکانی دوکان، پۆست و وێنەی بارکراو، Push subscriptions و زانیاریی پەیوەندیدار بە خزمەتگوزاری لە پێداچوونەوەدا دەخرێنە بەر.</li>
            <li>مێژووی ئۆردەر، مامەڵەی جزدان، وەسڵ و تۆماری ژمێریاری دەتوانن بەو ئەندازەیە بمێننەوە کە بۆ تەواوکردنی مامەڵە، چارەسەری ناکۆکی، پاراستن لە ساختەکاری یان پابەندبوون بە یاسا پێویست بێت؛ دەستگەیشتن بەوانە سنووردار دەکرێت.</li>
          </ul>
          <p className="mt-4 text-sm leading-7 text-slate-600">داواکارییەکە بە دەستی لەلایەن سوپەر ئەدمینەوە پێداچوونەوەی بۆ دەکرێت. تا پێداچوونەوە تەواو نەبێت، داواکارییەکە بە مانای سڕینەوەی خۆکاری و دەستبەجێ نییە.</p>
        </section>

        <p className="mt-5 text-center text-sm text-slate-500">بۆ وردەکاریی زیاتر، <Link href="/privacy" className="font-black text-[#38A9F5] underline">سیاسەتی پاراستنی تایبەتمەندی</Link> بخوێنەوە.</p>
      </div>
    </main>
  );
}
