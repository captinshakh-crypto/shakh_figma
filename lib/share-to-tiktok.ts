"use client";

type ProductShareInput = {
  title: string;
  caption: string;
  url: string;
  imageUrl?: string | null;
};

export type ProductShareResult = "shared" | "copied" | "cancelled";

declare global {
  interface Window {
    ShakhNative?: {
      share?: (title: string, text: string, url: string) => void;
      shareImage?: (title: string, text: string, imageUrl: string) => void;
    };
  }
}

async function copyText(value: string) {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return;
    } catch {
      // Continue to the legacy clipboard fallback below.
    }
  }

  const field = document.createElement("textarea");
  field.value = value;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  field.style.pointerEvents = "none";
  document.body.appendChild(field);
  field.select();
  const copied = document.execCommand("copy");
  field.remove();
  if (!copied) throw new Error("Clipboard is unavailable");
}

/** Copy only the canonical URL for a product/post. */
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

function canShareFiles(file: File) {
  try {
    return typeof navigator.share === "function" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/**
 * Opens the operating system/browser share sheet. It never redirects users
 * to TikTok or any other app. Android Shakh builds share image/* via the
 * native bridge; other browsers use Web Share where available. If sharing is
 * unavailable, it copies the exact post URL so the user can paste it anywhere.
 */
export async function shareProductToTikTok(
  input: ProductShareInput,
): Promise<ProductShareResult> {
  const shareText = input.caption.trim();
  const imageUrl = input.imageUrl?.trim();

  // Native Android bridge shares the real image and caption+link in one chooser.
  if (imageUrl && typeof window !== "undefined" && window.ShakhNative?.shareImage) {
    window.ShakhNative.shareImage(input.title, [shareText, input.url].filter(Boolean).join("\n"), imageUrl);
    return "shared";
  }

  // Fetch the photo for browsers that support sharing files.
  let imageFile: File | null = null;
  if (imageUrl) {
    imageFile = await loadProductImage(imageUrl, input.title);
  }

  // Prefer the full image+caption share when the browser supports file sharing.
  if (imageFile && canShareFiles(imageFile)) {
    try {
      await navigator.share({
        files: [imageFile],
        title: input.title,
        text: shareText,
        url: input.url,
      });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      // Fall back to a normal share sheet containing the post URL and caption.
    }
  }

  // Text/URL sharing still opens the app chooser (WhatsApp, Facebook, etc.).
  // This is also the Android WebView bridge fallback when no image is available.
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({
        title: input.title,
        text: shareText,
        url: input.url,
      });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    }
  }

  // No share sheet on this browser: give the user the product link to paste.
  await copyText(input.url);
  return "copied";
}
