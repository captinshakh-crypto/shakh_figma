"use client";

import { useEffect, useState } from "react";
import {
  Check, Download, MonitorDown, PlusSquare, Share, Smartphone, X,
} from "lucide-react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};
type InstallPlatform = "ios-safari" | "ios-other" | "mac-safari" | "android" | "desktop" | "other";
type NavigatorWithStandalone = Navigator & { standalone?: boolean };
type WindowWithInstallPrompt = Window & { __shakhInstallPrompt?: InstallPromptEvent };
const INSTALLED_STORAGE_KEY = "shakh:pwa:installed:v1";
const APK_DOWNLOAD_URL = "https://github.com/captinshakh-crypto/shakh_figma/releases/latest/download/Shakh.apk";

function markInstalled() {
  try { window.localStorage.setItem(INSTALLED_STORAGE_KEY, "yes"); } catch { /* Storage may be unavailable. */ }
}

function wasMarkedInstalled() {
  try { return window.localStorage.getItem(INSTALLED_STORAGE_KEY) === "yes"; } catch { return false; }
}

function detectPlatform(): InstallPlatform {
  const ua = navigator.userAgent;
  const nav = navigator as NavigatorWithStandalone;
  const isIOS = /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isMac = !isIOS && (/Macintosh|Mac OS X/i.test(ua) || /^Mac/i.test(navigator.platform));
  const isSafari = /Safari/i.test(ua) &&
    !/Chrome|Chromium|CriOS|Edg|EdgiOS|FxiOS|Firefox|OPR|OPiOS/i.test(ua);
  if (isIOS) return isSafari ? "ios-safari" : "ios-other";
  if (isMac && isSafari) return "mac-safari";
  if (/Android/i.test(ua)) return "android";
  if (!/Android|iPhone|iPad|iPod/i.test(ua)) return "desktop";
  return "other";
}

function isInstalled() {
  if (/ShakhNativeApp/i.test(navigator.userAgent)) return true;
  const nav = navigator as NavigatorWithStandalone;
  return window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true || wasMarkedInstalled();
}

