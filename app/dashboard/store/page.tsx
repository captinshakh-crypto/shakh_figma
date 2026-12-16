"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Enums } from "@/lib/supabase/database.types";
import { PackagePlus, Pencil, Trash2, Eye, EyeOff, X, Save, Store, ImagePlus, Camera, Share2, Copy, Video, ShoppingCart, Plus, LayoutDashboard, ClipboardList, MapPin, Wallet, Gift, Settings, Headset, TrendingUp, ChevronLeft } from "lucide-react";
import ShakhBrand from "@/components/shakh-brand";
import { copyProductLink, shareProductToTikTok } from "@/lib/share-to-tiktok";
import MerchantShopLocationControl from "@/components/merchant-shop-location-control";
import ShakhStoreLocationControl from "@/components/shakh-store-location-control";

const merchantTypes: { value: Enums<"app_role">; label: string }[] = [
  { value: "supermarket", label: "سوپەرمارکێت" },
  { value: "restaurant", label: "چێشتخانە" },
  { value: "butcher_poultry", label: "گۆشت و سپیاتی" },
  { value: "grocery", label: "بەقالی" },
];

const roleNames: Record<string, string> = Object.fromEntries(merchantTypes.map((item) => [item.value, item.label]));

const units = [
  { value: "piece", label: "دانە" },
  { value: "kg", label: "کیلۆگرام" },
  { value: "g", label: "گرام" },
  { value: "liter", label: "لیتر" },
  { value: "pack", label: "پاکەت" },
  { value: "box", label: "کارتۆن" },
  { value: "portion", label: "پرس" },
  { value: "plate", label: "قاپ" },
  { value: "cup", label: "پەرداخ" },
  { value: "bottle", label: "بوتڵ" },
  { value: "bunch", label: "دەستە" },
];

const unitsByCategory: Record<string, string[]> = {
  supermarket: ["piece", "kg", "g", "liter", "pack", "box"],
  grocery: ["kg", "g", "piece", "bunch"],
  butcher_poultry: ["kg", "g", "piece"],
  restaurant: ["portion", "plate", "piece", "cup", "bottle", "box"],
};

function getUnitsForCategory(category: string) {
  const allowed = unitsByCategory[category];
  return allowed ? units.filter((unit) => allowed.includes(unit.value)) : units;
}

type Merchant = {
  id: string;
  business_name: string;
  merchant_type: Enums<"app_role">;
  address: string | null;
  description: string | null;
  approval_status: string;
};

type Category = { id: string; store_type: string; category_key: string; name: string; sort_order: number; is_active: boolean };
type Subcategory = { id: string; category_id: string; subcategory_key: string; name: string; sort_order: number; is_active: boolean };
type ProductVariant = { id: string; product_id: string; variant_label: string; price_iqd: number; cost_price_iqd: number | null; stock_quantity: number | null; image_path: string | null; is_active: boolean; sort_order: number };
type VariantDraft = { id?: string; variant_label: string; price: string; costPrice: string; image_path: string | null; image_file: File | null; image_preview: string | null };
type Product = {
  id: string;
  merchant_id: string | null;
  is_shakh_store: boolean;
  title: string;
  description: string | null;
  price_iqd: number;
  cost_price_iqd: number | null;
  referral_commission_iqd: number;
  stock_quantity: number | null;
  unit: string;
  category_key: string;
  category_id: string | null;
  subcategory_id: string | null;
  image_path: string | null;
  is_available: boolean;
  approval_status: string;
  rejection_reason: string | null;
  created_at: string;
  views_count: number;
  variants: ProductVariant[];
};

type DashboardOrder = {
  id: string;
  status: string;
  total_iqd: number | null;
  placed_at: string;
};

const dashboardOrderLabels: Record<string, string> = {
  placed: "نوێ",
  accepted: "پەسەندکراو",
  preparing: "ئامادەکردن",
  ready_for_pickup: "ئامادەی وەرگرتن",
  assigned: "کاپتن دیاریکرا",
  picked_up: "لە ڕێگادا",
  delivered: "گەیەنرا",
  rejected: "ڕەتکراوە",
  cancelled: "هەڵوەشێنراوە",
};

const emptyProduct = {
  title: "",
  description: "",
  price: "",
  costPrice: "",
  referralCommission: "",
  stock: "",
  unit: "piece",
  category: "",
  categoryId: "",
  subcategoryId: "",
};

const categoryVisuals: Record<string, { icon: string; hint: string; image?: string }> = {
  supermarket: { icon: "🛒", hint: "خواردەمەنی و پێداویستی ماڵ" },
  restaurant: { icon: "🍽️", hint: "خواردن و خواردنەوەی ئامادە" },
  grocery: { icon: "🥬", hint: "سەوزەوات و پێداویستی ڕۆژانە" },
  butcher_poultry: { icon: "🥩", hint: "گۆشت، مریشک و سپیاتی" },
  groceries: { icon: "🌾", hint: "برنج، دانەوێڵە و پاقلەمەنی", image: "/category-covers/groceries.svg" },
  cleaning: { icon: "🧴", hint: "پاککەرەوە و جلشۆر", image: "/category-covers/cleaning.svg" },
  biscuits_snacks: { icon: "🍪", hint: "بسکویت و خواردنی سووک", image: "/category-covers/biscuits-snacks.svg" },
  dairy: { icon: "🥛", hint: "شیر، ماست و پەنیر", image: "/category-covers/dairy.svg" },
  beverages: { icon: "🧃", hint: "ئاو و خواردنەوە", image: "/category-covers/beverages.svg" },
  personal_care: { icon: "🧼", hint: "چاودێری و پاکوخاوێنی" },
  frozen: { icon: "🧊", hint: "بەرهەمی ساردکراو" },
  meals: { icon: "🍛", hint: "خواردنی سەرەکی و ناوخۆیی", image: "/category-covers/main-meals.svg" },
  grills: { icon: "🍢", hint: "کەباب و گریل" },
  fast_food: { icon: "🌯", hint: "برگر، پیتزا، شاورمە و لێفە", image: "/category-covers/fast-food.svg" },
  sides: { icon: "🍟", hint: "سوورکراوە و خواردنی لاوەکی", image: "/category-covers/fried-foods.svg" },
  breakfast: { icon: "🍳", hint: "خواردنی بەیانی" },
  drinks: { icon: "🥤", hint: "خواردنەوەکان" },
  desserts: { icon: "🍰", hint: "شیرینی و دێزێرت" },
  vegetables: { icon: "🥬", hint: "سەوزەوات" },
  fruits: { icon: "🍎", hint: "میوەی تازە" },
  beef: { icon: "🥩", hint: "جۆرەکانی گۆشت" },
  chicken: { icon: "🍗", hint: "گۆشتی مریشک" },
  spices: { icon: "🌶️", hint: "بەهارات و سپیاتی" },
  staples: { icon: "🫘", hint: "نیسک، نۆک و لوبیا" },
  sweets: { icon: "🍫", hint: "شیرینی و چۆکڵێت" },
  bread_bakery: { icon: "🥖", hint: "نان و بەرهەمی نانەوا" },
  household: { icon: "🏠", hint: "پێداویستی ماڵ" },
};

function categoryVisual(categoryKey: string) {
  return categoryVisuals[categoryKey] || { icon: "📦", hint: "کاڵا و پێداویستییەکان" };
}

async function compressProductImage(file: File): Promise<File> {
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("قەبارەی وێنە نابێت لە ١٠MB زیاتر بێت.");
  }
  if (typeof createImageBitmap !== "function") return file;
  const bitmap = await createImageBitmap(file);
  try {
    const maxDimension = 1800;
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("نەتوانرا وێنە ئامادە بکرێت.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((value) => value ? resolve(value) : reject(new Error("کەمکردنەوەی قەبارەی وێنە سەرکەوتوو نەبوو.")), "image/webp", 0.82);
    });
    const extension = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
    const baseName = file.name.replace(/\\.[^.]+$/, "") || "product-image";
    return new File([blob], baseName + "." + extension, { type: blob.type || "image/jpeg", lastModified: Date.now() });
  } finally {
    bitmap.close();
  }
}

function formatIQD(value: number) {
  return value.toLocaleString("en-US") + " د.ع";
}

