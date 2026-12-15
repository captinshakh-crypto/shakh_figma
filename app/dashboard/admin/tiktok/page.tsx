"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ExternalLink, LoaderCircle, ShieldCheck, Video, Image as ImageIcon, Unplug, UploadCloud, RefreshCw, AlertCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Product = {
  id: string;
  title: string;
  description: string | null;
  price_iqd: number;
  image_path: string | null;
  merchant_id: string | null;
  is_shakh_store: boolean;
  is_available: boolean;
  approval_status: string;
  stock_quantity: number | null;
};

type TikTokConnection = {
  configured: boolean;
  connected: boolean;
  displayName: string | null;
  avatarUrl: string | null;
  openId: string | null;
  expiresAt: string | null;
  scopes: string[];
};

type CreatorInfo = {
  creator_avatar_url?: string;
  creator_username?: string;
  creator_nickname?: string;
  privacy_level_options?: string[];
  comment_disabled?: boolean;
  duet_disabled?: boolean;
  stitch_disabled?: boolean;
  max_video_post_duration_sec?: number;
  can_post?: boolean;
};

type PublishResult = {
  publishId: string;
  productUrl: string;
  mediaType: "PHOTO" | "VIDEO";
};

const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const VIDEO_TYPES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
};

function getVideoDuration(file: File) {
  return new Promise<number>((resolve, reject) => {
    const video = document.createElement("video");
    const objectUrl = URL.createObjectURL(file);
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const duration = video.duration;
      URL.revokeObjectURL(objectUrl);
      if (!Number.isFinite(duration) || duration <= 0) reject(new Error("ماوەی ڤیدیۆ نەخوێندرایەوە."));
      else resolve(duration);
    };
    video.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("فایلی ڤیدیۆکە نەخوێندرایەوە."));
    };
    video.src = objectUrl;
  });
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    PUBLISH_COMPLETE: "پۆستەکە بە سەرکەوتوویی بڵاوکرایەوە.",
    PROCESSING_UPLOAD: "TikTok میدیاکە وەردەگرێت...",
    PROCESSING_DOWNLOAD: "TikTok میدیاکە دادەبەزێنێت...",
    SEND_TO_USER_INBOX: "پۆستەکە نێردراوە بۆ Inbox.",
    FAILED: "TikTok پۆستەکەی ڕەتکردەوە.",
  };
  return labels[status] || "TikTok پۆستەکە پرۆسێس دەکات...";
}

