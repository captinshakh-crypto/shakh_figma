"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import {
  copyProductLink,
  shareProductViaApps,
  type ShareProductInput,
  type ShareProductResult,
} from "@/lib/share-to-tiktok";

type ShareProductActionsProps = {
  input: ShareProductInput;
  shareClassName: string;
  copyClassName?: string;
  ariaLabel: string;
  shareTitle?: string;
  copyTitle?: string;
  disabled?: boolean;
  onShared?: (result: ShareProductResult) => void;
  onCopied?: () => void;
  onError?: () => void;
  children?: ReactNode;
};

export default function ShareProductActions({
  input,
  shareClassName,
  copyClassName,
  ariaLabel,
  shareTitle = "شێرکردن لە ئەپەکان",
  copyTitle = "کۆپیکردنی لینکی هەمان پۆست",
  disabled = false,
  onShared,
  onCopied,
  onError,
  children,
}: ShareProductActionsProps) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function share() {
    if (disabled || busy) return;
    setBusy(true);
    setCopied(false);
    try {
      const result = await shareProductViaApps(input);
      if (result !== "cancelled") onShared?.(result);
    } catch {
      onError?.();
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    if (disabled || busy) return;
    setBusy(true);
    try {
      await copyProductLink(input.url);
      setCopied(true);
      onCopied?.();
    } catch {
      onError?.();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void share()}
        disabled={disabled || busy}
        aria-label={ariaLabel}
        title={shareTitle}
        className={shareClassName}
      >
        {children || <Share2 size={16}/>}
      </button>
      <button
        type="button"
        onClick={() => void copyLink()}
        disabled={disabled || busy}
        aria-label={copyTitle}
        title={copied ? "لینکی پۆستەکە کۆپی کرا" : copyTitle}
        className={copyClassName || shareClassName}
      >
        {copied ? <Check size={15}/> : <Copy size={15}/>}
      </button>
      <span className="sr-only" aria-live="polite">
        {copied ? "لینکی پۆستەکە کۆپی کرا." : ""}
      </span>
    </>
  );
}
