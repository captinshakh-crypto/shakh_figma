"use client";

export type ShareProductInput = {
  title: string;
  caption: string;
  url: string;
  imageUrl?: string | null;
};

export type ShareProductResult = "shared" | "prepared" | "cancelled";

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

/** Copies only the canonical URL of this product/post. */
export async function copyProductLink(url: string) {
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

function downloadImage(file: File) {
  const objectUrl = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = file.name;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}

/**
 * Opens the device/browser share chooser. It never navigates to TikTok by itself.
 * The chooser receives the product image (when available), its caption, and URL.
 */
export async function shareProductViaApps(
  input: ShareProductInput,
): Promise<ShareProductResult> {
  const shareText = [input.caption, input.url].filter(Boolean).join("\n");

  // The Shakh Android wrapper uses ACTION_SEND and always presents Android's chooser.
  if (typeof window !== "undefined" && window.ShakhNative) {
    if (input.imageUrl && window.ShakhNative.shareImage) {
      window.ShakhNative.shareImage(input.title, shareText, input.imageUrl);
      return "shared";
    }
    if (window.ShakhNative.share) {
      window.ShakhNative.share(input.title, input.caption, input.url);
      return "shared";
    }
  }

  const canShareFiles = (() => {
    try {
      if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") return false;
      const probe = new File(["shakh"], "shakh-share.jpg", { type: "image/jpeg" });
      return navigator.canShare({ files: [probe] });
    } catch {
      return false;
    }
  })();

  const imageFile = input.imageUrl
    ? await loadProductImage(input.imageUrl, input.title)
    : null;

  if (imageFile && canShareFiles) {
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

  // Text-only share fallback still uses the system chooser when available.
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({
        title: input.title,
        text: input.caption,
        url: input.url,
      });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    }
  }

  await copyText(shareText);
  if (imageFile) downloadImage(imageFile);
  return "prepared";
}
