"use client";

type TikTokProductShareInput = {
  title: string;
  caption: string;
  url: string;
  imageUrl?: string | null;
};

export type TikTokProductShareResult = {
  imageDownloaded: boolean;
  linkCopied: boolean;
};

const TIKTOK_UPLOAD_URL = "https://www.tiktok.com/upload?lang=en";

async function copyText(value: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return;
    } catch {
      // Fall back to the selection-based copy path when browser permissions
      // or an embedded WebView deny the asynchronous Clipboard API.
    }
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
 * Opens TikTok's upload page directly. It deliberately does not use the Web
 * Share API or the Android ACTION_SEND bridge, because both display a chooser
 * containing multiple social apps. The image is downloaded and the caption
 * plus product URL are copied for the user to add in TikTok's composer.
 */
function openTikTokUploadPage(): boolean {
  try {
    // Open a blank tab synchronously during the button gesture so popup
    // blockers allow it; then navigate that tab straight to TikTok Upload.
    const uploadTab = window.open("about:blank", "_blank");
    if (!uploadTab) return false;

    try {
      uploadTab.opener = null;
    } catch {
      // Some embedded browsers do not expose the opener property.
    }
    uploadTab.location.replace(TIKTOK_UPLOAD_URL);
    return true;
  } catch {
    return false;
  }
}

export async function shareProductToTikTok(
  input: TikTokProductShareInput,
): Promise<TikTokProductShareResult> {
  const shareText = [input.caption, input.url].filter(Boolean).join("\n");

  // Must happen before the first await so mobile browsers treat it as a
  // user-initiated navigation and do not show the operating-system share sheet.
  const openedInNewTab = openTikTokUploadPage();

  // Start copying immediately while the click's user activation is still fresh.
  const copyPromise = copyText(shareText).then(
    () => true,
    () => false,
  );

  const imageFile = input.imageUrl
    ? await loadProductImage(input.imageUrl, input.title)
    : null;

  if (imageFile) downloadImage(imageFile);
  const linkCopied = await copyPromise;

  // If the browser blocked a new tab (common in some embedded WebViews),
  // navigate the current tab to TikTok instead of falling back to a share chooser.
  if (!openedInNewTab) {
    window.location.assign(TIKTOK_UPLOAD_URL);
  }

  return {
    imageDownloaded: Boolean(imageFile),
    linkCopied,
  };
}
