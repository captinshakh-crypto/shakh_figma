import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ShakhLocale } from "@/lib/i18n";
import "./globals.css";
import "./premium-theme.css";
import { PwaRegister } from "@/components/pwa-register";
import { LanguageProvider } from "@/lib/i18n";
import NotificationsCenter from "@/components/notifications-center";
import MobileBottomNav from "@/components/mobile-bottom-nav";
import ShareAppButton from "@/components/share-app-button";
import PwaInstallCta from "@/components/pwa-install-cta";

const siteUrl = "https://www.daim-post.online";
const siteDescriptions = {
  ckb: "شاخ ستۆر (SHAKH STORE)، بازاڕی ئۆنلاین و خزمەتگوزاری گەیاندن لە کوردستان؛ چێشتخانە، سوپەرمارکێت، گۆشت و سپیاتی و بەقالی لە یەک پلاتفۆرمدا.",
  ar: "متجر شاخ (SHAKH STORE)، سوق إلكتروني وخدمة توصيل في كردستان؛ مطاعم وسوبرماركت ولحوم ودواجن وبقالة على منصة واحدة.",
  en: "Shakh Store (SHAKH STORE), an online marketplace and delivery service in Kurdistan for restaurants, supermarkets, meat and poultry shops, and groceries.",
};
const siteDescription = siteDescriptions.ckb;

export async function generateMetadata(): Promise<Metadata> {
  const cookieStore = await cookies();
  const savedLocale = cookieStore.get("shakh-language")?.value;
  const locale = savedLocale === "ar" || savedLocale === "en" ? savedLocale : "ckb";
  const titles = {
    ckb: "Shakh | بازاڕی ئۆنلاین و گەیاندن",
    ar: "شاخ | السوق الإلكتروني والتوصيل",
    en: "Shakh | Online marketplace and delivery",
  };
  const descriptions = siteDescriptions;
  const title = titles[locale];
  const description = descriptions[locale];
  return {
    metadataBase: new URL(siteUrl),
    title: { default: title, template: "%s | Shakh" },
    description,
    applicationName: "Shakh",
    alternates: { canonical: "/" },
    keywords: [
      "SHAKH STORE", "SHAKH", "شاخ ستۆر", "شاخ", "Shakh Store", "Shakh Stor",
      "بازاڕی ئۆنلاین", "گەیاندن", "داواکاری خواردن", "چێشتخانە", "سوپەرمارکێت",
      "گۆشت و سپیاتی", "بەقالی", "كردستان", "كردستان", "Iraq",
      "online marketplace", "food delivery Kurdistan", "Shakh app", "online shopping Iraq", "food delivery Erbil",
    ],
    openGraph: {
      type: "website",
      locale: locale === "en" ? "en_US" : locale === "ar" ? "ar_IQ" : "ckb_IQ",
      url: siteUrl,
      siteName: "Shakh",
      title,
      description,
      images: [{
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: locale === "en" ? "Shakh online marketplace and delivery" : locale === "ar" ? "شاخ – سوق إلكتروني وخدمة توصيل" : "شاخ – بازاڕی ئۆنلاین و گەیاندن",
      }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/opengraph-image"],
    },
    robots: { index: true, follow: true },
    manifest: "/manifest.webmanifest",
    appleWebApp: { capable: true, title: "Shakh", statusBarStyle: "default" },
    icons: {
      icon: [
        { url: "/icon-192", sizes: "192x192", type: "image/png" },
        { url: "/icon", sizes: "512x512", type: "image/png" },
      ],
      shortcut: [{ url: "/icon-192", sizes: "192x192", type: "image/png" }],
      apple: [{ url: "/apple-icon", sizes: "180x180", type: "image/png" }],
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#F47721",
  width: "device-width",
  initialScale: 1,
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": siteUrl + "#organization",
      name: "شاخ ستۆر",
      alternateName: ["SHAKH STORE", "SHAKH", "Shakh Store"],
      url: siteUrl,
      logo: siteUrl + "/icon",
      description: siteDescription,
    },
    {
      "@type": "WebSite",
      "@id": siteUrl + "#website",
      url: siteUrl,
      name: "شاخ ستۆر",
      inLanguage: ["ckb-IQ", "ar-IQ", "en-US"],
      publisher: { "@id": siteUrl + "#organization" },
    },
    {
      "@type": "WebApplication",
      "@id": siteUrl + "#webapp",
      name: "Shakh",
      alternateName: ["شاخ ستۆر", "SHAKH STORE"],
      url: siteUrl,
      applicationCategory: "ShoppingApplication",
      operatingSystem: "Web browser",
      browserRequirements: "Requires JavaScript and a modern web browser",
      description: siteDescription,
      image: siteUrl + "/opengraph-image",
      isAccessibleForFree: true,
    },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const savedLocale = cookieStore.get("shakh-language")?.value;
  const initialLocale: ShakhLocale = savedLocale === "ar" || savedLocale === "en" ? savedLocale : "ckb";
  const initialDirection = initialLocale === "en" ? "ltr" : "rtl";
  return (
    <html lang={initialLocale} dir={initialDirection}>
      <body className="shakh-premium">
        <LanguageProvider initialLocale={initialLocale}>
        <script
          dangerouslySetInnerHTML={{
            __html: 'window.addEventListener("beforeinstallprompt",function(event){event.preventDefault();window.__shakhInstallPrompt=event;window.dispatchEvent(new Event("shakh:installprompt"));});',
          }}
        />
        <PwaRegister />
        <NotificationsCenter />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        {children}
        <PwaInstallCta compact />
        <ShareAppButton />
        <MobileBottomNav />
        </LanguageProvider>
      </body>
    </html>
  );
}
