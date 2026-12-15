"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

export type ShakhLocale = "ckb" | "ar" | "en";
type Messages = Record<string, string>;

const messages: Record<ShakhLocale, Messages> = {
  ckb: {
    mobileNavigation: "ناڤیگەیشنی مۆبایل", "سەرەتا": "سەرەتا", "بازاڕ": "بازاڕ", "سەبەتە": "سەبەتە", "ئاگاداری": "ئاگاداری", "داشبۆرد": "داشبۆرد", "چوونەژوورەوە": "چوونەژوورەوە", "ئەدمین": "ئەدمین", language: "زمان", home: "سەرەتا", marketplace: "بازاڕ", stores: "دوکانەکان", benefits: "تایبەتمەندییەکان",
    support: "پشتگیری", search: "گەڕان", cart: "سەبەتە", account: "هەژمار", dashboard: "داشبۆرد",
    logout: "دەرچوون لە هەژمار", help: "یارمەتی", main: "سەرەکی", system: "بەڕێوەبردنی سیستەم",
    work: "کار و خزمەتگوزاری", finance: "هەژمار و دارایی", notifications: "ئاگادارییەکان",
    welcome: "بەخێربێیت", backHome: "گەڕانەوە بۆ سەرەکی شاخ", panel: "پانێڵی بەڕێوەبردن",
  },
  ar: {
    mobileNavigation: "التنقل على الهاتف", "سەرەتا": "الرئيسية", "بازاڕ": "السوق", "سەبەتە": "السلة", "ئاگاداری": "الإشعارات", "داشبۆرد": "لوحة التحكم", "چوونەژوورەوە": "تسجيل الدخول", "ئەدمین": "المشرف", language: "اللغة", home: "الرئيسية", marketplace: "السوق", stores: "المتاجر", benefits: "المميزات",
    support: "الدعم", search: "بحث", cart: "السلة", account: "الحساب", dashboard: "لوحة التحكم",
    logout: "تسجيل الخروج", help: "المساعدة", main: "الرئيسية", system: "إدارة النظام",
    work: "العمل والخدمات", finance: "الحساب والمالية", notifications: "الإشعارات",
    welcome: "مرحباً بك", backHome: "العودة إلى صفحة شاخ الرئيسية", panel: "لوحة الإدارة",
    "سوپەر ئەدمین": "المشرف العام", "کاپتن": "مندوب التوصيل", "کڕیار": "العميل", "سوپەرمارکێت": "سوبرماركت", "چێشتخانە": "مطعم", "گۆشت و سپیاتی": "اللحوم والدواجن", "بەقالی": "بقالة",
    "پوختەی سوپەر ئەدمین": "ملخص المشرف العام", "شاخ ستۆر و بەرهەمەکان": "متجر شاخ والمنتجات", "پۆست و کاڵاکان": "المنشورات والمنتجات",
    "پرێنتی تیڕۆپشکی خەڵات": "قسائم المكافآت", "ڕیکلامی Hero": "إعلانات الواجهة", "بڵاوکردنەوە لە TikTok": "النشر على تيك توك",
    "چاودێری و چارەسەری خۆکار": "المراقبة والمعالجة التلقائية", "کاتەگۆرییەکان": "الفئات", "ئۆردەرەکانی شاخ ستۆر": "طلبات متجر شاخ",
    "هەموو داواکارییەکان": "جميع الطلبات", "کاپتنەکان": "مندوبو التوصيل", "داواکارییەکانی کاپتن": "طلبات مندوبي التوصيل",
    "بەکارهێنەران و ڕۆڵەکان": "المستخدمون والأدوار", "زۆنەکانی گەیاندن": "مناطق التوصيل", "داواکارییەکان": "الطلبات",
    "زۆنی گەیاندن": "منطقة التوصيل", "گەیاندنەکان": "عمليات التوصيل", "مێژووی داواکارییەکان": "سجل الطلبات",
    "داواکارییەکانم": "طلباتي", "جزدان و مامەڵەکان": "المحفظة والمعاملات", "شێر و خەڵات": "المشاركة والمكافآت",
    "پڕۆفایل و هەژمار": "الملف الشخصي والحساب", "داشبۆردی شاخ": "لوحة تحكم شاخ", "بەکارهێنەر": "مستخدم",
    "سەرەکی": "الرئيسية", "بەڕێوەبردنی سیستەم": "إدارة النظام", "کار و خزمەتگوزاری": "العمل والخدمات",
    "هەژمار و دارایی": "الحساب والمالية", "مینۆ": "القائمة", "یارمەتی": "المساعدة",
  },
  en: {
    mobileNavigation: "Mobile navigation", "سەرەتا": "Home", "بازاڕ": "Marketplace", "سەبەتە": "Cart", "ئاگاداری": "Notifications", "داشبۆرد": "Dashboard", "چوونەژوورەوە": "Sign in", "ئەدمین": "Admin", language: "Language", home: "Home", marketplace: "Marketplace", stores: "Stores", benefits: "Features",
    support: "Support", search: "Search", cart: "Cart", account: "Account", dashboard: "Dashboard",
    logout: "Sign out", help: "Help", main: "Main", system: "System management",
    work: "Work & services", finance: "Account & finance", notifications: "Notifications",
    welcome: "Welcome", backHome: "Back to Shakh home", panel: "Control panel",
    "سوپەر ئەدمین": "Super admin", "کاپتن": "Captain", "کڕیار": "Customer", "سوپەرمارکێت": "Supermarket", "چێشتخانە": "Restaurant", "گۆشت و سپیاتی": "Meat & poultry", "بەقالی": "Grocery",
    "پوختەی سوپەر ئەدمین": "Admin overview", "شاخ ستۆر و بەرهەمەکان": "Shakh Store & products", "پۆست و کاڵاکان": "Posts & products",
    "پرێنتی تیڕۆپشکی خەڵات": "Reward tickets", "ڕیکلامی Hero": "Hero advertisements", "بڵاوکردنەوە لە TikTok": "TikTok publishing",
    "چاودێری و چارەسەری خۆکار": "System monitoring", "کاتەگۆرییەکان": "Categories", "ئۆردەرەکانی شاخ ستۆر": "Shakh Store orders",
    "هەموو داواکارییەکان": "All orders", "کاپتنەکان": "Captains", "داواکارییەکانی کاپتن": "Captain applications",
    "بەکارهێنەران و ڕۆڵەکان": "Users & roles", "زۆنەکانی گەیاندن": "Delivery zones", "داواکارییەکان": "Orders",
    "زۆنی گەیاندن": "Delivery zone", "گەیاندنەکان": "Deliveries", "مێژووی داواکارییەکان": "Order history",
    "داواکارییەکانم": "My orders", "جزدان و مامەڵەکان": "Wallet & transactions", "شێر و خەڵات": "Share & rewards",
    "پڕۆفایل و هەژمار": "Profile & account", "داشبۆردی شاخ": "Shakh dashboard", "بەکارهێنەر": "User",
    "سەرەکی": "Main", "بەڕێوەبردنی سیستەم": "System management", "کار و خزمەتگوزاری": "Work & services",
    "هەژمار و دارایی": "Account & finance", "مینۆ": "Menu", "یارمەتی": "Help",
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
