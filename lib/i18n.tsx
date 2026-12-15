"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

export type ShakhLocale = "ckb" | "ar" | "en";
type Messages = Record<string, string>;

const messages: Record<ShakhLocale, Messages> = {
  ckb: {
    language: "زمان", home: "سەرەتا", marketplace: "بازاڕ", stores: "دوکانەکان", benefits: "تایبەتمەندییەکان",
    support: "پشتگیری", search: "گەڕان", cart: "سەبەتە", account: "هەژمار", dashboard: "داشبۆرد",
    logout: "دەرچوون لە هەژمار", help: "یارمەتی", main: "سەرەکی", system: "بەڕێوەبردنی سیستەم",
    work: "کار و خزمەتگوزاری", finance: "هەژمار و دارایی", notifications: "ئاگادارییەکان",
    welcome: "بەخێربێیت", backHome: "گەڕانەوە بۆ سەرەکی شاخ", panel: "پانێڵی بەڕێوەبردن",
  },
  ar: {
    language: "اللغة", home: "الرئيسية", marketplace: "السوق", stores: "المتاجر", benefits: "المميزات",
    support: "الدعم", search: "بحث", cart: "السلة", account: "الحساب", dashboard: "لوحة التحكم",
    logout: "تسجيل الخروج", help: "المساعدة", main: "الرئيسية", system: "إدارة النظام",
    work: "العمل والخدمات", finance: "الحساب والمالية", notifications: "الإشعارات",
    welcome: "مرحباً بك", backHome: "العودة إلى صفحة شاخ الرئيسية", panel: "لوحة الإدارة",
  },
  en: {
    language: "Language", home: "Home", marketplace: "Marketplace", stores: "Stores", benefits: "Features",
    support: "Support", search: "Search", cart: "Cart", account: "Account", dashboard: "Dashboard",
    logout: "Sign out", help: "Help", main: "Main", system: "System management",
    work: "Work & services", finance: "Account & finance", notifications: "Notifications",
    welcome: "Welcome", backHome: "Back to Shakh home", panel: "Control panel",
  },
};

type LanguageContextValue = {
  locale: ShakhLocale;
  direction: "rtl" | "ltr";
  setLocale: (locale: ShakhLocale) => void;
  t: (key: string) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);
const STORAGE_KEY = "shakh-language";

export function LanguageProvider({ children, initialLocale = "ckb" }: { children: ReactNode; initialLocale?: ShakhLocale }) {
  const [locale, setLocaleState] = useState<ShakhLocale>(initialLocale);

  const setLocale = useCallback((next: ShakhLocale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
      document.cookie = `${STORAGE_KEY}=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    } catch { /* Locale still changes for this session if storage is unavailable. */ }
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY) || document.cookie.match(/(?:^|; )shakh-language=(ckb|ar|en)/)?.[1];
      if (saved === "ckb" || saved === "ar" || saved === "en") setLocaleState(saved);
    } catch { /* Use the server-provided default locale. */ }
  }, []);

  useEffect(() => {
    const direction = locale === "en" ? "ltr" : "rtl";
    document.documentElement.lang = locale === "ckb" ? "ckb" : locale;
    document.documentElement.dir = direction;
    document.documentElement.dataset.locale = locale;
  }, [locale]);

  const value = useMemo<LanguageContextValue>(() => ({
    locale,
    direction: locale === "en" ? "ltr" : "rtl",
    setLocale,
    t: (key: string) => messages[locale][key] || messages.ckb[key] || key,
  }), [locale, setLocale]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useShakhLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useShakhLanguage must be used inside LanguageProvider");
  return value;
}
