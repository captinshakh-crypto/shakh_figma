"use client";

import { useEffect } from "react";

export function PwaRegister({ buildVersion }: { buildVersion: string }) {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    let active = true;
    let registration: ServiceWorkerRegistration | null = null;
    let installingWorker: ServiceWorker | null = null;
    let onInstallingStateChange: (() => void) | null = null;

    const announceWaitingUpdate = () => {
      const waiting = registration?.waiting;
      if (!active || !waiting || !navigator.serviceWorker.controller) return;
      window.dispatchEvent(new CustomEvent("shakh:sw-update", { detail: waiting }));
    };

    const onUpdateFound = () => {
      if (installingWorker && onInstallingStateChange) {
        installingWorker.removeEventListener("statechange", onInstallingStateChange);
      }
      installingWorker = registration?.installing || null;
      if (!installingWorker) return;

      onInstallingStateChange = () => {
        if (installingWorker?.state === "installed") announceWaitingUpdate();
      };
      installingWorker.addEventListener("statechange", onInstallingStateChange);
    };

    const checkForUpdates = () => {
      if (active && navigator.onLine && document.visibilityState === "visible" && registration) {
        void registration.update().catch(() => undefined);
        announceWaitingUpdate();
      }
    };

    const serviceWorkerUrl = new URL("/sw.js", window.location.origin);
    serviceWorkerUrl.searchParams.set("v", buildVersion);

    void navigator.serviceWorker.register(serviceWorkerUrl.toString(), { scope: "/", updateViaCache: "none" })
      .then((value) => {
        if (!active) return;
        registration = value;
        registration.addEventListener("updatefound", onUpdateFound);
        announceWaitingUpdate();
        if (navigator.onLine) void registration.update().catch(() => undefined);
      })
      .catch(() => {
        // Service worker failures must never block the normal website experience.
      });

    window.addEventListener("online", checkForUpdates);
    window.addEventListener("focus", checkForUpdates);
    window.addEventListener("pageshow", checkForUpdates);
    document.addEventListener("visibilitychange", checkForUpdates);

    return () => {
      active = false;
      window.removeEventListener("online", checkForUpdates);
      window.removeEventListener("focus", checkForUpdates);
      window.removeEventListener("pageshow", checkForUpdates);
      document.removeEventListener("visibilitychange", checkForUpdates);
      registration?.removeEventListener("updatefound", onUpdateFound);
      if (installingWorker && onInstallingStateChange) {
        installingWorker.removeEventListener("statechange", onInstallingStateChange);
      }
    };
  }, [buildVersion]);

  return null;
}
