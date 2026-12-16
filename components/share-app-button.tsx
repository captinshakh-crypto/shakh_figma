"use client";

import { useState } from "react";
import { Share2, Check, Copy } from "lucide-react";
import { copyProductLink, shareProductToTikTok } from "@/lib/share-to-tiktok";

function getPublicShareUrl() {
  const current = new URL(window.location.href);
  const canonicalOrigin = "https://www.daim-post.online";
  const privatePrefixes = ["/dashboard", "/cart", "/login", "/forgot-password", "/reset-password", "/auth"];
  const isPrivate = privatePrefixes.some((prefix) =>
    current.pathname === prefix || current.pathname.startsWith(prefix + "/")
  );
  const target = new URL(isPrivate ? "/" : current.pathname + current.search, canonicalOrigin);
  target.searchParams.set("shakh_share", "1");
  return target.toString();
}

async function copyText(value: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }
  const field = document.createElement("textarea");
  field.value = value;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.appendChild(field);
  field.select();
  const copied = document.execCommand("copy");
  field.remove();
  if (!copied) throw new Error("Copy was not available");
}

export default function ShareAppButton() {
  const [status, setStatus] = useState<"idle" | "shared" | "copied" | "error">("idle");

  async function share() {
    const url = getPublicShareUrl();
    const caption = "شاخ ستۆر – بازاڕی ئۆنلاین و گەیاندنی چێشتخانە، سوپەرمارکێت، گۆشت و سپیاتی و بەقالی.";
    const imageUrl = new URL("/opengraph-image", window.location.origin).toString();
    setStatus("idle");
    try {
      const result = await shareProductToTikTok({
        title: "SHAKH STORE | شاخ ستۆر",
        caption,
        url,
        imageUrl,
      });
      if (result === "cancelled") return;
      setStatus(result === "copied" ? "copied" : "shared");
    } catch {
      try { await copyText(url); setStatus("copied"); }
      catch { setStatus("error"); }
    }
  }

  async function copyAppLink() {
    try {
      await copyProductLink(getPublicShareUrl());
      setStatus("copied");
    } catch {
      setStatus("error");
    }
  }

  const label = status === "shared" ? "بەستەرەکە شێر کرا"
    : status === "copied" ? "بەستەر کۆپی کرا"
    : status === "error" ? "شێرکردن بەردەست نییە" : "شێرکردن";

  return (
    <div className="shakh-share-control" dir="rtl">
      <button type="button" onClick={() => void share()}
        aria-label="شێرکردنی بەستەری شاخ ستۆر" title="شێرکردنی شاخ ستۆر"
        className="inline-flex items-center gap-2 rounded-full border border-orange-300/70 bg-gradient-to-l from-[#ff9d13] via-[#ff7115] to-[#ef4b12] px-4 py-3 text-xs font-black text-white shadow-lg shadow-orange-300/40 transition hover:-translate-y-0.5 hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f47721]">
        {status === "copied" || status === "shared" ? <Check size={17}/> : <Share2 size={17}/>}
        <span>{label}</span>
      </button>
      <button type="button" onClick={() => void copyAppLink()}
        aria-label="کۆپی کردنی لینکی شاخ ستۆر" title="کۆپی کردنی لینک"
        className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-3 text-xs font-black text-slate-700 shadow-sm transition hover:bg-slate-50">
        {status === "copied" ? <Check size={17}/> : <Copy size={17}/>}
        <span>کۆپی لینک</span>
      </button>
      <span className="sr-only" role="status" aria-live="polite">{label}</span>
    </div>
  );
}
