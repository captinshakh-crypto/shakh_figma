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
    "auth.welcome": "بەخێربێیتەوە",
    "auth.create": "هەژماری شاخ دروست بکە",
    "auth.intro": "بۆ بەکارهێنانی بازاڕ و گەیاندن بچۆ ژوورەوە.",
    "auth.fullName": "ناوی تەواو",
    "auth.email": "ئیمەیڵ",
    "auth.password": "وشەی نهێنی",
    "auth.forgot": "وشەی نهێنیت لەبیرکردووە؟",
    "auth.wait": "تکایە چاوەڕێ بکە...",
    "auth.signIn": "چوونەژوورەوە",
    "auth.signUp": "دروستکردنی هەژمار",
    "auth.or": "یان",
    "auth.google": "بەردەوام بە Google",
    "auth.sendReset": "ناردنی لینکی گۆڕینی وشەی نهێنی",
    "auth.noAccount": "هەژمارت نییە؟ هەژمار دروست بکە",
    "auth.hasAccount": "پێشتر هەژمارت هەیە؟ بچۆ ژوورەوە",
    "auth.privacy": "سیاسەتی پاراستنی تایبەتمەندی",
    "auth.deleteAccount": "سڕینەوەی هەژمار",
    "forgot.back": "گەڕانەوە بۆ چوونەژوورەوە",
    "forgot.title": "گەڕاندنەوەی وشەی نهێنی",
    "forgot.intro": "ئیمەیڵەکەت بنووسە بۆ ناردنی لینکی گۆڕینی وشەی نهێنی.",
    "forgot.send": "ناردنی لینک",
    "reset.title": "دانانی وشەی نهێنیی نوێ",
    "reset.wait": "تکایە چاوەڕێ بکە، لینکی گۆڕینی وشەی نهێنی پشتڕاست دەکرێتەوە...",
    "reset.confirm": "دووبارە وشەی نهێنی",
    "reset.submit": "گۆڕینی وشەی نهێنی",
    "reset.request": "داواکردنی لینکی نوێ",
    "support.title": "بەشی پشتگیری",
    "support.intro": "ئێمە ئامادەین یارمەتیت بدەین. بۆ پرسیار و کێشەکانی بەکارهێنان، داواکاری و خزمەتگوزارییەکانی شاخ ستۆر پەیوەندیمان پێوە بکە.",
    "support.back": "گەڕانەوە بۆ سەرەتا",
    "support.market": "گەڕان لە بازاڕ",
    "notice.title": "ئاگادارییەکان",
    "notice.unread": "ئاگاداری نەخوێندراوە",
    "notice.realtimeOn": "پەیوەندی ڕاستەوخۆ چالاکە",
    "notice.realtimeError": "پەیوەندی ڕاستەوخۆ پچڕاوە",
    "notice.realtimeWait": "پەیوەندی ڕاستەوخۆ دەبەسترێت",
    "notice.soundOn": "دەنگ چالاکە",
    "notice.soundEnable": "بۆ دەنگ، دوگمەی دەنگ چالاک بکە",
    "notice.markAll": "خوێندنەوەی هەموو",
    "notice.pushTitle": "ئاگادارکردنەوە لە کاتی داخستنی ئەپ",
    "notice.pushOn": "Push چالاکە",
    "notice.permissionDenied": "مۆڵەتی وێبگەڕ ڕەتکراوەتەوە",
    "notice.unsupported": "ئەم وێبگەڕە پشتگیری ناکات",
    "notice.enableHint": "بۆ وەرگرتنی ئاگاداری، چالاکی بکە",
    "notice.disable": "ناچالاککردن",
    "notice.enable": "چالاککردن",
    "notice.retry": "دووبارە هەوڵبدەوە",
    "notice.unavailable": "ئێستا ئاگادارییەکان بەردەست نین.",
    "notice.empty": "هیچ ئاگادارییەک نییە.",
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
    "auth.welcome": "مرحباً بعودتك",
    "auth.create": "أنشئ حساباً في شاخ",
    "auth.intro": "سجّل الدخول لاستخدام السوق وخدمات التوصيل.",
    "auth.fullName": "الاسم الكامل",
    "auth.email": "البريد الإلكتروني",
    "auth.password": "كلمة المرور",
    "auth.forgot": "هل نسيت كلمة المرور؟",
    "auth.wait": "يرجى الانتظار...",
    "auth.signIn": "تسجيل الدخول",
    "auth.signUp": "إنشاء حساب",
    "auth.or": "أو",
    "auth.google": "المتابعة باستخدام Google",
    "auth.sendReset": "إرسال رابط إعادة تعيين كلمة المرور",
    "auth.noAccount": "ليس لديك حساب؟ أنشئ حساباً",
    "auth.hasAccount": "لديك حساب بالفعل؟ سجّل الدخول",
    "auth.privacy": "سياسة الخصوصية",
    "auth.deleteAccount": "حذف الحساب",
    "forgot.back": "العودة إلى تسجيل الدخول",
    "forgot.title": "استعادة كلمة المرور",
    "forgot.intro": "أدخل بريدك الإلكتروني لإرسال رابط إعادة تعيين كلمة المرور.",
    "forgot.send": "إرسال الرابط",
    "reset.title": "تعيين كلمة مرور جديدة",
    "reset.wait": "يرجى الانتظار، جارٍ التحقق من رابط إعادة تعيين كلمة المرور...",
    "reset.confirm": "أعد إدخال كلمة المرور",
    "reset.submit": "تغيير كلمة المرور",
    "reset.request": "طلب رابط جديد",
    "support.title": "مركز الدعم",
    "support.intro": "نحن هنا لمساعدتك. تواصل معنا بشأن الأسئلة ومشكلات الاستخدام والطلبات وخدمات متجر شاخ.",
    "support.back": "العودة إلى الرئيسية",
    "support.market": "تصفح السوق",
    "notice.title": "الإشعارات",
    "notice.unread": "إشعار غير مقروء",
    "notice.realtimeOn": "الاتصال المباشر نشط",
    "notice.realtimeError": "انقطع الاتصال المباشر",
    "notice.realtimeWait": "جارٍ الاتصال المباشر",
    "notice.soundOn": "الصوت مفعّل",
    "notice.soundEnable": "فعّل زر الصوت لسماع التنبيهات",
    "notice.markAll": "تحديد الكل كمقروء",
    "notice.pushTitle": "الإشعارات عند إغلاق التطبيق",
    "notice.pushOn": "إشعارات Push مفعّلة",
    "notice.permissionDenied": "تم رفض إذن المتصفح",
    "notice.unsupported": "هذا المتصفح لا يدعم هذه الميزة",
    "notice.enableHint": "فعّلها لاستلام الإشعارات",
    "notice.disable": "تعطيل",
    "notice.enable": "تفعيل",
    "notice.retry": "إعادة المحاولة",
    "notice.unavailable": "الإشعارات غير متاحة حالياً.",
    "notice.empty": "لا توجد إشعارات.",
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
    "auth.welcome": "Welcome back",
    "auth.create": "Create your Shakh account",
    "auth.intro": "Sign in to use the marketplace and delivery services.",
    "auth.fullName": "Full name",
    "auth.email": "Email",
    "auth.password": "Password",
    "auth.forgot": "Forgot your password?",
    "auth.wait": "Please wait...",
    "auth.signIn": "Sign in",
    "auth.signUp": "Create account",
    "auth.or": "or",
    "auth.google": "Continue with Google",
    "auth.sendReset": "Send password reset link",
    "auth.noAccount": "Don't have an account? Create one",
    "auth.hasAccount": "Already have an account? Sign in",
    "auth.privacy": "Privacy policy",
    "auth.deleteAccount": "Delete account",
    "forgot.back": "Back to sign in",
    "forgot.title": "Reset your password",
    "forgot.intro": "Enter your email to receive a password reset link.",
    "forgot.send": "Send link",
    "reset.title": "Set a new password",
    "reset.wait": "Please wait while we verify your password reset link...",
    "reset.confirm": "Confirm password",
    "reset.submit": "Change password",
    "reset.request": "Request a new link",
    "support.title": "Support center",
    "support.intro": "We're here to help. Contact us with questions or issues about using Shakh Store, orders, and services.",
    "support.back": "Back to home",
    "support.market": "Browse marketplace",
    "notice.title": "Notifications",
    "notice.unread": "unread notifications",
    "notice.realtimeOn": "Live connection is active",
    "notice.realtimeError": "Live connection disconnected",
    "notice.realtimeWait": "Connecting to live updates",
    "notice.soundOn": "Sound is on",
    "notice.soundEnable": "Enable sound to hear alerts",
    "notice.markAll": "Mark all as read",
    "notice.pushTitle": "Notifications when the app is closed",
    "notice.pushOn": "Push notifications are enabled",
    "notice.permissionDenied": "Browser permission was denied",
    "notice.unsupported": "This browser does not support push notifications",
    "notice.enableHint": "Enable to receive notifications",
    "notice.disable": "Disable",
    "notice.enable": "Enable",
    "notice.retry": "Try again",
    "notice.unavailable": "Notifications are unavailable right now.",
    "notice.empty": "No notifications.",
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
