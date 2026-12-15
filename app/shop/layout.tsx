import type { Metadata } from "next";
import { cookies } from "next/headers";

const descriptions = {
  ckb: "کاڵاکانی چێشتخانە، سوپەرمارکێت، گۆشت و سپیاتی و بەقالی لە شاخ ستۆر؛ بە ناوی کاڵا، دوکان و جۆری بازاڕ بگەڕێ.",
  ar: "منتجات المطاعم والسوبرماركت واللحوم والدواجن والبقالة في متجر شاخ؛ ابحث باسم المنتج أو المتجر أو نوع السوق.",
  en: "Browse restaurant, supermarket, meat and poultry, and grocery products on Shakh Store. Search by product, store, or marketplace category.",
};

export async function generateMetadata(): Promise<Metadata> {
  const cookieStore = await cookies();
  const savedLocale = cookieStore.get("shakh-language")?.value;
  const locale = savedLocale === "ar" || savedLocale === "en" ? savedLocale : "ckb";
  const titles = {
    ckb: "بازاڕ و گەڕانی کاڵاکان",
    ar: "السوق والبحث عن المنتجات",
    en: "Marketplace and product search",
  };
  const openGraphTitles = {
    ckb: "بازاڕی شاخ ستۆر",
    ar: "سوق متجر شاخ",
    en: "Shakh Store marketplace",
  };
  const alts = {
    ckb: "شاخ ستۆر – بازاڕی ئۆنلاین",
    ar: "متجر شاخ – سوق إلكتروني",
    en: "Shakh Store – online marketplace",
  };
  return {
    title: titles[locale],
    description: descriptions[locale],
    alternates: { canonical: "/shop" },
    openGraph: {
      title: openGraphTitles[locale],
      description: descriptions[locale],
      url: "https://www.daim-post.online/shop",
      images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: alts[locale] }],
    },
  };
}

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return children;
}
