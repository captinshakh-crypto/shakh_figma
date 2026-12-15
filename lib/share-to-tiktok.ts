"use client";

type TikTokProductShareInput = {
  title: string;
  caption: string;
  url: string;
  imageUrl?: string | null;
};

export type TikTokProductShareResult = "shared" | "prepared" | "cancelled";

declare global {
  interface Window {
    ShakhNative?: {
      shareImage?: (title: string, text: string, imageUrl: string) => void;
    };
  }
}

const TIKTOK_UPLOAD_URL = "https://www.tiktok.com/upload?lang=en";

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
 * Shares product media as image/* instead of text/plain. The Shakh Android
 * wrapper uses a native ACTION_SEND image intent, while browsers use Web Share.
 */
export async function shareProductToTikTok(
  input: TikTokProductShareInput,
): Promise<TikTokProductShareResult> {
  const shareText = [input.caption, input.url].filter(Boolean).join("\n");

  // The native Android wrapper must share an image MIME type. Its previous
  // text/plain bridge caused TikTok to be filtered out of Xiaomi's share list.
  if (input.imageUrl && typeof window !== "undefined" && window.ShakhNative?.shareImage) {
    window.ShakhNative.shareImage(input.title, shareText, input.imageUrl);
    return "shared";
  }

  const fileShareSupported = (() => {
    try {
      if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") return false;
      const probe = new File(["shakh"], "shakh-share.jpg", { type: "image/jpeg" });
      return navigator.canShare({ files: [probe] });
    } catch {
      return false;
    }
  })();

  // Open the upload page during the click gesture on browsers that cannot
  // share files, so popup blockers are less likely to suppress it.
  const openedTikTokEarly = !fileShareSupported || !input.imageUrl;
  if (openedTikTokEarly) {
    window.open(TIKTOK_UPLOAD_URL, "_blank", "noopener,noreferrer");
  }

  const imageFile = input.imageUrl
    ? await loadProductImage(input.imageUrl, input.title)
    : null;

  if (imageFile && fileShareSupported) {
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

  await copyText(shareText);
  if (imageFile) downloadImage(imageFile);

  if (!openedTikTokEarly) {
    window.open(TIKTOK_UPLOAD_URL, "_blank", "noopener,noreferrer");
  }

  return "prepared";
}