export default function PwaInstallCta({ compact = false }: { compact?: boolean }) {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [platform, setPlatform] = useState<InstallPlatform>("other");
  const [installed, setInstalled] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [showUpdate, setShowUpdate] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const installWindow = window as WindowWithInstallPrompt;
    let updateAvailable = false;
    let installPromptTimer: number | undefined;

    if (installWindow.__shakhInstallPrompt) {
      setInstallPrompt(installWindow.__shakhInstallPrompt);
    }
    const onEarlyInstallPrompt = () => {
      if (installWindow.__shakhInstallPrompt) setInstallPrompt(installWindow.__shakhInstallPrompt);
    };
    window.addEventListener("shakh:installprompt", onEarlyInstallPrompt);

    const currentPlatform = detectPlatform();
    const currentlyInstalled = isInstalled();
    setPlatform(currentPlatform);
    setInstalled(currentlyInstalled);

    if (!currentlyInstalled) {
      // Ask on every fresh app/page opening or browser refresh. Dismissing the
      // dialog closes it only for this page load; the next opening asks again.
      installPromptTimer = window.setTimeout(() => {
        if (!updateAvailable) setShowGuide(true);
      }, 900);
    }

    const onServiceWorkerUpdate = (event: Event) => {
      const worker = (event as CustomEvent<ServiceWorker>).detail;
      if (!worker) return;
      updateAvailable = true;
      setWaitingWorker(worker);
      setShowUpdate(true);
      setShowGuide(false);
    };
    window.addEventListener("shakh:sw-update", onServiceWorkerUpdate);

    // Covers the case where the new service worker was already waiting before
    // this component attached its event listeners.
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.getRegistration("/").then((registration) => {
        if (registration?.waiting && navigator.serviceWorker.controller) {
          updateAvailable = true;
          setWaitingWorker(registration.waiting);
          setShowUpdate(true);
          setShowGuide(false);
        }
      }).catch(() => undefined);
    }

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      const installEvent = event as InstallPromptEvent;
      installWindow.__shakhInstallPrompt = installEvent;
      setInstallPrompt(installEvent);
    };
    const onAppInstalled = () => {
      markInstalled();
      setInstalled(true);
      setInstallPrompt(null);
      installWindow.__shakhInstallPrompt = undefined;
      setShowGuide(false);
    };
    const media = window.matchMedia("(display-mode: standalone)");
    const onDisplayModeChange = () => {
      if (isInstalled()) {
        setInstalled(true);
        setShowGuide(false);
      }
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    media.addEventListener?.("change", onDisplayModeChange);
    return () => {
      if (installPromptTimer !== undefined) window.clearTimeout(installPromptTimer);
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("shakh:installprompt", onEarlyInstallPrompt);
      window.removeEventListener("shakh:sw-update", onServiceWorkerUpdate);
      window.removeEventListener("appinstalled", onAppInstalled);
      media.removeEventListener?.("change", onDisplayModeChange);
    };
  }, []);

  async function install() {
    if (busy || installed) return;
    if (platform === "android") {
      window.location.href = APK_DOWNLOAD_URL;
      return;
    }
    if (platform === "ios-safari" || platform === "ios-other" || platform === "mac-safari" || !installPrompt) {
      setShowGuide(true);
      return;
    }
    setBusy(true);
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallPrompt(null);
      if (choice.outcome === "accepted") {
        markInstalled();
        setInstalled(true);
        setShowGuide(false);
      } else {
        setShowGuide(true);
      }
    } catch {
      setShowGuide(true);
    } finally {
      setBusy(false);
    }
  }

  function updateApp() {
    if (!waitingWorker || updating || !("serviceWorker" in navigator)) return;
    setUpdating(true);
    const reloadAfterControllerChange = () => window.location.reload();
    navigator.serviceWorker.addEventListener("controllerchange", reloadAfterControllerChange, { once: true });
    waitingWorker.postMessage({ type: "SHAKH_SKIP_WAITING" });
  }

  const label = platform === "android"
    ? "دابەزاندنی ئەپی Shakh (APK)"
    : platform === "ios-safari" || platform === "ios-other"
      ? "زیادکردن بۆ شاشەی سەرەکی"
      : platform === "mac-safari"
        ? "زیادکردنی Shakh بۆ Dock"
        : "دامەزراندنی Shakh";
  const buttonClass = compact
    ? "inline-flex max-w-[160px] items-center justify-center gap-1.5 whitespace-normal rounded-xl border border-orange-200 bg-orange-50 px-2.5 py-2 text-[10px] font-black leading-4 text-[#a9470b] shadow-sm transition hover:bg-orange-100 disabled:opacity-60 sm:max-w-none sm:px-3 sm:py-2.5 sm:text-xs"
    : "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-[#ff9a38] to-[#f47721] px-5 py-3 text-sm font-black text-white shadow-lg shadow-orange-200/50 transition hover:-translate-y-0.5 hover:brightness-105 disabled:opacity-60";

  return (
    <>
      {installed ? (
        <span role="status" aria-label="ئەپ دامەزراوە" className={compact
          ? "inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[10px] font-black text-emerald-800 sm:px-3 sm:py-2.5 sm:text-xs"
          : "inline-flex min-h-12 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-sm font-black text-emerald-800"}>
          <Check size={16} strokeWidth={3}/> ئەپ دامەزراوە
        </span>
      ) : (
        <button type="button" onClick={() => void install()} aria-haspopup="dialog"
          aria-expanded={showGuide} disabled={busy} className={buttonClass}>
          {platform === "android" ? <Smartphone size={16}/> : <Download size={16}/>}
          <span>{busy ? "چاوەڕێ بکە..." : label}</span>
        </button>
      )}

      {showUpdate && waitingWorker && (
        <div className="fixed inset-0 z-[210] grid place-items-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-6" dir="rtl">
          <section role="dialog" aria-modal="true" aria-labelledby="shakh-pwa-update-title"
            className="w-full max-w-md rounded-[1.75rem] border border-white/70 bg-white p-5 text-right text-slate-800 shadow-2xl sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full bg-orange-50 px-3 py-1.5 text-[11px] font-black text-[#c45b12]"><Download size={14}/> SHAKH · UPDATE</span>
                <h2 id="shakh-pwa-update-title" className="mt-3 text-xl font-black text-[#082b58] sm:text-2xl">وەشانی نوێی Shakh ئامادەیە</h2>
                <p className="mt-2 text-sm leading-7 text-slate-600">ئەپەکە نوێ کراوەتەوە. بۆ وەرگرتنی دوا وەشان و چاکسازییەکان، Shakh ئێستا نوێ بکەرەوە.</p>
              </div>
              <button type="button" onClick={() => setShowUpdate(false)} aria-label="داخستن" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"><X size={18}/></button>
            </div>
            <div className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-xs leading-6 text-emerald-900">
              <Check size={17} className="shrink-0"/> نوێکردنەوەکە زانیاری هەژمار و داواکارییەکانت ناسڕێتەوە.
            </div>
            <button type="button" onClick={updateApp} disabled={updating}
              className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-[#ff9a38] to-[#f47721] px-5 py-3 text-sm font-black text-white shadow-lg shadow-orange-200/50 disabled:cursor-wait disabled:opacity-65">
              <Download size={17}/>{updating ? "نوێکردنەوە و کردنەوەی Shakh..." : "نوێکردنەوەی Shakh"}
            </button>
            <button type="button" onClick={() => setShowUpdate(false)} disabled={updating}
              className="mt-2 min-h-10 w-full rounded-xl px-4 py-2 text-sm font-bold text-slate-500 hover:bg-slate-50 disabled:opacity-50">دواتر</button>
          </section>
        </div>
      )}

      {showGuide && !installed && (
        <div className="fixed inset-0 z-[200] grid place-items-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6" dir="rtl">
          <section role="dialog" aria-modal="true" aria-labelledby="shakh-pwa-guide-title"
            className="relative max-h-[min(88dvh,720px)] w-full max-w-lg overflow-y-auto rounded-[1.75rem] border border-white/70 bg-white p-5 text-right text-slate-800 shadow-2xl sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full bg-orange-50 px-3 py-1.5 text-[11px] font-black text-[#c45b12]"><Download size={14}/> SHAKH · PWA</span>
                <h2 id="shakh-pwa-guide-title" className="mt-3 text-xl font-black text-[#082b58] sm:text-2xl">دامەزراندنی ئەپلیکەیشنی Shakh</h2>
                <p className="mt-1 text-xs leading-6 text-slate-500">شاخ وەک ئەپێکی تایبەت لەسەر ئامێرەکەت بەکاربهێنە.</p>
              </div>
              <button type="button" onClick={() => setShowGuide(false)} aria-label="داخستنی ڕێنمایی" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"><X size={18}/></button>
            </div>

            {platform === "ios-safari" ? (
              <>
                <div className="mt-5 rounded-2xl border border-blue-100 bg-blue-50/70 p-4">
                  <p className="text-sm font-black text-[#123f70]">iPhone و iPad · Safari</p>
                  <ol className="mt-3 grid gap-3 text-sm leading-7 text-slate-700">
                    <li className="flex items-start gap-3"><b className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white text-[#1769aa] shadow-sm">١</b><span>دڵنیابە لەوەی ئەم ماڵپەڕە لە <b>Safari</b> کراوەتەوە.</span></li>
                    <li className="flex items-start gap-3"><b className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white text-[#1769aa] shadow-sm">٢</b><span>دوگمەی <b>Share</b> هەڵبژێرە؛ لە iPhone زۆرجار لە خوارەوەی شاشەیە.</span></li>
                    <li className="flex items-start gap-3"><b className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white text-[#1769aa] shadow-sm">٣</b><span>لە لیستەکەدا <b>Add to Home Screen</b> هەڵبژێرە. لە iPadیش لە مینیوی Share ـەوە دەردەکەوێت.</span></li>
                    <li className="flex items-start gap-3"><b className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white text-[#1769aa] shadow-sm">٤</b><span>لە پەنجەرەی پشتڕاستکردنەوەدا <b>Add</b> دابگرە.</span></li>
                  </ol>
                </div>
                <div className="mt-3 flex items-center justify-center gap-3 rounded-xl border border-blue-100 bg-white p-3 text-xs font-black text-[#1769aa]"><Share size={20}/> Share <span className="text-slate-300">←</span> <PlusSquare size={20}/> Add to Home Screen</div>
                <button type="button" onClick={() => setShowGuide(false)} className="mt-4 min-h-11 w-full rounded-xl bg-[#f47721] px-4 py-3 text-sm font-black text-white">داخستن</button>
              </>
            ) : platform === "ios-other" ? (
              <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <p className="font-black text-amber-900">تکایە لینکەکە لە Safari بکەرەوە</p>
                <p className="mt-2 text-sm leading-7 text-amber-900/90">بۆ زیادکردنی Shakh بۆ شاشەی سەرەکی، لە iPhone یان iPad ئەم لینکە لە Safari بکەرەوە؛ پاشان Share، Add to Home Screen و Add هەڵبژێرە.</p>
              </div>
            ) : platform === "mac-safari" ? (
              <div className="mt-5 rounded-2xl border border-blue-100 bg-blue-50 p-4">
                <p className="font-black text-[#123f70]">Safari لە Mac</p>
                <p className="mt-2 text-sm leading-7 text-slate-700">لە مینیوی <b>File</b>، هەڵبژاردەی <b>Add to Dock</b> بکەرەوە و پاشان <b>Add</b> دابگرە.</p>
              </div>
            ) : platform === "android" ? (
              <div className="mt-5 rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
                <p className="font-black text-emerald-900">Shakh Android · APK</p>
                <p className="mt-2 text-sm leading-7 text-emerald-900/90">فایلی فەرمی Shakh دابەزێنە، پاشان فایلەکە بکەرەوە و <b>Install</b> دابگرە. ئەگەر Android داوای ڕێگەپێدان کرد، ڕێگە بە دامەزراندن لەم سەرچاوەیە بدە.</p>
                <a href={APK_DOWNLOAD_URL} className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#f47721] px-4 py-3 text-sm font-black text-white">دابەزاندنی Shakh APK <Download size={16}/></a>
                <p className="mt-3 text-xs leading-6 text-emerald-900/80">ئەمە ئەپی Android ـە، نەک زیادکردنی وێبسایت بۆ شاشەی سەرەکی.</p>
              </div>
            ) : platform === "desktop" ? (
              <div className="mt-5 rounded-2xl border border-blue-100 bg-blue-50 p-4">
                <p className="font-black text-[#123f70]">Laptop و Desktop · Chrome یان Edge</p>
                <p className="mt-2 text-sm leading-7 text-slate-700">لە <b>Chrome</b> دوگمەی Install لە کەناری ناونیشانی ماڵپەڕ یان مینیوی سێ خاڵەکە هەڵبژێرە و <b>Install Shakh</b> دابگرە. لە <b>Edge</b> مینیو بکەرەوە، <b>Apps</b> و پاشان <b>Install this site as an app</b> هەڵبژێرە.</p>
                <div className="mt-3 inline-flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-xs font-black text-[#1769aa]"><MonitorDown size={17}/> Chrome / Edge <span>←</span> Install Shakh</div>
              </div>
            ) : (
              <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="font-black text-slate-800">دامەزراندن لە وێبگەڕی تر</p>
                <p className="mt-2 text-sm leading-7 text-slate-600">Shakh لە Chrome یان Edge بکەرەوە و لە مینیوەکەدا Install app هەڵبژێرە، ئەگەر ئەم هەڵبژاردەیە بەردەست بوو.</p>
              </div>
            )}

            {installPrompt && platform !== "android" && (
              <button type="button" onClick={() => void install()} disabled={busy}
                className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-[#ff9a38] to-[#f47721] px-5 py-3 text-sm font-black text-white shadow-lg shadow-orange-200/50 disabled:opacity-60">
                <Download size={17}/>{busy ? "چاوەڕێ بکە..." : "دامەزراندنی Shakh"}
              </button>
            )}

            <div className="mt-5 flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-[11px] leading-6 text-slate-500"><Check size={16} className="shrink-0 text-emerald-600"/> هەژمار، داواکاری و زانیارییەکانت لە وێبگەڕدا دەمێننەوە؛ دامەزراندن هیچ داتایەک ناسڕێتەوە.</div>
            <button type="button" onClick={() => setShowGuide(false)} className="mt-5 min-h-11 w-full rounded-xl bg-[#f47721] px-5 py-3 text-sm font-black text-white shadow-lg shadow-orange-200/60 hover:bg-[#e76517]">تێگەیشتم</button>
          </section>
        </div>
      )}
    </>
  );
}
