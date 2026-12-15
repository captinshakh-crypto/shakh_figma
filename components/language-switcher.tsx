"use client";

import { Languages } from "lucide-react";
import { useShakhLanguage, type ShakhLocale } from "@/lib/i18n";

export default function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale, t } = useShakhLanguage();
  return (
    <label className={compact
      ? "inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-2 text-xs font-bold text-white"
      : "inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 shadow-sm"}>
      <Languages size={16} aria-hidden="true" />
      <span className="sr-only">{t("language")}</span>
      <select
        aria-label={t("language")}
        value={locale}
        onChange={(event) => setLocale(event.target.value as ShakhLocale)}
        className="max-w-[112px] cursor-pointer bg-transparent outline-none"
      >
        <option value="ckb">کوردی</option>
        <option value="ar">العربية</option>
        <option value="en">English</option>
      </select>
    </label>
  );
}
