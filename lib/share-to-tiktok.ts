"use client";

type ShareInput = {
  title: string;
  caption: string;
  url: string;
  imageUrl?: string | null;
};

export type ShareResult = "shared" | "copied" | "cancelled";

declare global {
  interface Window {
    ShakhNative?: {
      share?: (title: string, text: string, url: string) => void;
      shareImage?: (title: string, text: string, imageUrl: string) => void;
    };
  }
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
  if (!copied) throw new Error("Clipboard is unavailable");
}

/** Copies the exact public URL for an individual Shakh post. */
export async function copyShareLink(url: string) {
  await copyText(url);
}

function getImageExtension(mimeType: string) {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/gif") return "gif";
  return "jpg";
}

function getSafeFileName(title: string, extension: string) {
  const safeTitle = title
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}-]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "shakh-product";
  return `${safeTitle}.${extension}`;
}

async function loadProductImage(imageUrl: string, title: string): Promise<File | null> {
  try {
    const response = await fetch(imageUrl, { mode: "cors", credentials: "omit" });
    if (!response.ok) return null;

    const blob = await response.blob();
    const mimeType = (blob.type || response.headers.get("content-type") || "image/jpeg")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (!mimeType.startsWith("image/")) return null;

    return new File([blob], getSafeFileName(title, getImageExtension(mimeType)), {
      type: mimeType,
      lastModified: Date.now(),
    });
  } catch {
    return null;
  }
}

/**
 * Opens the device's normal share sheet. TikTok is not opened or selected
 * automatically: the user chooses any available app in the share sheet.
 */
export async function shareProductToTikTok(input: ShareInput): Promise<ShareResult> {
  const shareText = [input.caption, input.url].filter(Boolean).join("\n");

  // Shakh's Android wrapper always uses the Android Sharesheet, not a TikTok URL.
  if (typeof window !== "undefined" && window.ShakhNative) {
    if (input.imageUrl && window.ShakhNative.shareImage) {
      window.ShakhNative.shareImage(input.title, shareText, input.imageUrl);
      return "shared";
    }
    if (window.ShakhNative.share) {
      window.ShakhNative.share(input.title, shareText, input.url);
      return "shared";
    }
  }

  const hasNativeShare = typeof navigator.share === "function";
  if (!hasNativeShare) {
    await copyText(input.url);
    return "copied";
  }

  const canShareFiles = (() => {
    try {
      if (typeof navigator.canShare !== "function") return false;
      const probe = new File(["shakh"], "shakh-share.jpg", { type: "image/jpeg" });
      return navigator.canShare({ files: [probe] });
    } catch {
      return false;
    }
  })();

  if (input.imageUrl && canShareFiles) {
    const imageFile = await loadProductImage(input.imageUrl, input.title);
    if (imageFile) {
      try {
        await navigator.share({
          files: [imageFile],
          title: input.title,
          text: shareText,
        });
        return "shared";
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      }
    }
  }

  // When the browser cannot share files, still open its regular app picker
  // with the caption and product URL. Never redirect to TikTok Upload.
  try {
    await navigator.share({
      title: input.title,
      text: shareText,
      url: input.url,
    });
    return "shared";
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    await copyText(input.url);
    return "copied";
  }
}