export default function AdminTikTokPage() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState(false);
  const [connection, setConnection] = useState<TikTokConnection | null>(null);
  const [creatorInfo, setCreatorInfo] = useState<CreatorInfo | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [storeNames, setStoreNames] = useState<Record<string, string>>({});
  const [productId, setProductId] = useState("");
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [privacyLevel, setPrivacyLevel] = useState("");
  const [disableComment, setDisableComment] = useState(false);
  const [disableDuet, setDisableDuet] = useState(false);
  const [disableStitch, setDisableStitch] = useState(false);
  const [brandContentToggle, setBrandContentToggle] = useState(false);
  const [brandOrganicToggle, setBrandOrganicToggle] = useState(false);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoDuration, setVideoDuration] = useState(0);
  const [videoPreview, setVideoPreview] = useState("");
  const [publishResult, setPublishResult] = useState<PublishResult | null>(null);
  const [publishStatus, setPublishStatus] = useState("");
  const [polling, setPolling] = useState(false);

  const selectedProduct = useMemo(() => products.find((product) => product.id === productId) || null, [products, productId]);
  const productImageUrl = selectedProduct?.image_path
    ? createClient().storage.from("product-images").getPublicUrl(selectedProduct.image_path).data.publicUrl
    : null;
  const selectedStore = selectedProduct?.merchant_id
    ? storeNames[selectedProduct.merchant_id] || "دوکانی هاوبەش"
    : "SHAKH STORE";

  async function loadProducts() {
    const supabase = createClient();
    const { data: rows, error } = await supabase
      .from("products")
      .select("id,title,description,price_iqd,image_path,merchant_id,is_shakh_store,is_available,approval_status,stock_quantity")
      .eq("is_available", true)
      .eq("approval_status", "approved")
      .order("created_at", { ascending: false })
      .limit(300);
    if (error) throw error;

    const allProducts = (rows || []) as Product[];
    const merchantIds = [...new Set(allProducts.map((product) => product.merchant_id).filter((id): id is string => Boolean(id)))];
    let names: Record<string, string> = {};
    if (merchantIds.length) {
      const { data: merchants } = await supabase
        .from("merchant_profiles")
        .select("id,business_name")
        .in("id", merchantIds);
      names = Object.fromEntries((merchants || []).map((merchant) => [merchant.id, merchant.business_name]));
    }
    setProducts(allProducts);
    setStoreNames(names);
    const requestedProductId = new URLSearchParams(window.location.search).get("product");
    setProductId((current) => current && allProducts.some((product) => product.id === current)
      ? current
      : requestedProductId && allProducts.some((product) => product.id === requestedProductId)
        ? requestedProductId
        : allProducts[0]?.id || "");
  }

  async function loadConnection() {
    const response = await fetch("/api/tiktok/status", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "نەتوانرا دۆخی TikTok بخوێندرێتەوە.");
    setConnection(result as TikTokConnection);
    if (result.connected) {
      const creatorResponse = await fetch("/api/tiktok/creator-info", { cache: "no-store" });
      const creatorResult = await creatorResponse.json();
      if (!creatorResponse.ok) throw new Error(creatorResult.error || "نەتوانرا زانیاری هەژماری TikTok بخوێندرێتەوە.");
      const info = creatorResult.creatorInfo as CreatorInfo;
      setCreatorInfo(info);
      setDisableComment(info.comment_disabled === true);
      setDisableDuet(info.duet_disabled === true);
      setDisableStitch(info.stitch_disabled === true);
    } else {
      setCreatorInfo(null);
    }
  }

  async function load() {
    setLoading(true);
    setMessage("");
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        window.location.href = "/login";
        return;
      }
      const { data: profile } = await supabase.from("profiles").select("role,is_active").eq("id", user.id).maybeSingle();
      if (profile?.role !== "super_admin" || profile.is_active !== true) {
        window.location.href = "/dashboard";
        return;
      }
      await Promise.all([loadProducts(), loadConnection()]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "بارکردنی بەشی TikTok سەرکەوتوو نەبوو.");
      setMessageError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    const params = new URLSearchParams(window.location.search);
    if (params.get("connected") === "1") {
      setMessage("هەژماری فەرمی TikTok بە سەرکەوتوویی پەیوەست کرا.");
      setMessageError(false);
      window.history.replaceState({}, "", "/dashboard/admin/tiktok");
    } else if (params.has("error")) {
      setMessage("پەیوەستکردنی TikTok تەواو نەبوو. دڵنیابە لە OAuth settings و redirect URL.");
      setMessageError(true);
      window.history.replaceState({}, "", "/dashboard/admin/tiktok");
    } else if (params.get("setup") === "missing") {
      setMessage("سەرەتا TIKTOK_CLIENT_KEY و TIKTOK_CLIENT_SECRET و کلیلی پاراستنی token لە Vercel زیاد بکە.");
      setMessageError(true);
      window.history.replaceState({}, "", "/dashboard/admin/tiktok");
    }
  }, []);

  useEffect(() => {
    if (!videoFile) {
      setVideoPreview("");
      return;
    }
    const url = URL.createObjectURL(videoFile);
    setVideoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [videoFile]);

  useEffect(() => {
    if (!selectedProduct) return;
    const defaultCaption = selectedProduct.description || "";
    setTitle(selectedProduct.title.slice(0, 90));
    setCaption(defaultCaption);
    setPrivacyLevel("");
    setVideoFile(null);
    setVideoDuration(0);
    setPublishResult(null);
    setPublishStatus("");
  }, [selectedProduct?.id, storeNames]);

  async function chooseVideo(file: File | null) {
    setVideoFile(null);
    setVideoDuration(0);
    if (!file) return;
    if (!VIDEO_TYPES[file.type]) {
      setMessage("تەنها ڤیدیۆی MP4، MOV یان WebM پەسەند دەکرێت.");
      setMessageError(true);
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setMessage("قەبارەی ڤیدیۆ نابێت لە ١٠٠ مێگابایت زیاتر بێت.");
      setMessageError(true);
      return;
    }
    try {
      const duration = await getVideoDuration(file);
      if (creatorInfo?.max_video_post_duration_sec && duration > creatorInfo.max_video_post_duration_sec) {
        setMessage("ماوەی ڤیدیۆ لە سنووری TikTok زیاترە: " + creatorInfo.max_video_post_duration_sec + " چرکە.");
        setMessageError(true);
        return;
      }
      setVideoFile(file);
      setVideoDuration(duration);
      setCaption((current) => current.slice(0, 1800));
      setMessage("");
      setMessageError(false);
      setPublishResult(null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "ڤیدیۆکە نەخوێندرایەوە.");
      setMessageError(true);
    }
  }

  async function uploadVideo() {
    if (!videoFile) return null;
    const extension = VIDEO_TYPES[videoFile.type];
    const path = "official/" + crypto.randomUUID() + "." + extension;
    const { error } = await createClient().storage.from("tiktok-media").upload(path, videoFile, {
      contentType: videoFile.type,
      cacheControl: "3600",
      upsert: false,
    });
    if (error) throw new Error(error.message);
    return path;
  }

  async function pollStatus(publishId: string, uploadedVideoPath: string | null) {
    setPolling(true);
    for (let attempt = 0; attempt < 18; attempt += 1) {
      const response = await fetch("/api/tiktok/publish-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publishId }),
      });
      const result = await response.json();
      if (!response.ok) {
        setPublishStatus(result.error || "نەتوانرا دۆخی پۆست بخوێندرێتەوە.");
        setPolling(false);
        return;
      }
      const status = String(result.status?.status || "");
      setPublishStatus(status ? statusLabel(status) : "چاوەڕوانی وەڵامی TikTok...");
      if (status === "PUBLISH_COMPLETE") {
        if (uploadedVideoPath) {
          await createClient().storage.from("tiktok-media").remove([uploadedVideoPath]);
        }
        setPolling(false);
        setMessage("پۆستەکە لە هەژماری فەرمی TikTok بە سەرکەوتوویی بڵاوکرایەوە.");
        setMessageError(false);
        return;
      }
      if (status === "FAILED") {
        if (uploadedVideoPath) {
          await createClient().storage.from("tiktok-media").remove([uploadedVideoPath]);
        }
        setPolling(false);
        setMessage("TikTok پۆستەکەی ڕەتکردەوە: " + String(result.status?.fail_reason || "هۆکاری ورد لە وەڵامی TikTok نەبوو."));
        setMessageError(true);
        return;
      }
      await new Promise((resolve) => window.setTimeout(resolve, 4000));
    }
    setPolling(false);
    setPublishStatus("هێشتا TikTok پرۆسێسی پۆستەکە تەواو نەکردووە؛ دەتوانیت دواتر دۆخەکە نوێ بکەیتەوە.");
  }

  async function publish() {
    if (!selectedProduct || !creatorInfo || !connection?.connected) return;
    if (!privacyLevel) {
      setMessage("پێویستە ئاستی تایبەتییەتی بە دەستی هەڵبژێریت.");
      setMessageError(true);
      return;
    }
    if (creatorInfo.can_post === false) {
      setMessage("ئەم هەژمارەی TikTok ئێستا ناتوانێت پۆستی نوێ بڵاو بکاتەوە.");
      setMessageError(true);
      return;
    }
    if (brandContentToggle && brandOrganicToggle) {
      setMessage("تکایە تەنها یەک جۆری ناساندنی بازرگانی هەڵبژێرە.");
      setMessageError(true);
      return;
    }
    if (!videoFile && !selectedProduct.image_path) {
      setMessage("بەرهەمەکە وێنەی نییە؛ ڤیدیۆ باربکە یان بەرهەمێکی تر هەڵبژێرە.");
      setMessageError(true);
      return;
    }
    if (!window.confirm("دڵنیایت پۆستی \"" + selectedProduct.title + "\" لە هەژماری " + (creatorInfo.creator_nickname || connection.displayName || "TikTok ـی شاخ") + " بڵاو بکەیتەوە؟")) return;

    setBusy(true);
    setMessage("");
    setMessageError(false);
    setPublishResult(null);
    setPublishStatus("");
    let uploadedVideoPath: string | null = null;
    try {
      const videoPath = videoFile ? await uploadVideo() : null;
      uploadedVideoPath = videoPath;
      const mediaType = videoPath ? "VIDEO" : "PHOTO";
      const response = await fetch("/api/tiktok/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: selectedProduct.id,
          mediaType,
          videoPath,
          videoDurationSeconds: videoDuration,
          title,
          description: caption,
          privacyLevel,
          disableComment,
          disableDuet,
          disableStitch,
          brandContentToggle,
          brandOrganicToggle,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "ناردنی پۆست بۆ TikTok سەرکەوتوو نەبوو.");
      const data: PublishResult = {
        publishId: result.publishId,
        productUrl: result.productUrl,
        mediaType: result.mediaType,
      };
      setPublishResult(data);
      setPublishStatus("پۆستەکە نێردرا بۆ TikTok؛ چاوەڕوانی پرۆسێسکردن...");
      void pollStatus(data.publishId, uploadedVideoPath);
    } catch (error) {
      if (uploadedVideoPath) {
        await createClient().storage.from("tiktok-media").remove([uploadedVideoPath]).catch(() => undefined);
      }
      setMessage(error instanceof Error ? error.message : "پۆستکردن سەرکەوتوو نەبوو.");
      setMessageError(true);
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    if (!window.confirm("دڵنیایت دەتەوێت هەژماری فەرمی TikTok لە شاخ جیا بکەیتەوە؟")) return;
    setBusy(true);
    try {
      const response = await fetch("/api/tiktok/disconnect", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "جیاکردنەوە سەرکەوتوو نەبوو.");
      setConnection((current) => current ? { ...current, connected: false, displayName: null } : current);
      setCreatorInfo(null);
      setMessage("هەژماری TikTok جیاکرایەوە.");
      setMessageError(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "جیاکردنەوە سەرکەوتوو نەبوو.");
      setMessageError(true);
    } finally {
      setBusy(false);
    }
  }

  const maxDuration = creatorInfo?.max_video_post_duration_sec;
  const isConnected = connection?.connected === true;

  return (
    <main className="min-h-screen px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/dashboard/admin" className="text-sm font-bold text-shakh-blue">← داشبۆردی سوپەر ئەدمین</Link>
            <h1 className="mt-4 text-2xl font-black text-slate-900 sm:text-3xl">بڵاوکردنەوەی پۆست لە TikTok</h1>
            <p className="mt-2 text-sm leading-6 text-slate-500">پۆستی تەواوی بەرهەمەکانی شاخ، لەگەڵ وێنە یان ڤیدیۆ، نرخ، ناوی دوکان و لینکی هەمان بەرهەم.</p>
          </div>
          <button type="button" onClick={() => void load()} disabled={loading || busy} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 disabled:opacity-50">
            <RefreshCw size={16}/> نوێکردنەوە
          </button>
        </div>

        {message && <div role="status" className={"mt-5 flex items-start gap-2 rounded-xl border p-3 text-sm " + (messageError ? "border-red-200 bg-red-50 text-red-800" : "border-green-200 bg-green-50 text-green-800")}>
          {messageError ? <AlertCircle size={18} className="mt-0.5 shrink-0"/> : <CheckCircle2 size={18} className="mt-0.5 shrink-0"/>}
          <span>{message}</span>
        </div>}

        {loading ? <div className="py-20 text-center text-slate-500"><LoaderCircle className="mx-auto animate-spin" size={28}/>بارکردن...</div> : (
          <div className="mt-6 space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-black text-white"><Video size={22}/></span>
                  <div>
                    <h2 className="font-black text-slate-900">هەژماری فەرمی Shakh Store</h2>
                    <p className="text-xs text-slate-500">هەموو پۆستەکان لە یەک هەژماری فەرمی بڵاو دەکرێنەوە.</p>
                  </div>
                </div>
                {isConnected ? <span className="rounded-full bg-green-50 px-3 py-1.5 text-xs font-black text-green-700">پەیوەستە</span> : <span className="rounded-full bg-amber-50 px-3 py-1.5 text-xs font-black text-amber-700">پەیوەست نییە</span>}
              </div>

              {isConnected ? (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
                  <div className="flex items-center gap-3">
                    {connection?.avatarUrl ? <img src={connection.avatarUrl} alt="" className="h-10 w-10 rounded-full object-cover"/> : <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-200"><ShieldCheck size={18}/></span>}
                    <div>
                      <p className="font-bold text-slate-900">{creatorInfo?.creator_nickname || connection?.displayName || "هەژماری پەیوەستکراو"}</p>
                      <p className="text-xs text-slate-500">هەژماری مۆڵەتدەر: {connection?.openId?.slice(0, 10) || "TikTok"}</p>
                    </div>
                  </div>
                  <button type="button" onClick={() => void disconnect()} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-50"><Unplug size={15}/> جیاکردنەوە</button>
                </div>
              ) : (
                <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-4">
                  <p className="text-sm leading-6 text-slate-600">سەرەتا هەژماری فەرمی TikTok ـی شاخ پەیوەست بکە. مۆڵەتەکان تەنها لەسەر سێرڤەر پارێزراون و لە وێبگەڕ نیشان نادرێن.</p>
                  <a href="/api/tiktok/connect" className={"mt-3 inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-black text-white " + (connection?.configured ? "bg-black hover:bg-slate-800" : "pointer-events-none bg-slate-400")}>
                    <Video size={17}/> پەیوەستکردنی TikTok
                  </a>
                  {!connection?.configured && <p className="mt-2 text-xs text-amber-700">پێویستە سەرەتا TIKTOK_CLIENT_KEY، TIKTOK_CLIENT_SECRET و TIKTOK_TOKEN_ENCRYPTION_KEY لە Vercel زیاد بکرێن.</p>}
                </div>
              )}
            </section>

            {isConnected && creatorInfo && (
              <>
                {creatorInfo.can_post === false && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">ئەم هەژمارە ناتوانێت ئێستا پۆستی نوێ بڵاو بکاتەوە. دواتر هەوڵ بدە.</div>}
                <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-black text-slate-900">ئامادەکردنی پۆست</h2>
                      <p className="mt-1 text-sm text-slate-500">بەرهەمێک هەڵبژێرە، زانیارییەکان پێداچوونەوەیان بکە و پاشان بڵاوی بکەرەوە.</p>
                    </div>
                    <span className="rounded-lg bg-orange-50 p-2 text-orange-700"><UploadCloud size={20}/></span>
                  </div>

                  <div className="mt-5 grid gap-5 lg:grid-cols-[1.05fr_.95fr]">
                    <div className="space-y-4">
                      <label className="block">
                        <span className="mb-1.5 block text-sm font-bold text-slate-700">بەرهەمی شاخ</span>
                        <select value={productId} onChange={(event) => setProductId(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-orange-400">
                          {products.map((product) => <option key={product.id} value={product.id}>{product.title} — {Number(product.price_iqd).toLocaleString("en-US")} IQD</option>)}
                        </select>
                        {!products.length && <span className="mt-1 block text-xs text-amber-700">هیچ بەرهەمی پەسەندکراو و بەردەست نییە.</span>}
                      </label>

                      <label className="block">
                        <span className="mb-1.5 block text-sm font-bold text-slate-700">ناونیشانی پۆست</span>
                        <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={90} className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-orange-400" placeholder="ناونیشان..."/>
                        <span className="mt-1 block text-right text-xs text-slate-400">{title.length}/90</span>
                      </label>

                      <label className="block">
                        <span className="mb-1.5 block text-sm font-bold text-slate-700">وەسف و زانیارییەکانی پۆست</span>
                        <textarea value={caption} onChange={(event) => setCaption(event.target.value)} rows={7} maxLength={videoFile ? 1800 : 4000} className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm leading-6 outline-none focus:border-orange-400" placeholder="وەسفی بەرهەم و زانیارییەکان..."/>
                        <span className="mt-1 block text-right text-xs text-slate-400">{caption.length}/{videoFile ? 1800 : 4000}</span>
                      </label>

                      <div>
                        <span className="mb-2 block text-sm font-bold text-slate-700">میدیا</span>
                        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-orange-300">
                          <input type="radio" checked={!videoFile} onChange={() => setVideoFile(null)} className="accent-orange-500"/>
                          <ImageIcon size={20} className="text-orange-600"/>
                          <span className="text-sm font-bold text-slate-700">وێنەی بەرهەم</span>
                        </label>
                        <label className="mt-2 flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-orange-300">
                          <input type="radio" checked={Boolean(videoFile)} onChange={() => document.getElementById("tiktok-video-file")?.click()} className="accent-orange-500"/>
                          <Video size={20} className="text-orange-600"/>
                          <span className="text-sm font-bold text-slate-700">ڤیدیۆی تایبەت بۆ ئەم پۆستە</span>
                        </label>
                        <input id="tiktok-video-file" type="file" accept="video/mp4,video/quicktime,video/webm" className="hidden" onChange={(event) => void chooseVideo(event.target.files?.[0] || null)}/>
                        <p className="mt-2 text-xs leading-5 text-slate-500">ڤیدیۆی MP4، MOV یان WebM تا ١٠٠ مێگابایت. ماوەی ڤیدیۆش بە سنووری ئەو هەژمارە ڕێکدەخرێت.</p>
                        {videoFile && <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-2 text-xs"><span className="truncate">{videoFile.name} · {videoDuration.toFixed(1)}s</span><button type="button" onClick={() => setVideoFile(null)} className="font-bold text-red-600">لابردن</button></div>}
                      </div>

                      <label className="block">
                        <span className="mb-1.5 block text-sm font-bold text-slate-700">ئاستی تایبەتییەتی (Privacy)</span>
                        <select value={privacyLevel} onChange={(event) => setPrivacyLevel(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-orange-400">
                          <option value="">تکایە هەڵبژێرە — هیچ هەڵبژاردنێک پێشوەختە نییە</option>
                          {(creatorInfo.privacy_level_options || []).map((option) => <option key={option} value={option}>{option === "PUBLIC_TO_EVERYONE" ? "هەمووان ببینن" : option === "MUTUAL_FOLLOW_FRIENDS" ? "هاوڕێی هاوبەش" : option === "FOLLOWER_OF_CREATOR" ? "شوێنکەوتووان" : option === "SELF_ONLY" ? "تەنها خۆم" : option}</option>)}
                        </select>
                      </label>

                      <div className="space-y-2 rounded-xl bg-slate-50 p-3">
                        <p className="text-sm font-black text-slate-800">کۆنترۆڵی بەکارهێنانی پۆست</p>
                        <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={!disableComment} onChange={(event) => setDisableComment(!event.target.checked)} disabled={creatorInfo.comment_disabled === true} className="accent-orange-500"/> ڕێگەدان بە کۆمێنت</label>
                        {videoFile && <><label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={!disableDuet} onChange={(event) => setDisableDuet(!event.target.checked)} disabled={creatorInfo.duet_disabled === true} className="accent-orange-500"/> ڕێگەدان بە Duet</label>
                        <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={!disableStitch} onChange={(event) => setDisableStitch(!event.target.checked)} disabled={creatorInfo.stitch_disabled === true} className="accent-orange-500"/> ڕێگەدان بە Stitch</label></>}
                      </div>

                      <div className="space-y-2 rounded-xl border border-orange-100 bg-orange-50/60 p-3">
                        <p className="text-sm font-black text-slate-800">ناسینەوەی ناوەڕۆکی بازرگانی</p>
                        <label className="flex items-start gap-2 text-sm leading-5 text-slate-700"><input type="checkbox" checked={brandContentToggle} onChange={(event) => setBrandContentToggle(event.target.checked)} className="mt-1 accent-orange-500"/> پەیوەندی بازرگانی/پێشکەشکردنی پارەدار بۆ براندێکی دیکە</label>
                        <label className="flex items-start gap-2 text-sm leading-5 text-slate-700"><input type="checkbox" checked={brandOrganicToggle} onChange={(event) => setBrandOrganicToggle(event.target.checked)} className="mt-1 accent-orange-500"/> ڕیکلامی کاروباری خۆمان (Shakh Store)</label>
                        <p className="text-xs text-slate-500">بەپێی جۆری پەیوەندی بازرگانی هەڵبژێرە؛ هەردووکیان لە یەک پۆستدا هەڵمەبژێرە.</p>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-3 py-2">
                          <span className="text-xs font-black text-slate-700">پێشبینینی پۆست</span>
                          <span className="text-[11px] text-slate-400">TikTok</span>
                        </div>
                        {videoFile && videoPreview ? <video src={videoPreview} controls className="aspect-[4/5] w-full bg-black object-contain"/> :
                          productImageUrl ? <img src={productImageUrl} alt={selectedProduct?.title || "بەرهەم"} className="aspect-[4/5] w-full object-cover"/> :
                          <div className="flex aspect-[4/5] items-center justify-center text-slate-400"><ImageIcon size={42}/></div>}
                        <div className="space-y-2 bg-white p-4">
                          <div className="text-sm font-black text-slate-900">{title || selectedProduct?.title || "ناونیشانی بەرهەم"}</div>
                          <div className="whitespace-pre-wrap break-words text-xs leading-6 text-slate-600">{caption || "وەسفی پۆست و زانیارییەکان لێرە پیشان دەدرێت."}</div>
                          {selectedProduct && <div className="border-t border-slate-100 pt-2 text-xs font-bold text-orange-700">{Number(selectedProduct.price_iqd).toLocaleString("en-US")} IQD · {selectedStore}</div>}
                        </div>
                      </div>
                      <button type="button" onClick={() => void publish()} disabled={busy || polling || !selectedProduct || !privacyLevel || creatorInfo.can_post === false || (!videoFile && !selectedProduct.image_path)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-black px-4 py-4 text-sm font-black text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50">
                        {busy ? <LoaderCircle className="animate-spin" size={18}/> : <Video size={18}/>} بڵاوکردنەوە لە هەژماری فەرمی TikTok
                      </button>
                      {publishStatus && <div className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm leading-6 text-blue-900">{publishStatus}{polling && <LoaderCircle size={15} className="mr-2 inline animate-spin"/>}</div>}
                      {publishResult?.productUrl && <a href={publishResult.productUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2 break-all text-xs font-bold text-blue-700"><ExternalLink size={14}/> بەستەری بەرهەم لە Shakh</a>}
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-900">
                        <b>تێبینی پەسەندکردنی TikTok:</b> تا ئەو کاتەی ئەپی Shakh پشکنینی Content Posting API تێنەپەڕێنێت، TikTok پۆستە ڕاستەوخۆکان بە تایبەتی دەکات. پێویستە دۆمەینی daim-post.online لە TikTok Developers پشتڕاست بکرێتەوە.
                      </div>
                    </div>
                  </div>
                </section>
              </>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