export default function StorePage() {
  const [role, setRole] = useState("");
  const [walletBalance, setWalletBalance] = useState(0);
  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [merchantNames, setMerchantNames] = useState<Record<string, string>>({});
  const [products, setProducts] = useState<Product[]>([]);
  const [shareCounts, setShareCounts] = useState<Record<string, number>>({});
  const [recentOrders, setRecentOrders] = useState<DashboardOrder[]>([]);
  const [totalOrders, setTotalOrders] = useState(0);
  const [catalogCategories, setCatalogCategories] = useState<Category[]>([]);
  const [catalogSubcategories, setCatalogSubcategories] = useState<Subcategory[]>([]);
  const [formStoreType, setFormStoreType] = useState("shakh_store");
  const [variantDrafts, setVariantDrafts] = useState<VariantDraft[]>([]);
  const [loadingVariants, setLoadingVariants] = useState(false);
  const variantLoadRequest = useRef(0);
  const [business, setBusiness] = useState("");
  const [applicationType, setApplicationType] = useState<Enums<"app_role">>("restaurant");
  const [address, setAddress] = useState("");
  const [form, setForm] = useState(emptyProduct);
  const [image, setImage] = useState<File | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [search, setSearch] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState<"all" | "available" | "unavailable">("all");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  const isAdmin = role === "super_admin";
  const formCategories = catalogCategories.filter((item) => item.store_type === formStoreType && item.is_active);
  const formSubcategories = catalogSubcategories.filter((item) => item.category_id === form.categoryId && item.is_active);
  const formUnits = getUnitsForCategory(formStoreType);

  useEffect(() => {
    if (!cameraOpen) return;
    let cancelled = false;

    async function startCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("ئەم وێبگەڕە پشتگیری کامێرای ڕاستەوخۆ ناکات. لە Chrome نوێ و بە بەستەری HTTPS هەوڵ بدە.");
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        cameraStreamRef.current = stream;
        const video = cameraVideoRef.current;
        if (!video) throw new Error("کامێرا ئامادە نەبوو. تکایە دووبارە هەوڵ بدە.");
        video.srcObject = stream;
        await video.play();
        if (!cancelled) setCameraReady(true);
      } catch (error) {
        cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
        cameraStreamRef.current = null;
        if (cancelled) return;

        const errorName = error instanceof DOMException ? error.name : "";
        if (errorName === "NotAllowedError" || errorName === "SecurityError") {
          setCameraError("مۆڵەتی بەکارهێنانی کامێرا نەدراوە. لە ڕێکخستنەکانی وێبگەڕدا مۆڵەتی کامێرا بۆ Shakh چالاک بکە.");
        } else if (errorName === "NotFoundError") {
          setCameraError("هیچ کامێرایەک لەم ئامێرەدا نەدۆزرایەوە.");
        } else if (errorName === "NotReadableError") {
          setCameraError("کامێرا لەلایەن ئەپێکی ترەوە بەکاردەهێنرێت. ئەو ئەپە دابخە و دووبارە هەوڵ بدە.");
        } else {
          setCameraError(error instanceof Error ? error.message : "کردنەوەی کامێرا سەرکەوتوو نەبوو. مۆڵەتی کامێرا بپشکنە و دووبارە هەوڵ بدە.");
        }
      }
    }

    setCameraReady(false);
    setCameraError("");
    void startCamera();

    return () => {
      cancelled = true;
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    };
  }, [cameraOpen]);

  async function captureProductPhoto() {
    const video = cameraVideoRef.current;
    if (!video || video.videoWidth <= 0 || video.videoHeight <= 0) {
      setCameraError("وێنەی کامێرا هێشتا ئامادە نییە. چەند چرکەیەک چاوەڕێ بکە و دووبارە هەوڵ بدە.");
      return;
    }

    try {
      const maxDimension = 1800;
      const scale = Math.min(1, maxDimension / Math.max(video.videoWidth, video.videoHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("نەتوانرا وێنەی کامێرا ئامادە بکرێت.");
      context.drawImage(video, 0, 0, canvas.width, canvas.height);

      const toJpeg = (quality: number) => new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (blob) => blob ? resolve(blob) : reject(new Error("گرتنی وێنە سەرکەوتوو نەبوو.")),
          "image/jpeg",
          quality
        );
      });

      let blob = await toJpeg(0.88);
      if (blob.size > 10 * 1024 * 1024) blob = await toJpeg(0.72);
      if (blob.size > 10 * 1024 * 1024) {
        throw new Error("قەبارەی وێنەکە زیاترە لە ١٠MB. تکایە لە دوورییەکی نزیکتر وێنە بگرە.");
      }

      const file = new File([blob], `shakh-product-${Date.now()}.jpg`, {
        type: "image/jpeg",
        lastModified: Date.now(),
      });
      setImage(file);
      setCameraReady(false);
      setCameraOpen(false);
      setCameraError("");
    } catch (error) {
      setCameraError(error instanceof Error ? error.message : "پاشەکەوتکردنی وێنەی کامێرا سەرکەوتوو نەبوو.");
    }
  }

  async function load() {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { window.location.href = "/login"; return; }

    const { data: profile, error: profileError } = await supabase
      .from("profiles").select("role").eq("id", user.id).single();
    if (profileError) throw profileError;

    const currentRole = profile.role || "customer";
    let scopedMerchantId: string | null = null;
    setRole(currentRole);
    const currentStoreType = currentRole === "super_admin" ? "shakh_store" : currentRole;
    setFormStoreType(currentStoreType);
    const [categoryResult, subcategoryResult] = await Promise.all([
      supabase.from("product_categories").select("id,store_type,category_key,name,sort_order,is_active").order("sort_order"),
      supabase.from("product_subcategories").select("id,category_id,subcategory_key,name,sort_order,is_active").order("sort_order"),
    ]);
    if (categoryResult.error) throw categoryResult.error;
    if (subcategoryResult.error) throw subcategoryResult.error;
    setCatalogCategories((categoryResult.data || []) as Category[]);
    setCatalogSubcategories((subcategoryResult.data || []) as Subcategory[]);
    if (!editing) {
      const firstCategory = (categoryResult.data || []).find((item) => item.store_type === currentStoreType && item.is_active);
      if (firstCategory) setForm((old) => old.categoryId ? old : ({ ...old, category: firstCategory.category_key, categoryId: firstCategory.id }));
    }
    if (currentRole !== "super_admin") {
      const { data: wallet } = await supabase.from("wallets").select("balance_iqd").eq("user_id", user.id).maybeSingle();
      setWalletBalance(wallet?.balance_iqd || 0);
    }

    if (currentRole === "super_admin") {
      setMerchant(null);
    } else {
      const { data: merchantData, error: merchantError } = await supabase
        .from("merchant_profiles")
        .select("id,business_name,merchant_type,address,description,approval_status")
        .eq("user_id", user.id).maybeSingle();
      if (merchantError) throw merchantError;
      setMerchant(merchantData);
      if (merchantData?.approval_status === "approved" && merchantData.merchant_type === currentRole) scopedMerchantId = merchantData.id;
      if (merchantData?.approval_status !== "approved" || merchantData.merchant_type !== currentRole) {
        setProducts([]);
        setLoading(false);
        return;
      }
    }

    let query = supabase.from("products")
      .select("id,merchant_id,is_shakh_store,title,description,price_iqd,cost_price_iqd,referral_commission_iqd,stock_quantity,unit,category_key,category_id,subcategory_id,image_path,is_available,approval_status,rejection_reason,created_at,views_count")
      .order("created_at", { ascending: false });

    // Super Admin must see every product post here, including merchant-owned posts.
    if (currentRole !== "super_admin" && scopedMerchantId) query = query.eq("merchant_id", scopedMerchantId);
    else if (currentRole !== "super_admin") {
      const { data: ownerMerchant } = await supabase.from("merchant_profiles")
        .select("id,merchant_type,approval_status").eq("user_id", user.id).maybeSingle();
      if (!ownerMerchant || ownerMerchant.approval_status !== "approved" || ownerMerchant.merchant_type !== currentRole) {
        setProducts([]);
        setLoading(false);
        return;
      }
      scopedMerchantId = ownerMerchant.id;
      query = query.eq("merchant_id", ownerMerchant.id);
    }

    const { data, error } = await query;
    if (error) throw error;

    const rows = data || [];
    const productIds = rows.map((product) => product.id);
    let variantRows: ProductVariant[] = [];
    if (productIds.length > 0) {
      const { data: variantsData, error: variantsError } = await supabase
        .from("product_variants")
        .select("id,product_id,variant_label,price_iqd,cost_price_iqd,stock_quantity,image_path,is_active,sort_order")
        .in("product_id", productIds).eq("is_active", true).order("sort_order");
      if (variantsError) throw variantsError;
      variantRows = (variantsData || []) as ProductVariant[];
    }
    const variantsByProduct = new Map<string, ProductVariant[]>();
    for (const variant of variantRows) {
      const group = variantsByProduct.get(variant.product_id) || [];
      group.push(variant);
      variantsByProduct.set(variant.product_id, group);
    }
    const productsWithVariants = rows.map((product) => ({
      ...product,
      variants: variantsByProduct.get(product.id) || [],
    }));
    if (currentRole === "super_admin") {
      const merchantIds = [...new Set(rows.map((product) => product.merchant_id).filter((id): id is string => Boolean(id)))];
      if (merchantIds.length > 0) {
        const { data: merchantRows, error: merchantNamesError } = await supabase
          .from("merchant_profiles")
          .select("id,business_name")
          .in("id", merchantIds);
        if (merchantNamesError) throw merchantNamesError;
        setMerchantNames(Object.fromEntries((merchantRows || []).map((item) => [item.id, item.business_name])));
      } else {
        setMerchantNames({});
      }
    } else {
      setMerchantNames({});
    }

    setProducts(productsWithVariants);
    if (scopedMerchantId) {
      const { data: orderRows, count, error: orderError } = await supabase
        .from("orders")
        .select("id,status,total_iqd,placed_at", { count: "exact" })
        .eq("merchant_id", scopedMerchantId)
        .order("placed_at", { ascending: false })
        .limit(6);
      if (!orderError) {
        setRecentOrders((orderRows || []) as DashboardOrder[]);
        setTotalOrders(count ?? (orderRows || []).length);
      } else {
        setRecentOrders([]);
        setTotalOrders(0);
      }
    } else {
      setRecentOrders([]);
      setTotalOrders(0);
    }
    setLoading(false);
  }

  useEffect(() => {
    load().catch(() => { setMessage("نەتوانرا بەشی فرۆشگا باربکرێت."); setLoading(false); });
  }, []);

  // Keep the merchant inventory card and available/unavailable filters in sync
  // when checkout decrements stock or another authorized action changes a product.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("merchant-product-inventory-live")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "products" }, () => {
        void load().catch(() => setMessage("نوێکردنەوەی کۆگا سەرکەوتوو نەبوو."));
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const filteredProducts = useMemo(() => products.filter((product) => {
    const matchesSearch = (product.title + " " + (product.description || "")).toLowerCase().includes(search.toLowerCase());
    const outOfStock = product.stock_quantity === 0;
    const matchesAvailability = availabilityFilter === "all"
      || (availabilityFilter === "available" && product.is_available && !outOfStock)
      || (availabilityFilter === "unavailable" && (!product.is_available || outOfStock));
    return matchesSearch && matchesAvailability;
  }), [products, search, availabilityFilter]);

  function setVariantImage(index: number, file: File | null) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setMessage("وێنەی جۆر دەبێت JPG یان PNG یان WebP بێت و قەبارەکەی زیاتر نەبێت لە ١٠MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setVariantDrafts((current) => current.map((row, rowIndex) => rowIndex === index
      ? { ...row, image_file: file, image_preview: typeof reader.result === "string" ? reader.result : null }
      : row));
    reader.readAsDataURL(file);
  }

  function resetProductForm() {
    variantLoadRequest.current += 1;
    setEditing(null);
    setLoadingVariants(false);
    setVariantDrafts([]);
    setFormStoreType(isAdmin ? "shakh_store" : role);
    const firstCategory = catalogCategories.find((item) => item.store_type === (isAdmin ? "shakh_store" : role) && item.is_active);
    setForm({ ...emptyProduct, category: firstCategory?.category_key || "", categoryId: firstCategory?.id || "" });
    setImage(null);
  }

  function startEditing(product: Product) {
    setEditing(product);
    const productCategory = catalogCategories.find((item) => item.id === product.category_id)
      || catalogCategories.find((item) => item.store_type === (product.is_shakh_store ? "shakh_store" : role) && item.category_key === product.category_key);
    setFormStoreType(productCategory?.store_type || (product.is_shakh_store ? "shakh_store" : role));
    setForm({
      title: product.title,
      description: product.description || "",
      price: String(product.price_iqd),
      costPrice: product.cost_price_iqd === null ? "" : String(product.cost_price_iqd),
      referralCommission: String(product.referral_commission_iqd || 0),
      stock: product.stock_quantity === null ? "" : String(product.stock_quantity),
      unit: product.unit,
      category: product.category_key,
      categoryId: productCategory?.id || "",
      subcategoryId: product.subcategory_id || "",
    });
    setImage(null);
    const requestId = ++variantLoadRequest.current;
    setLoadingVariants(true);
    setVariantDrafts([]);
    void (async () => {
      try {
        const { data, error } = await createClient().from("product_variants")
          .select("id,product_id,variant_label,price_iqd,cost_price_iqd,stock_quantity,image_path,is_active,sort_order")
          .eq("product_id", product.id).order("sort_order");
        if (requestId !== variantLoadRequest.current) return;
        if (error) {
          setMessage("نەتوانرا جۆرەکانی کاڵا باربکرێن: " + error.message);
          return;
        }
        const activeVariants = ((data || []) as ProductVariant[]).filter((variant) => variant.is_active);
        if (product.stock_quantity === null && activeVariants.length > 0 && activeVariants.every((variant) => variant.stock_quantity !== null)) {
          const legacyCombinedStock = activeVariants.reduce((total, variant) => total + (variant.stock_quantity || 0), 0);
          setForm((old) => old.stock.trim() ? old : { ...old, stock: String(legacyCombinedStock) });
        }
        setVariantDrafts(activeVariants.map((variant) => ({
          id: variant.id,
          variant_label: variant.variant_label,
          price: String(variant.price_iqd),
          costPrice: variant.cost_price_iqd === null ? "" : String(variant.cost_price_iqd),
          image_path: variant.image_path || null,
          image_file: null,
          image_preview: variant.image_path ? createClient().storage.from("product-images").getPublicUrl(variant.image_path).data.publicUrl : null,
        })));
      } catch {
        if (requestId === variantLoadRequest.current) setMessage("هەڵەیەک ڕوویدا لە بارکردنی جۆرەکانی کاڵا.");
      } finally {
        if (requestId === variantLoadRequest.current) setLoadingVariants(false);
      }
    })();
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function applyForStore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const { error } = await createClient().rpc("request_merchant_account", {
        p_business_name: business.trim(),
        p_merchant_type: applicationType,
        p_address: address.trim(),
      });
      if (error) throw error;
      setMessage("داواکاری دوکان نێردرا. دوای پەسەندکردنی سوپەر ئەدمین دەتوانیت کاڵا زیاد بکەیت.");
      setBusiness("");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "ناردنی داواکاری دوکان سەرکەوتوو نەبوو.");
    } finally {
      setSaving(false);
    }
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const price = Number(form.price);
    const stock = form.stock.trim() === "" ? null : Number(form.stock);
    if (!Number.isSafeInteger(price) || price <= 0) {
      setMessage("نرخ دەبێت ژمارەیەکی تەواوی زیاتر لە سفر بێت.");
      return;
    }
    if (loadingVariants) {
      setMessage("تکایە چاوەڕێی بارکردنی جۆرەکانی کاڵا بکە پێش پاشەکەوتکردن.");
      return;
    }
    if (!form.categoryId || !form.category) {
      setMessage("تکایە کاتەگۆرییەکی چالاک هەڵبژێرە.");
      return;
    }
    const chosenCategory = catalogCategories.find((item) => item.id === form.categoryId && item.store_type === formStoreType && item.is_active);
    if (!chosenCategory) {
      setMessage("کاتەگۆرییەکە لە لیستی ناوەندی چالاک نییە؛ دووبارە هەڵیبژێرە.");
      return;
    }
    const chosenSubcategory = catalogSubcategories.find((item) =>
      item.id === form.subcategoryId && item.category_id === chosenCategory.id && item.is_active
    );
    const hasActiveSubcategories = catalogSubcategories.some((item) =>
      item.category_id === chosenCategory.id && item.is_active
    );
    if (hasActiveSubcategories && !chosenSubcategory) {
      setMessage("تکایە ژێرکاتەگۆرییەکی گونجاو هەڵبژێرە بۆ ئەوەی کاڵاکە بە دروستی پۆلێن بکرێت.");
      return;
    }
    if (form.subcategoryId && !chosenSubcategory) {
      setMessage("ژێرکاتەگۆرییەکە لەگەڵ کاتەگۆریی سەرەکی ناگونجێت؛ دووبارە هەڵیبژێرە.");
      return;
    }
    const costPrice = form.costPrice.trim() === "" ? null : Number(form.costPrice);
    const referralCommission = Number(form.referralCommission || 0);
    if (!Number.isSafeInteger(referralCommission) || referralCommission < 0) {
      setMessage("خەڵاتی شێر دەبێت سفر یان ژمارەیەکی تەواوی ئەرێنی بێت.");
      return;
    }
    if (isAdmin && (costPrice === null || !Number.isSafeInteger(costPrice) || costPrice < 0)) {
      setMessage("نرخی کڕین دەبێت ژمارەیەکی تەواوی سفر یان زیاتر بێت.");
      return;
    }
    if (stock !== null && (!Number.isFinite(stock) || stock < 0 || stock > 100000000)) {
      setMessage("بڕی کۆگا نابێت ژمارەیەکی نەرێنی یان نادروست بێت.");
      return;
    }
    const parsedVariants = variantDrafts.map((variant) => ({
      id: variant.id,
      variant_label: variant.variant_label.trim(),
      price_iqd: Number(variant.price),
      cost_price_iqd: variant.costPrice.trim() === "" ? null : Number(variant.costPrice),
      image_path: variant.image_path,
      image_file: variant.image_file,
    }));
    for (const variant of parsedVariants) {
      if (!variant.variant_label || !Number.isSafeInteger(variant.price_iqd) || variant.price_iqd <= 0) {
        setMessage("هەر جۆرێک دەبێت ناو و نرخی دروستی هەبێت.");
        return;
      }
      if (isAdmin && (variant.cost_price_iqd === null || !Number.isSafeInteger(variant.cost_price_iqd) || variant.cost_price_iqd < 0)) {
        setMessage("نرخی کڕینی هەر ڕەنگێک دەبێت سفر یان ژمارەیەکی تەواوی دروست بێت.");
        return;
      }
      if (!variant.image_path && !variant.image_file && !variant.id) {
        setMessage("تکایە وێنەی هەر ڕەنگێکی نوێ زیاد بکە.");
        return;
      }
      if (variant.image_file && (!["image/jpeg", "image/png", "image/webp"].includes(variant.image_file.type) || variant.image_file.size > 10 * 1024 * 1024)) {
        setMessage("وێنەی هەر جۆرێک دەبێت JPG یان PNG یان WebP بێت و تا ١٠MB بێت.");
        return;
      }
    }
    if (image && (!["image/jpeg", "image/png", "image/webp"].includes(image.type) || image.size > 10 * 1024 * 1024)) {
      setMessage("وێنە دەبێت JPG یان PNG یان WebP بێت و قەبارەکەی زیاتر نەبێت لە ١٠MB.");
      return;
    }

    setSaving(true);
    setMessage("");
    const supabase = createClient();
    let uploadedPath: string | null = null;
    let keepUploadedPath = false;
    const uploadedVariantPaths: string[] = [];
    let keepUploadedVariantPaths = false;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("تکایە دووبارە بچۆ ژوورەوە.");

      if (image) {
        const uploadFile = await compressProductImage(image);
        if (uploadFile.size > 10 * 1024 * 1024) throw new Error("دوای گونجاندنیش قەبارەی وێنە لە ١٠MB زیاترە.");
        const extension = uploadFile.type === "image/png" ? "png" : uploadFile.type === "image/webp" ? "webp" : "jpg";
        uploadedPath = `${user.id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from("product-images").upload(uploadedPath, uploadFile, {
          contentType: uploadFile.type,
          upsert: false,
        });
        if (uploadError) throw uploadError;
      }

      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        price_iqd: parsedVariants.length ? Math.min(...parsedVariants.map((v) => v.price_iqd)) : price,
        ...(isAdmin ? { cost_price_iqd: costPrice } : {}),
        referral_commission_iqd: referralCommission,
        stock_quantity: stock,
        unit: form.unit,
        category_key: chosenCategory.category_key,
        category_id: chosenCategory.id,
        subcategory_id: chosenSubcategory?.id || null,
        ...(uploadedPath ? { image_path: uploadedPath } : {}),
      };

      const result = editing
        ? await supabase.from("products").update(payload).eq("id", editing.id).select("id").single()
        : await supabase.from("products").insert({
            ...payload,
            merchant_id: isAdmin ? null : merchant?.id,
            is_shakh_store: isAdmin,
            is_available: true,
          }).select("id").single();
      if (result.error) throw result.error;
      const productId = result.data.id;
      keepUploadedPath = true;

      let retainedVariantIds = new Set<string>();
      const replacedVariantImagePaths: string[] = [];
      if (parsedVariants.length) {
        for (const variant of parsedVariants) {
          if (!variant.image_file) continue;
          const uploadFile = await compressProductImage(variant.image_file);
          if (uploadFile.size > 10 * 1024 * 1024) throw new Error("دوای گونجاندنیش قەبارەی وێنەی جۆر لە ١٠MB زیاترە.");
          const extension = uploadFile.type === "image/png" ? "png" : uploadFile.type === "image/webp" ? "webp" : "jpg";
          const path = `${user.id}/variants/${crypto.randomUUID()}.${extension}`;
          const { error: uploadError } = await supabase.storage.from("product-images").upload(path, uploadFile, { contentType: uploadFile.type, upsert: false });
          if (uploadError) throw uploadError;
          uploadedVariantPaths.push(path);
          if (variant.image_path) replacedVariantImagePaths.push(variant.image_path);
          variant.image_path = path;
        }
        const variantPayload = parsedVariants.map((variant, index) => ({
          ...(variant.id ? { id: variant.id } : {}),
          product_id: productId,
          variant_label: variant.variant_label,
          color_name: null,
          color_hex: null,
          scent: null,
          size_label: null,
          unit: form.unit,
          price_iqd: variant.price_iqd,
          cost_price_iqd: variant.cost_price_iqd,
          stock_quantity: null,
          sku: null,
          image_path: variant.image_path,
          sort_order: index,
          is_active: true,
        }));
        const { data: upsertedVariantRows, error: variantsError } = await supabase.from("product_variants").upsert(variantPayload).select("id");
        if (variantsError) throw variantsError;
        retainedVariantIds = new Set((upsertedVariantRows || []).map((variant) => variant.id));
      }

      // Only deactivate removed options after all submitted options were saved successfully.
      const { data: savedVariantRows, error: variantListError } = await supabase
        .from("product_variants").select("id,image_path").eq("product_id", productId);
      if (variantListError) throw variantListError;
      const removedVariantRows = (savedVariantRows || []).filter((variant) => !retainedVariantIds.has(variant.id));
      const retainedImagePaths = new Set(parsedVariants.map((variant) => variant.image_path).filter((path): path is string => Boolean(path)));
      const removedVariantIds = removedVariantRows.map((variant) => variant.id);
      if (removedVariantIds.length) {
        const { error: deactivateError } = await supabase.from("product_variants")
          .update({ is_active: false }).in("id", removedVariantIds);
        if (deactivateError) throw deactivateError;
      }

      keepUploadedVariantPaths = true;
      const obsoleteVariantPaths = [...new Set([...replacedVariantImagePaths, ...(savedVariantRows || []).map((variant) => variant.image_path).filter((path): path is string => Boolean(path) && !retainedImagePaths.has(path as string))])];
      if (obsoleteVariantPaths.length) await supabase.storage.from("product-images").remove(obsoleteVariantPaths);
      if (uploadedPath && editing?.image_path) {
        await supabase.storage.from("product-images").remove([editing.image_path]);
      }

      setMessage(editing ? "کاڵا و جۆرەکانی نوێ کرانەوە." : isAdmin ? "کاڵا و جۆرەکانی بۆ شاخ ستۆر زیاد کران." : "پۆستەکەت نێردرا بۆ سوپەر ئەدمین. تا دیاریکردنی کۆمسیۆن، ناچالاک و نادیار دەمێنێتەوە؛ ئاگادارکردنەوەش بۆت نێردرا.");
      resetProductForm();
      await load();
    } catch (error) {
      if (uploadedPath && !keepUploadedPath) await supabase.storage.from("product-images").remove([uploadedPath]);
      if (uploadedVariantPaths.length && !keepUploadedVariantPaths) await supabase.storage.from("product-images").remove(uploadedVariantPaths);
      setMessage(error instanceof Error ? error.message : "پاشەکەوتکردنی کاڵا سەرکەوتوو نەبوو.");
    } finally {
      setSaving(false);
    }
  }

  async function shareProductLink(product: Product) {
    if (product.approval_status !== "approved" || !product.is_available || product.stock_quantity === 0) {
      setMessage("تەنها پۆستی پەسەندکراو و بەردەست دەتوانرێت شێر بکرێت.");
      return;
    }

    const url = new URL("https://www.daim-post.online/shop");
    url.searchParams.set("product", product.id);
    const imageUrl = product.image_path
      ? createClient().storage.from("product-images").getPublicUrl(product.image_path).data.publicUrl
      : null;
    const caption = `${product.title} — ${formatIQD(product.price_iqd)}. ئەم کاڵایە لە شاخ ببینە.`;

    try {
      const result = await shareProductToTikTok({
        title: product.title + " | SHAKH STORE",
        caption,
        url: url.toString(),
        imageUrl,
      });
      if (result === "cancelled") return;
      setMessage(result === "shared"
        ? "وێنە و زانیارییەکە نێردرا بۆ پەنجەرەی شێرکردن؛ TikTok هەڵبژێرە."
        : "وێنەکە داگرت و ناونیشان و لینکەکە کۆپی کرا؛ لە TikTok بڵاوی بکەرەوە.");
      setShareCounts((current) => ({ ...current, [product.id]: (current[product.id] || 0) + 1 }));
    } catch {
      setMessage("ئامادەکردنی شێرکردن سەرکەوتوو نەبوو؛ تکایە دووبارە هەوڵ بدە.");
    }
  }

  async function copyProductPostLink(product: Product) {
    const url = new URL("https://www.daim-post.online/shop");
    url.searchParams.set("product", product.id);
    try {
      await copyProductLink(url.toString());
      setMessage("لینکی هەمان پۆست کۆپی کرا؛ دەتوانیت لە هەر ئەپێک دایبنێیت.");
    } catch {
      setMessage("کۆپی کردنی لینک سەرکەوتوو نەبوو؛ تکایە دووبارە هەوڵ بدە.");
    }
  }

  async function shareProductReward(product: Product) {
    if (product.referral_commission_iqd <= 0) {
      setMessage("ئەم کاڵایە خەڵاتی شێری نییە؛ بڕی خەڵات لە پۆستەکە سفرە.");
      return;
    }
    if (product.approval_status !== "approved" || !product.is_available || product.stock_quantity === 0) {
      setMessage("تەنها پۆستی پەسەندکراو و بەردەست دەتوانرێت بۆ خەڵات شێر بکرێت.");
      return;
    }

    setSaving(true);
    setMessage("");
    try {
      const supabase = createClient();
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error("تکایە دووبارە بچۆ ژوورەوە.");

      const { data: existingCampaign, error: campaignError } = await supabase
        .from("reward_campaigns")
        .select("id")
        .eq("owner_user_id", user.id)
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (campaignError) throw campaignError;

      let campaignId = existingCampaign?.id;
      if (!campaignId) {
        const { data: createdCampaign, error: createError } = await supabase
          .from("reward_campaigns")
          .insert({
            owner_user_id: user.id,
            title: "لینکی شێرکردنی پۆستەکانم",
            description: "لینکی تایبەتی خاوەنی پۆست بۆ کاڵا خەڵاتدارەکان",
            reward_amount_iqd: 0,
            is_active: true,
          })
          .select("id")
          .single();
        if (createError) throw createError;
        campaignId = createdCampaign.id;
      }

      const url = new URL("https://www.daim-post.online/shop");
      url.searchParams.set("ref", campaignId);
      url.searchParams.set("product", product.id);
      const shareUrl = url.toString();
      const shareText = `ئەم کاڵایە لە شاخ ستۆر ببینە: ${product.title}. ئەگەر بە لینکەکەم داواکاری بکەیت و گەیاندن تەواو بێت، خەڵاتی شێر بۆ من تۆمار دەکرێت.`;

      if (typeof navigator.share === "function") {
        try {
          await navigator.share({ title: "SHAKH STORE | شاخ ستۆر", text: shareText, url: shareUrl });
          setMessage("لینکی تایبەتی ئەم پۆستە شێر کرا. خەڵات دوای گەیاندنی داواکاریی کڕیار بۆ جزدان زیاد دەبێت.");
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") return;
        }
      }

      try {
        await navigator.clipboard.writeText(shareUrl);
        setMessage("لینکی تایبەتی ئەم پۆستە کۆپی کرا. بۆ کڕیاری تر بینێرە؛ خەڵات دوای گەیاندن بۆ جزدان زیاد دەبێت.");
      } catch {
        setMessage("لینکی تایبەتی ئەم پۆستە: " + shareUrl);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "دروستکردنی لینکی شێرکردنی پۆست سەرکەوتوو نەبوو.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleAvailability(product: Product) {
    if (!product.is_available && product.stock_quantity === 0) {
      setMessage("کۆگای ئەم بەرهەمە تەواو بووە؛ سەرەتا لە دەستکاریکردندا ژمارەی کۆگا زیاد بکە، پاشان بەردەستی بکە.");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const { data, error } = await createClient().from("products")
        .update({ is_available: !product.is_available })
        .eq("id", product.id)
        .select("id,is_available")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("پۆستەکە نەدۆزرایەوە یان مۆڵەتی گۆڕینی دۆخت نییە.");
      setProducts((current) => current.map((item) => item.id === product.id ? { ...item, is_available: data.is_available } : item));
      setMessage(data.is_available ? "بەرهەمەکە دووبارە لە لیستی بەردەست دانرا." : "بەرهەمەکە خراوەتە لیستی بەردەست نەبوون و لە بازاڕ شاردرایەوە.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "گۆڕینی دۆخی بەردەستبوونی بەرهەم سەرکەوتوو نەبوو.");
    } finally {
      setSaving(false);
    }
  }

  async function removeProduct(product: Product) {
    if (!window.confirm(`دڵنیایت لە سڕینەوەی یەکجاری «${product.title}»؟ ئەم کردارە ناگەڕێتەوە. تەنها مێژووی داواکارییە کۆنەکان دەمێننەوە.`)) return;
    setSaving(true);
    setMessage("");
    const supabase = createClient();
    try {
      const { data, error } = await supabase.from("products")
        .delete()
        .eq("id", product.id)
        .select("id");
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error("هیچ پۆستێک نەسڕایەوە؛ پشکنینی دەسەڵات و هەبوونی پۆستەکە بکە.");
      }
      setProducts((current) => current.filter((item) => item.id !== product.id));
      if (product.image_path) await supabase.storage.from("product-images").remove([product.image_path]);
      setMessage("پۆستەکە بە یەکجاری سڕایەوە؛ مێژووی داواکارییە کۆنەکان پارێزراون.");
      if (editing?.id === product.id) resetProductForm();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "سڕینەوەی پۆست سەرکەوتوو نەبوو.");
    } finally {
      setSaving(false);
    }
  }

  const availableCount = products.filter((product) => product.is_available && product.stock_quantity !== 0).length;
  const lowStockCount = products.filter((product) => product.stock_quantity !== null && product.stock_quantity > 0 && product.stock_quantity <= 5).length;
  const recentOrderMax = Math.max(1, ...recentOrders.map((order) => Number(order.total_iqd || 0)));

  return (
    <main className="shakh-route-merchant-store shakh-merchant-v3 min-h-screen px-3 py-5 sm:px-5 sm:py-8">
      <div className="mx-auto grid max-w-[1600px] gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="shakh-merchant-sidebar hidden h-fit flex-col rounded-[1.8rem] bg-[#082b58] p-5 text-white shadow-[0_20px_45px_rgba(8,43,88,.18)] lg:sticky lg:top-5 lg:flex">
          <div className="rounded-2xl bg-gradient-to-br from-[#f47721] to-[#e45b15] px-3 py-3">
            <ShakhBrand size="sm" onDark />
          </div>
          <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-3" dir="rtl">
            <p className="text-[10px] font-bold text-blue-200">بەشی بەڕێوەبردن</p>
            <b className="mt-1 block text-sm font-black">{isAdmin ? "شاخ ستۆر" : merchant?.business_name || "دوکانی من"}</b>
            <span className="mt-1 block text-[10px] font-semibold text-blue-200">{isAdmin ? "سوپەر ئەدمین" : roleNames[role] || "بەڕێوەبەری دوکان"}</span>
          </div>
          <nav aria-label="ناڤی داشبۆرد" className="mt-5 space-y-1.5" dir="rtl">
            <Link href="#store-overview" className="flex items-center gap-3 rounded-xl bg-white/15 px-3 py-3 text-sm font-black text-white ring-1 ring-white/10"><LayoutDashboard size={17}/> پوختەی داشبۆرد</Link>
            <Link href="#products" className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold text-blue-100 transition hover:bg-white/10 hover:text-white"><Store size={17}/> پۆست و کاڵاکان</Link>
            <Link href="/dashboard/orders" className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold text-blue-100 transition hover:bg-white/10 hover:text-white"><ClipboardList size={17}/> داواکارییەکان</Link>
            {!isAdmin && <Link href="/dashboard/store/zones" className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold text-blue-100 transition hover:bg-white/10 hover:text-white"><MapPin size={17}/> زۆنی گەیاندن</Link>}
            <Link href="/dashboard/wallet" className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold text-blue-100 transition hover:bg-white/10 hover:text-white"><Wallet size={17}/> جزدان و مامەڵەکان</Link>
            <Link href="/dashboard/rewards" className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold text-blue-100 transition hover:bg-white/10 hover:text-white"><Gift size={17}/> شێر و خەڵات</Link>
            <Link href="/dashboard/profile" className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold text-blue-100 transition hover:bg-white/10 hover:text-white"><Settings size={17}/> پڕۆفایل</Link>
            {isAdmin && <Link href="/dashboard/admin" className="flex items-center gap-3 rounded-xl border border-orange-300/20 bg-orange-400/10 px-3 py-3 text-sm font-black text-orange-100"><TrendingUp size={17}/> پانێڵی سوپەر ئەدمین</Link>}
          </nav>
          <div className="mt-6 rounded-2xl border border-white/10 bg-gradient-to-br from-white/10 to-white/5 p-4" dir="rtl">
            <Headset size={20} className="text-[#ffae65]"/>
            <b className="mt-2 block text-sm">پێویستت بە یارمەتییە؟</b>
            <p className="mt-1 text-[11px] leading-6 text-blue-100">تیمی پشتگیری شاخ لەگەڵتە.</p>
            <Link href="/support" className="mt-3 inline-flex items-center gap-1 text-xs font-black text-[#ffb276]">پەیوەندی بکە <ChevronLeft size={14}/></Link>
          </div>
        </aside>
        <div className="mx-auto w-full min-w-0 max-w-6xl">
        <header className="shakh-store-banner relative mt-1 overflow-hidden rounded-[1.8rem] bg-gradient-to-l from-[#082b58] via-[#0d477b] to-[#1769aa] p-5 text-white shadow-[0_22px_55px_rgba(8,43,88,.2)] sm:p-8">
          <div className="pointer-events-none absolute -left-10 -top-20 h-72 w-72 rounded-full border-[32px] border-white/10"/>
          <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full border-[26px] border-orange-300/15"/>
          <div className="shakh-store-banner-content" dir="rtl">
            <div className="shakh-store-banner-copy text-right">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-black text-orange-100">
                <span className="h-2 w-2 rounded-full bg-[#ff9d43]"/> {isAdmin ? "SHAKH STORE · بەڕێوەبردنی گشتی" : roleNames[merchant?.merchant_type || role] || "داشبۆردی دوکان"}
              </div>
              <h1 dir="auto" className="mt-4 text-2xl font-black leading-[1.4] sm:text-3xl lg:text-4xl">{isAdmin ? "بەڕێوەبردنی شاخ ستۆر و پۆستەکان" : merchant?.business_name || "بەشی فرۆشگاکەت"}</h1>
              <p className="mt-3 text-xs font-medium leading-7 text-blue-100 sm:text-sm">کاڵا، نرخ، کۆگا، داواکاری و گەیاندن لە داشبۆردێکی یەکگرتوودا بەڕێوەببە.</p>
              {!isAdmin && merchant && <p className="mt-2 text-xs font-semibold text-blue-100">شوێنی دوکان: {merchant.address?.trim() || "شوێن تۆمار نەکراوە"}</p>}
              {isAdmin && <p className="mt-2 text-xs leading-6 text-blue-100">هەموو پۆستەکانی شاخ ستۆر و دوکانە هاوبەشەکان لێرە بەڕێوەببە؛ دەستکاریی پۆستی دوکاندار لە لای خاوەنی دوکان دەمێنێتەوە.</p>}
            </div>
            <div className="shakh-store-banner-actions">
              <Link href="/dashboard/orders" className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-xs font-black text-white transition hover:bg-white/20"><ClipboardList size={16}/> داواکارییەکان</Link>
              {!isAdmin && <Link href="/dashboard/store/zones" className="inline-flex items-center gap-2 rounded-xl bg-[#f47721] px-4 py-3 text-xs font-black text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-orange-600"><MapPin size={16}/> زۆنی گەیاندن</Link>}
              <Link href="/dashboard/wallet" className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-xs font-black text-white transition hover:bg-white/20"><Wallet size={16}/> جزدان</Link>
            </div>
          </div>
          <div className="shakh-store-banner-meta mt-5 border-t border-white/15 pt-4 text-xs font-bold text-blue-100" dir="rtl">
            <span className="inline-flex items-center gap-2"><TrendingUp size={15} className="text-[#ffad68]"/> پوختەی کارکردن</span>
            <span className="text-white/30">•</span>
            <span>{isAdmin ? "کۆنترۆڵی پۆست و بازاڕ" : "باڵانسی جزدان: " + walletBalance.toLocaleString("en-US") + " د.ع"}</span>
            {(isAdmin || merchant?.approval_status === "approved") && <span className="mr-auto inline-flex items-center gap-2 rounded-full bg-green-400/15 px-3 py-1.5 text-[10px] font-black text-green-100"><span className="h-1.5 w-1.5 rounded-full bg-green-300"/> دوکان چالاکە</span>}
          </div>
                  <div aria-hidden="true" className="shakh-store-banner-product pointer-events-none absolute left-7 top-1/2 hidden h-[160px] w-[220px] -translate-y-1/2 overflow-hidden rounded-3xl border border-white/20 bg-white/10 shadow-2xl 2xl:block">
            {(() => {
              const bannerProduct = products.find((item) => Boolean(item.image_path));
              return bannerProduct?.image_path
                ? <img src={createClient().storage.from("product-images").getPublicUrl(bannerProduct.image_path).data.publicUrl} alt="" className="h-full w-full object-cover opacity-80"/>
                : <div className="grid h-full w-full place-items-center text-white/70"><Store size={70} strokeWidth={1.2}/></div>;
            })()}
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#06234a] to-transparent px-3 pb-3 pt-8 text-right text-xs font-black text-white">شاخ ستۆر · دوکانی تایبەت</span>
          </div>
</header>

        {message && <p role="status" className="mt-5 rounded-xl bg-blue-50 p-4 text-sm text-blue-800">{message}</p>}
        {!isAdmin && merchant?.approval_status === "approved" && <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><b>ڕێسای کۆمسیۆنی پۆست:</b> هەر پۆستێکی نوێ تا سوپەر ئەدمین کۆمسیۆنی هەر دانەیەکی دیاری نەکات، ناچالاک و نادیار دەمێنێتەوە. دوای دیاریکردنی کۆمسیۆن، پۆستەکە چالاک دەبێت. کۆمسیۆن لە کاتی فرۆشتن و تەواوبوونی گەیاندن لە جزدان کەم دەکرێتەوە.</div>}

        {!isAdmin && merchant?.approval_status === "approved" && walletBalance <= 0 && <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">بۆ پۆستکردن یان دەستکاریکردنی کاڵا، جزدانەکەت نابێت بەتاڵ بێت. باڵانسی ئێستا: {walletBalance.toLocaleString("en-US")} د.ع. <Link href="/dashboard/wallet" className="font-black underline">پڕکردنەوەی جزدان</Link></div>}

        {role === "customer" && !merchant && (
          <section className="mt-6 rounded-2xl bg-white p-6 shadow-soft">
            <h2 className="text-xl font-black">داواکاری کردن بۆ کردنەوەی دوکان</h2>
            <p className="mt-2 text-sm text-slate-500">جۆری دوکانەکەت هەڵبژێرە. دوای پەسەندکردنی سوپەر ئەدمین، بەشی بەڕێوەبردنی کاڵاکانت بۆ دەکرێتەوە.</p>
            <form onSubmit={applyForStore} className="mt-5 space-y-3">
              <input required maxLength={120} value={business} onChange={(event) => setBusiness(event.target.value)} placeholder="ناوی دوکان" className="w-full rounded-xl border border-slate-200 p-3"/>
              <select value={applicationType} onChange={(event) => setApplicationType(event.target.value as Enums<"app_role">)} className="w-full rounded-xl border border-slate-200 p-3">
                {merchantTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
              </select>
              <input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="ناونیشانی دوکان" className="w-full rounded-xl border border-slate-200 p-3"/>
              <button disabled={saving || !business.trim()} className="rounded-xl bg-shakh-orange px-5 py-3 font-bold text-white disabled:opacity-50">{saving ? "تکایە چاوەڕێ بکە..." : "ناردنی داواکاری دوکان"}</button>
            </form>
          </section>
        )}

        {merchant?.approval_status === "pending" && <p className="mt-6 rounded-xl bg-amber-50 p-5 text-amber-800">داواکاری دوکانەکەت لە چاوەڕوانی پەسەندکردنی سوپەر ئەدمین دایە.</p>}
        {merchant?.approval_status === "rejected" && <p className="mt-6 rounded-xl bg-red-50 p-5 text-red-700">داواکاری دوکانەکەت ڕەتکرایەوە. بۆ زانیاری زیاتر پەیوەندی بە بەڕێوەبەرەوە بکە.</p>}

        {(isAdmin || merchant?.approval_status === "approved") && (
          <>
            <section id="store-overview" className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
              <article className="shakh-store-stat rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex items-center justify-between"><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-[#1769aa]"><Store size={19}/></span><span className="text-[10px] font-black text-slate-400">01</span></div>
                <p className="mt-3 text-xs font-bold text-slate-500">کۆی کاڵاکان</p><b className="mt-1 block text-2xl font-black text-[#0a2d50] tabular-nums">{products.length.toLocaleString("en-US")}</b>
                <span className="mt-1 block text-[10px] font-semibold text-slate-400">هەموو پۆستەکانی تۆمارکراو</span>
              </article>
              <article className="shakh-store-stat rounded-2xl border border-green-100 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex items-center justify-between"><span className="grid h-10 w-10 place-items-center rounded-xl bg-green-50 text-green-700"><Eye size={19}/></span><span className="text-[10px] font-black text-slate-400">02</span></div>
                <p className="mt-3 text-xs font-bold text-slate-500">کاڵای بەردەست</p><b className="mt-1 block text-2xl font-black text-green-700 tabular-nums">{availableCount.toLocaleString("en-US")}</b>
                <span className="mt-1 block text-[10px] font-semibold text-slate-400">بەردەست بۆ کڕیاران</span>
              </article>
              <article className="shakh-store-stat rounded-2xl border border-orange-100 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex items-center justify-between"><span className="grid h-10 w-10 place-items-center rounded-xl bg-orange-50 text-[#f47721]"><PackagePlus size={19}/></span><span className="text-[10px] font-black text-slate-400">03</span></div>
                <p className="mt-3 text-xs font-bold text-slate-500">کۆگای کەم</p><b className="mt-1 block text-2xl font-black text-[#f47721] tabular-nums">{lowStockCount.toLocaleString("en-US")}</b>
                <span className="mt-1 block text-[10px] font-semibold text-slate-400">٥ دانە یان کەمتر</span>
              </article>
              <article className="shakh-store-stat rounded-2xl border border-purple-100 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex items-center justify-between"><span className="grid h-10 w-10 place-items-center rounded-xl bg-purple-50 text-purple-700"><ClipboardList size={19}/></span><span className="text-[10px] font-black text-slate-400">04</span></div>
                <p className="mt-3 text-xs font-bold text-slate-500">{isAdmin ? "ڕاپۆرتی ئۆردەر" : "کۆی داواکارییەکان"}</p>{isAdmin ? <Link href="/dashboard/admin/orders" className="mt-2 inline-flex rounded-lg bg-purple-50 px-3 py-2 text-[10px] font-black text-purple-700">بینینی ئۆردەرەکان</Link> : <b className="mt-1 block text-2xl font-black text-purple-700 tabular-nums">{totalOrders.toLocaleString("en-US")}</b>}
                <span className="mt-1 block text-[10px] font-semibold text-slate-400">{isAdmin ? "ئۆردەرەکانی هەموو دوکانەکان" : "داواکارییەکانی دوکان"}</span>
              </article>
            </section>

            {isAdmin ? (
              <ShakhStoreLocationControl/>
            ) : merchant && merchant.approval_status === "approved" ? (
              <MerchantShopLocationControl merchantId={merchant.id} businessName={merchant.business_name}/>
            ) : null}

            {!isAdmin ? (
            <section className="mt-5 grid gap-4 xl:grid-cols-[1.15fr_.85fr]">
              <div className="shakh-store-panel min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3" dir="rtl">
                  <div><p className="text-[10px] font-black text-[#f47721]">چاودێریی فرۆشتن</p><h2 className="mt-1 text-lg font-black text-[#0a2d50]">داواکارییە تازەکان</h2><p className="mt-1 text-[11px] text-slate-500">نرخی کۆی داواکارییە تازەکان بە دینار</p></div>
                  <Link href="/dashboard/orders" className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-2 text-[11px] font-black text-[#1769aa] transition hover:bg-blue-100">بینینی هەموو <ChevronLeft size={14}/></Link>
                </div>
                {recentOrders.length > 0 ? (
                  <div className="mt-5">
                    <div className="flex h-36 items-end gap-2 border-b border-slate-100 px-1 sm:gap-4">
                      {recentOrders.slice().reverse().map((order) => {
                        const amount = Number(order.total_iqd || 0);
                        const height = Math.max(9, Math.round((amount / recentOrderMax) * 100));
                        return <div key={order.id} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-2">
                          <span className="text-[9px] font-bold text-slate-500">{amount.toLocaleString("en-US")}</span>
                          <div className="w-full max-w-[38px] rounded-t-xl bg-gradient-to-t from-[#1769aa] to-[#61b9e8] shadow-sm" style={{height: height + "%"}}/>
                          <span className="text-[8px] font-bold text-slate-400">{new Date(order.placed_at).toLocaleDateString("en-US",{month:"short",day:"numeric"})}</span>
                        </div>;
                      })}
                    </div>
                    <p className="mt-3 text-[10px] leading-5 text-slate-400" dir="rtl">ئەم گرافە لەسەر بنەمای کۆتا ٦ داواکارییەکەی دوکانەکەت پیشان دەدرێت.</p>
                  </div>
                ) : (
                  <div className="mt-5 grid min-h-[165px] place-items-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 text-center">
                    <div><TrendingUp size={27} className="mx-auto text-slate-300"/><p className="mt-2 text-sm font-bold text-slate-600">هێشتا داواکارییەک تۆمار نەکراوە</p><p className="mt-1 text-[11px] text-slate-400">کاتێک کڕیار داواکاری بکات، لێرە دەردەکەوێت.</p></div>
                  </div>
                )}
              </div>

              <div className="shakh-store-panel min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex items-start justify-between gap-3" dir="rtl">
                  <div><p className="text-[10px] font-black text-[#f47721]">پێداچوونەوە</p><h2 className="mt-1 text-lg font-black text-[#0a2d50]">دوایین داواکارییەکان</h2></div>
                  <span className="rounded-full bg-orange-50 px-3 py-1 text-[10px] font-black text-[#e96916]">{recentOrders.length} نوێترین</span>
                </div>
                {recentOrders.length > 0 ? (
                  <div className="mt-4 space-y-2">
                    {recentOrders.slice(0,5).map((order) => (
                      <div key={order.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5" dir="rtl">
                        <div className="min-w-0"><b className="block font-mono text-[10px] text-[#0a2d50]">#{order.id.slice(0,8).toUpperCase()}</b><span className="mt-1 block text-[10px] font-semibold text-slate-500">{new Date(order.placed_at).toLocaleDateString("en-US")}</span></div>
                        <div className="text-left"><b className="block text-xs font-black text-[#0a2d50]">{Number(order.total_iqd || 0).toLocaleString("en-US")} د.ع</b><span className="mt-1 inline-flex rounded-full bg-white px-2 py-1 text-[9px] font-bold text-slate-600">{dashboardOrderLabels[order.status] || order.status}</span></div>
                      </div>
                    ))}
                  </div>
                ) : <div className="mt-4 grid min-h-[165px] place-items-center rounded-xl bg-slate-50 text-center text-xs text-slate-400">هیچ داواکارییەکی تازە نییە</div>}
              </div>
            </section>
          ) : (
            <section className="shakh-store-panel mt-5 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3" dir="rtl">
                <div><p className="text-[10px] font-black text-[#f47721]">ڕاپۆرتی گشتی</p><h2 className="mt-1 text-lg font-black text-[#0a2d50]">داواکاری و داهاتی هەموو دوکانەکان</h2><p className="mt-1 text-xs leading-6 text-slate-500">ڕاپۆرتی گشتی، ئۆردەرەکان و کۆمسیۆنەکان لە پانێڵی سوپەر ئەدمین بەردەستن.</p></div>
                <Link href="/dashboard/admin/orders" className="inline-flex items-center gap-2 rounded-xl bg-[#1769aa] px-4 py-3 text-xs font-black text-white transition hover:bg-[#0b568f]"><ClipboardList size={15}/> چوون بۆ ئۆردەرەکان</Link>
              </div>
            </section>
          )}

            <section className="mt-5 grid gap-4 lg:grid-cols-[.9fr_1.1fr]">
              <div className="shakh-store-panel overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" dir="rtl">
                <div className="flex items-start justify-between gap-3">
                  <div><p className="text-[10px] font-black text-[#f47721]">گەیاندن و ناوچە</p><h2 className="mt-1 text-lg font-black text-[#0a2d50]">زۆنی گەیاندن</h2><p className="mt-1 text-[11px] leading-6 text-slate-500">{isAdmin ? "زۆنە گشتییەکان و سنووری خزمەتی گەیاندن بەڕێوەببە." : "شوێن و کرێی گەیاندنی دوکانەکەت لە بەشی تایبەت ڕێکبخە."}</p></div>
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-[#1769aa]"><MapPin size={20}/></span>
                </div>
                <div className="relative mt-4 h-36 overflow-hidden rounded-xl bg-[#edf5f3]">
                  <div className="absolute inset-0 opacity-70" style={{backgroundImage:"linear-gradient(rgba(23,105,170,.08) 1px, transparent 1px),linear-gradient(90deg,rgba(23,105,170,.08) 1px, transparent 1px)",backgroundSize:"22px 22px"}}/>
                  <svg viewBox="0 0 420 150" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
                    <path d="M-15 108 C65 80 84 30 156 43 S260 124 430 46" fill="none" stroke="#fff" strokeWidth="18" strokeLinecap="round"/>
                    <path d="M-15 108 C65 80 84 30 156 43 S260 124 430 46" fill="none" stroke="#c7d8e6" strokeWidth="2.5" strokeLinecap="round"/>
                    <path d="M92 -5 C107 45 201 50 214 155 M305 -10 C282 42 323 74 371 155" fill="none" stroke="#fff" strokeWidth="12" strokeLinecap="round"/>
                    <path d="M92 -5 C107 45 201 50 214 155 M305 -10 C282 42 323 74 371 155" fill="none" stroke="#c7d8e6" strokeWidth="2" strokeLinecap="round"/>
                    <path d="M52 118 C110 75 154 33 210 60 S305 119 356 38" fill="none" stroke="#f47721" strokeWidth="4" strokeDasharray="6 7" strokeLinecap="round"/>
                    <circle cx="52" cy="118" r="8" fill="#1769aa" stroke="#fff" strokeWidth="4"/>
                    <circle cx="356" cy="38" r="9" fill="#f47721" stroke="#fff" strokeWidth="4"/>
                  </svg>
                  <span className="absolute bottom-2 right-2 rounded-lg bg-white/90 px-2.5 py-1 text-[9px] font-black text-[#1769aa] shadow-sm">دوکان</span>
                  <span className="absolute left-2 top-2 rounded-lg bg-white/90 px-2.5 py-1 text-[9px] font-black text-[#f47721] shadow-sm">زۆنی گەیاندن</span>
                </div>
                <Link href={isAdmin ? "/dashboard/admin/zones" : "/dashboard/store/zones"} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#edf4fa] px-4 py-2.5 text-xs font-black text-[#1769aa] transition hover:bg-blue-100">بەڕێوەبردنی زۆنەکان <ChevronLeft size={15}/></Link>
                <p className="mt-2 text-[9px] text-slate-400">نەخشەکە پێشبینینی ڕووکارییە؛ بۆ گۆڕینی زۆنە ڕاستەقینەکان بچۆ بۆ بەشی زۆنەکان.</p>
              </div>
              <div className="shakh-store-panel rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" dir="rtl">
                <p className="text-[10px] font-black text-[#f47721]">دەستگەیشتنی خێرا</p>
                <h2 className="mt-1 text-lg font-black text-[#0a2d50]">بەشە گرنگەکان</h2>
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Link href="#product-form" className="flex flex-col items-start rounded-xl border border-orange-100 bg-orange-50 p-3 text-right transition hover:-translate-y-1 hover:bg-orange-100"><Store size={19} className="text-[#f47721]"/><b className="mt-3 text-xs font-black text-[#0a2d50]">زیادکردنی کاڵا</b><span className="mt-1 text-[9px] text-slate-500">پۆستی نوێ</span></Link>
                  <Link href="/dashboard/orders" className="flex flex-col items-start rounded-xl border border-blue-100 bg-blue-50 p-3 text-right transition hover:-translate-y-1 hover:bg-blue-100"><ClipboardList size={19} className="text-[#1769aa]"/><b className="mt-3 text-xs font-black text-[#0a2d50]">ئۆردەرەکان</b><span className="mt-1 text-[9px] text-slate-500">پێداچوونەوە</span></Link>
                  <Link href="/dashboard/wallet" className="flex flex-col items-start rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-right transition hover:-translate-y-1 hover:bg-emerald-100"><Wallet size={19} className="text-emerald-700"/><b className="mt-3 text-xs font-black text-[#0a2d50]">جزدان</b><span className="mt-1 text-[9px] text-slate-500">باڵانس و مامەڵە</span></Link>
                  <Link href="/dashboard/rewards" className="flex flex-col items-start rounded-xl border border-purple-100 bg-purple-50 p-3 text-right transition hover:-translate-y-1 hover:bg-purple-100"><Gift size={19} className="text-purple-700"/><b className="mt-3 text-xs font-black text-[#0a2d50]">شێر و خەڵات</b><span className="mt-1 text-[9px] text-slate-500">لینک و خەڵات</span></Link>
                </div>
              </div>
            </section>

<section id="product-form" className="mt-6 rounded-2xl bg-white p-6 shadow-soft">
              <div className="flex items-center gap-2">
                {editing ? <Pencil className="text-shakh-orange"/> : <PackagePlus className="text-shakh-orange"/>}
                <h2 className="text-xl font-black">{editing ? "دەستکاریکردنی کاڵا" : isAdmin ? "زیادکردن بۆ شاخ ستۆر" : "زیادکردنی کاڵای نوێ"}</h2>
              </div>
              <form onSubmit={saveProduct} className="mt-5 space-y-4">
                <label className="shakh-required-label block text-sm font-bold">ناوی کاڵا <span aria-hidden="true" className="text-red-600">*</span>
                  <input required maxLength={180} value={form.title} onChange={(event) => setForm((old) => ({ ...old, title: event.target.value }))} placeholder="بۆ نموونە: برنجی باسماتی، قۆزی، بسکویت..." className="mt-2 w-full rounded-xl border border-slate-200 p-3.5"/>
                </label>

                <section className="overflow-hidden rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50/90 to-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-black uppercase tracking-wide text-shakh-orange">هەنگاوی ١</p>
                      <h3 className="shakh-required-choice-label mt-1 text-base font-black">بەشی کاڵا هەڵبژێرە <span aria-hidden="true">*</span></h3>
                      <p className="mt-1 text-xs text-slate-500">بەشەکان بە شێوەی ئاسۆیی بخزێنە بۆ بینینی هەموویان.</p>
                    </div>
                    <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-500">{formCategories.length} بەش</span>
                  </div>

                  <div className="-mx-1 mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-3">
                    {formCategories.map((item) => {
                      const selected = form.categoryId === item.id;
                      const visual = categoryVisual(item.category_key);
                      const childCount = catalogSubcategories.filter((sub) => sub.category_id === item.id && sub.is_active).length;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setForm((old) => ({
                            ...old,
                            categoryId: item.id,
                            category: item.category_key,
                            subcategoryId: "",
                          }))}
                          className={`group flex min-w-[208px] max-w-[208px] snap-start flex-col overflow-hidden rounded-2xl border text-right transition sm:min-w-[224px] sm:max-w-[224px] ${selected ? "border-shakh-blue bg-blue-50 shadow-md ring-2 ring-blue-100" : "border-slate-200 bg-white hover:border-blue-300 hover:shadow-sm"}`}
                        >
                          <span className="relative block h-28 w-full overflow-hidden bg-slate-100 sm:h-32">
                            {visual.image ? (
                              <img src={visual.image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-300 group-hover:scale-105"/>
                            ) : (
                              <span className="grid h-full w-full place-items-center bg-gradient-to-br from-blue-50 to-orange-50 text-5xl">{visual.icon}</span>
                            )}
                            <span className="absolute right-2 top-2 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-black text-slate-700 shadow-sm">{childCount} ژێربەش</span>
                            {selected && <span className="absolute left-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-shakh-blue text-sm font-black text-white shadow">✓</span>}
                          </span>
                          <span className="block min-w-0 p-3">
                            <b className={`block truncate text-sm font-black ${selected ? "text-shakh-blue" : "text-slate-900"}`}>{item.name}</b>
                            <small className="mt-1 block min-h-8 text-[11px] leading-5 text-slate-500">{visual.hint}</small>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {form.categoryId && formSubcategories.length > 0 && (
                    <div className="border-t border-blue-100 pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-black text-shakh-orange">هەنگاوی ٢</p>
                          <h4 className="shakh-required-choice-label mt-1 text-sm font-black">ژێربەش هەڵبژێرە <span aria-hidden="true">*</span></h4>
                        </div>
                        <span className="text-xs font-bold text-slate-500">{formSubcategories.length} هەڵبژاردە</span>
                      </div>
                      <div className="-mx-1 mt-3 flex snap-x gap-2 overflow-x-auto px-1 pb-2">
                        {formSubcategories.map((item) => {
                          const selected = form.subcategoryId === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => setForm((old) => ({ ...old, subcategoryId: item.id }))}
                              className={`shrink-0 snap-start rounded-full border px-4 py-2.5 text-xs font-bold transition ${selected ? "border-shakh-orange bg-shakh-orange text-white shadow-sm" : "border-slate-200 bg-white text-slate-700 hover:border-orange-200 hover:bg-orange-50"}`}
                            >
                              {item.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {form.categoryId && formSubcategories.length === 0 && (
                    <p className="mt-3 border-t border-blue-100 pt-3 text-xs text-slate-500">ئەم بەشە ژێربەشی چالاکی نییە؛ دەتوانیت بە شێوەی ڕاستەوخۆ کاڵا پۆست بکەیت.</p>
                  )}
                </section>
                <label className="block text-sm font-bold">وردەکاری کاڵا
                  <textarea maxLength={1000} rows={3} value={form.description} onChange={(event) => setForm((old) => ({ ...old, description: event.target.value }))} placeholder="پێناسە و زانیاریی کاڵا..." className="mt-2 w-full rounded-xl border border-slate-200 p-3"/>
                </label>
                <div className={`grid gap-4 ${isAdmin ? "md:grid-cols-5" : "md:grid-cols-4"}`}>
                  {isAdmin && <label className="shakh-required-label block text-sm font-bold">نرخی کڕین (د.ع) <span aria-hidden="true" className="text-red-600">*</span>
                    <input required type="number" min="0" step="1" value={form.costPrice} onChange={(event) => setForm((old) => ({ ...old, costPrice: event.target.value }))} placeholder="نرخی کڕین" className="mt-2 w-full rounded-xl border border-slate-200 p-3"/>
                  </label>}
                  <label className="shakh-required-label block text-sm font-bold">نرخ بە دیناری عێراقی <span aria-hidden="true" className="text-red-600">*</span>
                    <input required type="number" min="1" step="1" value={form.price} onChange={(event) => setForm((old) => ({ ...old, price: event.target.value }))} placeholder="١٠٠٠" className="mt-2 w-full rounded-xl border border-slate-200 p-3"/>
                  </label>
                  <label className="block text-sm font-bold">یەکەی فرۆشتن
                    <select value={form.unit} onChange={(event) => setForm((old) => ({ ...old, unit: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 p-3">
                      {formUnits.map((unit) => <option key={unit.value} value={unit.value}>{unit.label}</option>)}
                    </select>
                    {form.unit === "kg" && <small className="mt-1 block text-xs font-medium leading-5 text-slate-500">لە بازاڕ و سەبەتەدا بڕی کاڵای کیلۆیی بە هەنگاوی نیو کیلۆ (٠.٥) زیاد و کەم دەکرێت؛ نرخ بۆ هەر کیلۆیەکە.</small>}
                  </label>
                  <label className="block text-sm font-black text-purple-800">خەڵاتی شێر بۆ هەر دانە (ئارەزوومەندانە)
                    <input type="number" min="0" step="1" value={form.referralCommission} onChange={(event) => setForm((old) => ({ ...old, referralCommission: event.target.value }))} placeholder="٠ = بێ خەڵات · نموونە: ٥٠٠ د.ع" className="mt-2 w-full rounded-xl border-2 border-purple-200 bg-purple-50 p-3 text-base font-black text-purple-900 focus:border-purple-500 focus:outline-none"/>
                    <small className="mt-2 block text-xs font-medium leading-6 text-slate-500">٠ دابنێ ئەگەر ناتەوێت ئەم کاڵایە خەڵاتی شێری هەبێت. تەنها کاتێک بڕێکی زیاتر لە سفر دابنێیت، ئەم کاڵایە لە پرۆگرامی شێر و خەڵاتدا دەردەکەوێت؛ خەڵاتەکە دوای گەیاندنی داواکاری زیاد دەکرێت.</small>
                  </label>
                  <label className="block text-sm font-bold">بڕی کۆگای هەموو ڕەنگەکان (بەتاڵ = بێ سنوور)
                    <input type="number" min="0" step="0.001" value={form.stock} onChange={(event) => setForm((old) => ({ ...old, stock: event.target.value }))} placeholder="بۆ نموونە: ٢٥" className="mt-2 w-full rounded-xl border border-slate-200 p-3"/>
                    {variantDrafts.length > 0 && <small className="mt-1 block text-xs font-medium text-slate-500">کۆگا بۆ هەموو ڕەنگەکان یەکە؛ سیستەم بڕی فرۆشراو لە کۆگای هاوبەشی کاڵاکە کەم دەکاتەوە.</small>}
                  </label>
                </div>
                {loadingVariants && <p className="rounded-xl bg-blue-50 p-3 text-xs font-bold text-blue-800">بارکردنی جۆرەکانی ئەم کاڵایە...</p>}
                <section className="rounded-2xl border border-blue-100 bg-blue-50/50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-black text-slate-900">ڕەنگە جیاوازەکانی کاڵا</h3>
                      <p className="mt-1 text-xs leading-6 text-slate-600">هەر ڕەنگێک تەنها ناو، وێنە، نرخی کڕین و نرخی فرۆشتنی تایبەتی خۆی هەیە؛ قەبارە و ناوەڕۆک و یەکەکەی هەموویان هاوبەشە.</p>
                    </div>
                    <button type="button" onClick={() => setVariantDrafts((current) => [...current, { variant_label: "", price: form.price, costPrice: "", image_path: null, image_file: null, image_preview: null }])} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-shakh-blue px-4 text-sm font-bold text-white">
                      <Plus size={16}/> زیادکردنی جۆر
                    </button>
                  </div>
                  {variantDrafts.length > 0 && <div className="mt-4 space-y-3">
                    {variantDrafts.map((variant, index) => (
                      <div key={variant.id || index} className="rounded-xl border border-slate-200 bg-white p-3">
                        <div className="flex items-center justify-between gap-2">
                          <b className="text-sm">جۆری ژمارە {index + 1}</b>
                          <button type="button" onClick={() => setVariantDrafts((current) => current.filter((_, rowIndex) => rowIndex !== index))} className="rounded-lg border border-red-100 p-2 text-red-600" aria-label="سڕینەوەی جۆر"><Trash2 size={15}/></button>
                        </div>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <div className="sm:col-span-2 rounded-xl border border-dashed border-blue-200 bg-blue-50/60 p-3">
                            <div className="flex items-center gap-3">
                              {variant.image_preview ? <img src={variant.image_preview} alt={`وێنەی جۆری ${index + 1}`} className="h-20 w-20 rounded-lg border bg-white object-contain p-1"/> : <div className="grid h-20 w-20 shrink-0 place-items-center rounded-lg border bg-white text-slate-300"><ImagePlus size={26}/></div>}
                              <div className="min-w-0 flex-1">
                                <label className={`block text-xs font-black ${!variant.id && !variant.image_path && !variant.image_file ? "shakh-required-label" : ""}`}>وێنەی ئەم ڕەنگە {!variant.id && !variant.image_path && !variant.image_file && <span aria-hidden="true" className="text-red-600">*</span>}
                                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setVariantImage(index, event.target.files?.[0] || null)} className="mt-2 block w-full text-xs font-medium"/>
                                </label>
                                <p className="mt-1 text-[11px] text-slate-500">وێنەی ئەم ڕەنگە؛ JPG / PNG / WebP تا ١٠MB</p>
                                {variant.image_file && <p className="mt-1 truncate text-[11px] font-bold text-green-700">{variant.image_file.name}</p>}
                                {variant.image_path && !variant.image_file && <p className="mt-1 text-[11px] text-green-700">وێنەی پاشەکەوتکراو</p>}
                              </div>
                              {(variant.image_path || variant.image_file) && <button type="button" onClick={() => setVariantDrafts((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, image_path: null, image_file: null, image_preview: null } : row))} className="rounded-lg border border-red-200 p-2 text-red-600" aria-label="لابردنی وێنەی جۆر"><X size={16}/></button>}
                            </div>
                          </div>
                          <label className="shakh-required-label text-xs font-bold">ناوی ڕەنگ / جۆر (پێویستە) <span aria-hidden="true" className="text-red-600">*</span>
                            <input required maxLength={160} value={variant.variant_label} onChange={(event) => setVariantDrafts((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, variant_label: event.target.value } : row))} placeholder="نموونە: ڕەش، سپی، سوور" className="mt-1 w-full rounded-lg border p-2.5 text-sm"/>
                          </label>
                          {isAdmin && <label className="shakh-required-label text-xs font-bold">نرخی کڕین (د.ع) <span aria-hidden="true" className="text-red-600">*</span>
                            <input required type="number" min="0" step="1" value={variant.costPrice} onChange={(event) => setVariantDrafts((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, costPrice: event.target.value } : row))} className="mt-1 w-full rounded-lg border p-2.5 text-sm"/>
                          </label>}
                          <label className="shakh-required-label text-xs font-bold">نرخی فرۆشتن (د.ع) <span aria-hidden="true" className="text-red-600">*</span>
                            <input required type="number" min="1" step="1" value={variant.price} onChange={(event) => setVariantDrafts((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, price: event.target.value } : row))} className="mt-1 w-full rounded-lg border p-2.5 text-sm"/>
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>}
                </section>
                <div className="block text-sm font-bold">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2"><ImagePlus size={18}/> وێنەی کاڵا</span>
                    <span className="text-xs font-medium text-slate-500">JPG، PNG یان WebP · تا ١٠MB</span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <label className="group relative flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-shakh-blue/30 bg-blue-50 px-3 py-4 text-center transition hover:border-shakh-blue hover:bg-blue-100 focus-within:ring-2 focus-within:ring-shakh-blue">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(event) => setImage(event.target.files?.[0] || null)}
                        className="sr-only"
                        aria-label="هەڵبژاردنی وێنە لە گەلەری یان فایلەکان"
                      />
                      <span className="grid h-11 w-11 place-items-center rounded-full bg-white text-shakh-blue shadow-sm transition group-hover:scale-105">
                        <ImagePlus size={23} strokeWidth={2.2}/>
                      </span>
                      <span className="text-sm font-black text-shakh-blue">هەڵبژاردنی وێنە</span>
                      <span className="text-[11px] font-medium text-slate-500">گەلەری مۆبایل / فایلەکان</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => { setCameraError(""); setCameraReady(false); setCameraOpen(true); }}
                      className="group relative flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-shakh-orange/40 bg-orange-50 px-3 py-4 text-center transition hover:border-shakh-orange hover:bg-orange-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-shakh-orange"
                      aria-label="کردنەوەی کامێرای پشتەوە بۆ وێنگرتنی کاڵا"
                    >
                      <span className="grid h-11 w-11 place-items-center rounded-full bg-white text-shakh-orange shadow-sm transition group-hover:scale-105">
                        <Camera size={23} strokeWidth={2.2}/>
                      </span>
                      <span className="text-sm font-black text-shakh-orange">وێنگرتن بە کامێرا</span>
                      <span className="text-[11px] font-medium text-slate-500">گرتنی وێنەی نوێ بە کامێرای پشتەوە</span>
                    </button>
                  </div>
                  {image && <p className="mt-3 flex items-center gap-2 rounded-xl bg-green-50 px-3 py-2 text-xs font-bold text-green-800"><ImagePlus size={15}/> وێنە هەڵبژێردرا: <span className="min-w-0 truncate" dir="auto">{image.name}</span></p>}
                  {editing?.image_path && !image && <small className="mt-2 block text-xs font-medium text-slate-500">وێنەی ئێستا دەمێنێتەوە؛ بۆ گۆڕینی، یەکێک لە دوو هەڵبژاردەکە بەکاربهێنە.</small>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button disabled={saving || loadingVariants || !form.title.trim() || !form.price || !form.categoryId || (formSubcategories.length > 0 && !form.subcategoryId) || (!isAdmin && walletBalance <= 0)} className="inline-flex items-center gap-2 rounded-xl bg-shakh-orange px-5 py-3 font-bold text-white disabled:opacity-50">
                    <Save size={17}/>{saving ? "پاشەکەوت دەکرێت..." : editing ? "پاشەکەوتکردنی گۆڕانکاری" : "زیادکردنی کاڵا"}
                  </button>
                  {editing && <button type="button" onClick={resetProductForm} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-5 py-3 font-bold text-slate-700"><X size={17}/> هەڵوەشاندنەوە</button>}
                </div>
              </form>
            </section>

            <section id="products" className="shakh-store-products mt-8">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div><h2 className="text-xl font-black">کاڵاکان ({products.length})</h2><p className="mt-1 text-sm text-slate-500">نرخ و کۆگا و بەردەستبوون لێرە بەڕێوەببە.</p></div>
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="گەڕان بە ناوی کاڵا..." className="w-full max-w-xs rounded-xl border border-slate-200 bg-white p-3"/>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {([{value:"all",label:"هەموو"},{value:"available",label:"بەردەست"},{value:"unavailable",label:"ناچالاک / تەواوبوو"}] as const).map((filter) => (
                  <button key={filter.value} onClick={() => setAvailabilityFilter(filter.value)} className={`rounded-full px-4 py-2 text-sm font-bold ${availabilityFilter === filter.value ? "bg-shakh-blue text-white" : "bg-white text-slate-600"}`}>{filter.label}</button>
                ))}
              </div>

              {loading ? <p className="mt-5 text-slate-500">بارکردن...</p> : filteredProducts.length === 0 ? (
                <div className="mt-5 rounded-2xl bg-white p-8 text-center text-slate-500">{products.length === 0 ? "هێشتا هیچ کاڵایەک زیاد نەکراوە." : "هیچ کاڵایەک لەگەڵ ئەم گەڕانەدا نەدۆزرایەوە."}</div>
              ) : (
                <div className="shakh-store-manage-product-grid mt-5" dir="rtl" aria-label="پۆست و بەرهەمەکان">
                  {filteredProducts.map((product) => {
                    const publicImage = product.image_path
                      ? createClient().storage.from("product-images").getPublicUrl(product.image_path).data.publicUrl
                      : null;
                    const outOfStock = product.stock_quantity === 0;
                     const lowestVariantPrice = product.variants.length > 0
                       ? Math.min(...product.variants.map((variant) => variant.price_iqd))
                       : product.price_iqd;
                    return (
                      <article key={product.id} className="shakh-store-manage-product-card">
                        <div className="shakh-store-manage-product-main">
                          <div className="shakh-store-manage-product-image">
                            {publicImage ? <img src={publicImage} alt={product.title} loading="lazy"/> : <span><Store size={34}/></span>}
                            <div className="shakh-store-manage-product-toolbar" dir="ltr">
                              <Link href={`/shop?product=${encodeURIComponent(product.id)}`} className="shakh-store-manage-toolbar-control is-preview" aria-label={`پیشاندانی ${product.title} لە بازاڕ`} title="بینینی پۆست لە بازاڕ">
                                <ShoppingCart size={17}/>
                              </Link>
                              <button type="button" onClick={() => void shareProductLink(product)} disabled={product.approval_status !== "approved" || !product.is_available || outOfStock} className="shakh-store-manage-toolbar-control" aria-label={`شێرکردنی ${product.title}; ژمارە: ${Number(shareCounts[product.id] || 0)}`} title="پیشاندانی ئەپەکانی شێرکردن">
                                <Share2 size={15}/><span>{Number(shareCounts[product.id] || 0).toLocaleString("en-US")}</span>
                              </button>
                              <button type="button" onClick={() => void copyProductPostLink(product)} disabled={product.approval_status !== "approved" || !product.is_available || outOfStock} className="shakh-store-manage-toolbar-control" aria-label={`کۆپی کردنی لینکی ${product.title}`} title="کۆپی کردنی لینکی ئەم پۆستە">
                                <Copy size={15}/>
                              </button>
                              {isAdmin && product.approval_status === "approved" && product.is_available && !outOfStock && <Link href={`/dashboard/admin/tiktok?product=${encodeURIComponent(product.id)}`} className="shakh-store-manage-toolbar-control" aria-label={`ئامادەکردنی پۆستی ${product.title} بۆ TikTok`} title="بڵاوکردنەوەی پۆستی تەواو لە TikTok">
                                <Video size={15}/>
                              </Link>}
                              <span className="shakh-store-manage-toolbar-control is-views" aria-label={`${Number(product.views_count || 0).toLocaleString("en-US")} بینین`}>
                                <Eye size={15}/><span>{Number(product.views_count || 0).toLocaleString("en-US")}</span>
                              </span>
                            </div>
                            <span className="shakh-store-manage-product-source">{product.is_shakh_store ? "SHAKH STORE" : "دوکانی شاخ"}</span>
                          </div>
                          <div className="shakh-store-manage-product-copy">
                            <div className="shakh-store-manage-product-heading">
                              <h3 title={product.title}>{product.title}</h3>
                              <span className={`shakh-store-product-status ${product.approval_status === "pending" ? "is-pending" : product.approval_status === "rejected" ? "is-rejected" : product.is_available && !outOfStock ? "is-available" : "is-disabled"}`}>{product.approval_status === "pending" ? "چاوەڕوانی پەسەندکردن" : product.approval_status === "rejected" ? "ڕەفزکراو" : outOfStock ? "کۆگا تەواو بووە" : product.is_available ? "بەردەست" : "ناچالاک"}</span>
                            </div>
                            <div className="shakh-store-manage-product-price">{product.variants.length > 0 ? "لە " : ""}{formatIQD(lowestVariantPrice)} <small>/ {units.find((unit) => unit.value === product.unit)?.label || product.unit}</small></div>
                            <div className="shakh-store-manage-product-stock">کۆگا: <b>{product.stock_quantity === null ? "بێ سنوور" : product.stock_quantity.toLocaleString("en-US") + " " + (units.find((unit) => unit.value === product.unit)?.label || product.unit)}</b></div>
                            {isAdmin && !product.is_shakh_store && <p className="shakh-store-manage-product-owner">خاوەنی پۆست: {merchantNames[product.merchant_id || ""] || "دوکانداری نەناسراو"}</p>}
                          </div>
                        </div>
                        <div className="shakh-store-manage-product-details">
                          {isAdmin && <p>{product.variants.length > 0
                            ? `${product.variants.length} ڕەنگی جیاواز · تێچوو و قازانج بەپێی نرخی کڕینی هەر ڕەنگ تۆمار دەکرێت`
                            : `نرخی کڕین: ${product.cost_price_iqd === null ? "تۆمار نەکراوە" : formatIQD(product.cost_price_iqd)} · قازانجی هەر دانە: ${product.cost_price_iqd === null ? "—" : formatIQD(product.price_iqd - product.cost_price_iqd)}`}</p>}
                          {product.referral_commission_iqd > 0
                            ? <p className="is-reward">خەڵاتی شێر بۆ هەر دانە: <b>{formatIQD(product.referral_commission_iqd)}</b></p>
                            : <p className="is-muted">ئەم کاڵایە بە شێوەی ئاسایی دەفرۆشرێت؛ شێر و خەڵاتی نییە.</p>}
                          {product.description && <p className="shakh-store-manage-product-description">{product.description}</p>}
                          {product.rejection_reason && <p className="is-rejected">هۆکاری ڕەفز: {product.rejection_reason}</p>}
                        </div>
                        <div className="shakh-store-manage-product-actions">
                          {(!isAdmin || product.is_shakh_store) && product.referral_commission_iqd > 0 && product.approval_status === "approved" && product.is_available && !outOfStock && (
                            <button disabled={saving} onClick={() => void shareProductReward(product)} className="is-reward"><Gift size={15}/> شێر و خەڵات</button>
                          )}
                          {(!isAdmin || product.is_shakh_store) && <>
                            <button disabled={saving} onClick={() => startEditing(product)} className="is-edit"><Pencil size={15}/> دەستکاری</button>
                            <button disabled={saving || (!product.is_available && product.stock_quantity === 0)} onClick={() => void toggleAvailability(product)} title={!product.is_available && product.stock_quantity === 0 ? "سەرەتا کۆگا زیاد بکە" : undefined} className="is-toggle">{product.is_available ? <EyeOff size={15}/> : <Eye size={15}/>} {product.is_available ? "ناچالاککردن" : product.stock_quantity === 0 ? "کۆگا تەواوە" : "چالاککردن"}</button>
                          </>}
                          <button disabled={saving} onClick={() => void removeProduct(product)} className="is-delete"><Trash2 size={15}/> سڕینەوە</button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}

        {role && !isAdmin && !merchant && role !== "customer" && (
          <section className="mt-6 rounded-2xl bg-white p-6 text-slate-600 shadow-soft">
            ئەم هەژمارە بەشی دوکان نییە. تەنها دوکانداری پەسەندکراو یان سوپەر ئەدمین دەتوانێت کاڵا بەڕێوەببات.
          </section>
        )}
        </div>
      </div>

      {cameraOpen && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-950/90 p-3 sm:p-6">
          <section role="dialog" aria-modal="true" aria-labelledby="shakh-camera-title" className="w-full max-w-xl overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-4">
              <div>
                <h2 id="shakh-camera-title" className="font-black text-slate-900">وێنگرتنی کاڵا</h2>
                <p className="mt-1 text-xs text-slate-500">کامێرای پشتەوەی مۆبایل بەکاربهێنە بۆ وێنەی ڕوون</p>
              </div>
              <button
                type="button"
                onClick={() => { setCameraReady(false); setCameraOpen(false); setCameraError(""); }}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-700"
                aria-label="داخستنی کامێرا"
              >
                <X size={20}/>
              </button>
            </div>

            <div className="relative grid min-h-[260px] place-items-center bg-black">
              <video
                ref={cameraVideoRef}
                autoPlay
                playsInline
                muted
                aria-label="پێشبینینی کامێرا"
                className="max-h-[65vh] w-full bg-black object-contain"
              />
              {!cameraReady && !cameraError && (
                <div className="absolute inset-0 grid place-items-center bg-black/75 px-6 text-center text-sm font-bold text-white">
                  <div>
                    <Camera className="mx-auto mb-3" size={34}/>
                    کامێرا دەکرێتەوە؛ مۆڵەت بدە و چاوەڕێ بکە...
                  </div>
                </div>
              )}
              {cameraError && (
                <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-slate-950/90 px-6 text-center">
                  <Camera className="text-orange-400" size={38}/>
                  <p className="text-sm font-bold leading-7 text-white">{cameraError}</p>
                  <p className="text-xs leading-6 text-slate-300">دڵنیابە لەوەی سایت بە HTTPS کراوەتەوە و مۆڵەتی کامێرا بۆ وێبگەڕ چالاکە.</p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 p-4">
              <button
                type="button"
                onClick={() => { setCameraReady(false); setCameraOpen(false); setCameraError(""); }}
                className="min-h-12 rounded-xl border border-slate-200 px-4 font-bold text-slate-700"
              >
                داخستن
              </button>
              <button
                type="button"
                disabled={!cameraReady}
                onClick={() => void captureProductPhoto()}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-shakh-orange px-4 font-black text-white shadow-md shadow-orange-200/60 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Camera size={19}/>
                وێنە بگرە
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
