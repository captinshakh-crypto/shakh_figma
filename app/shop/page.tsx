"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ShoppingCart, ShoppingBasket, Store, Search, Package, SlidersHorizontal, Share2, Eye, MapPin, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import ShakhBrand from "@/components/shakh-brand";
import { Headset } from "lucide-react";

type ProductVariant = {
  id: string;
  product_id: string;
  variant_label: string;
  image_path: string | null;
  price_iqd: number;
  stock_quantity: number | null;
};
type ProductCategory = { id: string; store_type: string; category_key: string; name: string; is_active: boolean };
type ProductSubcategory = { id: string; category_id: string; subcategory_key: string; name: string; is_active: boolean };
type Product = {
  id: string;
  title: string;
  description: string | null;
  price_iqd: number;
  category_key: string;
  category_id: string | null;
  subcategory_id: string | null;
  merchant_id: string | null;
  is_shakh_store: boolean;
  image_path: string | null;
  referral_commission_iqd: number;
  stock_quantity: number | null;
  unit: string;
  views_count: number;
  variants: ProductVariant[];
  variants_loaded: boolean;
};

type Merchant = { id: string; business_name: string; merchant_type: string; address: string | null };
type CartItem = {
  product_id: string;
  variant_id?: string;
  variant_label?: string;
  variant_image_path?: string | null;
  title: string;
  price_iqd: number;
  merchant_id: string | null;
  quantity: number;
  unit?: string;
  stock_quantity?: number | null;
  shared_stock_quantity?: number | null;
  referral_campaign_id?: string | null;
};

const storeTypes = [
  { value: "all", label: "هەموو دوکانەکان" },
  { value: "supermarket", label: "سوپەرمارکێت" },
  { value: "restaurant", label: "چێشتخانە" },
  { value: "butcher_poultry", label: "گۆشت و سپیاتی" },
  { value: "grocery", label: "بەقالی" },
  { value: "shakh_store", label: "شاخ ستۆر" },
];

const typeLabels: Record<string, string> = Object.fromEntries(storeTypes.map((item) => [item.value, item.label]));
const unitLabels: Record<string, string> = { piece: "دانە", kg: "کیلۆگرام", g: "گرام", liter: "لیتر", pack: "پاکەت", box: "کارتۆن", portion: "پرس", plate: "قاپ", cup: "پەرداخ", bottle: "بوتڵ", bunch: "دەستە" };
const categoryLabels: Record<string, string> = {
  restaurant: "چێشتخانە", grocery: "بەقالی", butcher_poultry: "گۆشت و سپیاتی", supermarket: "سوپەرمارکێت",
  groceries: "خۆراک و پێداویستی ماڵ", dairy: "شیرەمەنی", beverages: "خواردنەوە", cleaning: "پاککەرەوە",
  personal_care: "چاودێری کەسی", frozen: "بەرهەمی ساردکراو", meals: "خواردنی سەرەکی", breakfast: "نانی بەیانی",
  sides: "پاڵاوتە و لاوەکی", drinks: "خواردنەوە", desserts: "شیرینی", beef: "گۆشتی مانگا",
  lamb: "گۆشتی مەڕ", chicken: "گۆشتی مریشک", poultry: "باڵندە", spices: "سپیاتی و بەهارات",
  staples: "پێداویستی بنەڕەتی", snacks: "خواردنی سووک", household: "پێداویستی ماڵ", tomatoes: "تەماتە", cucumbers: "خیار", vegetables: "سەوزەوات", fruits: "میوە", leafy_greens: "سەوزەی گەڵادار", herbs: "سەوزە و گیا بەهاراتییەکان",
  general: "گشتی", electronics: "ئەلیکترۆنیات", accessories: "ئاکسسوارات", other: "هی تر",
};

export default function ShopPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [catalogCategories, setCatalogCategories] = useState<ProductCategory[]>([]);
  const [catalogSubcategories, setCatalogSubcategories] = useState<ProductSubcategory[]>([]);
  const [variantProduct, setVariantProduct] = useState<Product | null>(null);
  const [imagePreviewProduct, setImagePreviewProduct] = useState<Product | null>(null);
  const [selectedVariantQuantities, setSelectedVariantQuantities] = useState<Record<string, number>>({});
  const [variantCartQuantities, setVariantCartQuantities] = useState<Record<string, number>>({});
  const [variantCartProductQuantity, setVariantCartProductQuantity] = useState(0);
  const [cartCount, setCartCount] = useState(0);
  const [search, setSearch] = useState("");
  const [searchInitialized, setSearchInitialized] = useState(false);
  const [storeType, setStoreType] = useState("all");
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const [category, setCategory] = useState("all");
  const [subcategory, setSubcategory] = useState("all");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingVariantProductId, setLoadingVariantProductId] = useState<string | null>(null);
  const [referralCampaignId, setReferralCampaignId] = useState("");
  const [sharedProductId, setSharedProductId] = useState("");
  const [expandedProductIds, setExpandedProductIds] = useState<string[]>([]);

  useEffect(() => {
    const supabase = createClient();
    let active = true;
    let refreshing = false;
    let refreshAgain = false;
    let refreshTimer: number | null = null;

    const urlParams = new URLSearchParams(window.location.search);
    const urlReferral = urlParams.get("ref");
    setSelectedStoreId(urlParams.get("store") || "");
    setSharedProductId(urlParams.get("product") || "");
    const savedReferral = urlReferral || localStorage.getItem("shakh-referral-campaign") || "";
    if (urlReferral) localStorage.setItem("shakh-referral-campaign", urlReferral);
    setReferralCampaignId(savedReferral);

    const scheduleCatalogRefresh = () => {
      if (refreshTimer !== null) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        refreshTimer = null;
        void refreshCatalog();
      }, 180);
    };

    const refreshCatalog = async () => {
      if (refreshing) {
        refreshAgain = true;
        return;
      }
      refreshing = true;
      try {
        const productResult = await supabase.from("products")
          .select("id,title,description,price_iqd,category_key,category_id,subcategory_id,merchant_id,is_shakh_store,image_path,referral_commission_iqd,stock_quantity,unit,views_count")
          .eq("is_available", true)
          .eq("approval_status", "approved")
          .order("created_at", { ascending: false })
          .range(0, 999);

        if (!active) return;
        if (productResult.error) {
          setMessage("نەتوانرا پۆستە بەردەستەکانی بازاڕ باربکرێن. تکایە دووبارە هەوڵ بدە.");
          setLoading(false);
          return;
        }

        const productRows = (productResult.data || []) as Omit<Product, "variants" | "variants_loaded">[];
        setProducts((current) => {
          const previousById = new Map(current.map((product) => [product.id, product]));
          return productRows.map((product) => {
            const previous = previousById.get(product.id);
            return {
              ...product,
              variants: previous?.variants || [],
              variants_loaded: previous?.variants_loaded || false,
            };
          });
        });
        setLoading(false);

        const [merchantResult, categoryResult, subcategoryResult] = await Promise.all([
          supabase.from("merchant_profiles")
            .select("id,business_name,merchant_type,address").eq("approval_status", "approved"),
          supabase.from("product_categories")
            .select("id,store_type,category_key,name,is_active").eq("is_active", true).order("sort_order").order("name"),
          supabase.from("product_subcategories")
            .select("id,category_id,subcategory_key,name,is_active").eq("is_active", true).order("sort_order").order("name"),
        ]);
        if (!active) return;

        if (!merchantResult.error) setMerchants(merchantResult.data || []);
        if (!categoryResult.error) setCatalogCategories((categoryResult.data || []) as ProductCategory[]);
        if (!subcategoryResult.error) setCatalogSubcategories((subcategoryResult.data || []) as ProductSubcategory[]);

        if (merchantResult.error || categoryResult.error || subcategoryResult.error) {
          setMessage("کاڵاکان پیشان دراون؛ بەڵام هەندێک زانیاریی کاتەگۆری یان دوکان بارنەکرا.");
        } else {
          setMessage((current) => current.includes("نەتوانرا پۆست") ? current : "");
        }
      } catch {
        if (active) {
          setMessage("پۆستەکان پیشان دراون، بەڵام نوێکردنەوەی وردەکارییەکان سەرکەوتوو نەبوو.");
          setLoading(false);
        }
      } finally {
        refreshing = false;
        if (active && refreshAgain) {
          refreshAgain = false;
          scheduleCatalogRefresh();
        }
      }
    };

    void refreshCatalog();

    try {
      const cart = JSON.parse(localStorage.getItem("shakh-cart") || "[]") as CartItem[];
      setCartCount(cart.reduce((total, item) => total + item.quantity, 0));
    } catch { setCartCount(0); }

    const channel = supabase.channel("shakh-shop-catalog-visibility")
      .on("postgres_changes", { event: "*", schema: "public", table: "products" }, scheduleCatalogRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "product_variants" }, scheduleCatalogRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "product_categories" }, scheduleCatalogRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "product_subcategories" }, scheduleCatalogRefresh)
      .subscribe();

    const refreshOnPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) scheduleCatalogRefresh();
    };
    window.addEventListener("pageshow", refreshOnPageShow);

    return () => {
      active = false;
      if (refreshTimer !== null) window.clearTimeout(refreshTimer);
      window.removeEventListener("pageshow", refreshOnPageShow);
      void supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    setSearch(new URLSearchParams(window.location.search).get("q") || "");
    setSearchInitialized(true);
  }, []);

  useEffect(() => {
    if (!searchInitialized) return;
    const url = new URL(window.location.href);
    if (search.trim()) url.searchParams.set("q", search.trim());
    else url.searchParams.delete("q");
    window.history.replaceState({}, "", url.pathname + url.search + url.hash);
  }, [search, searchInitialized]);

  const merchantMap = useMemo(
    () => Object.fromEntries(merchants.map((merchant) => [merchant.id, merchant])) as Record<string, Merchant>,
    [merchants]
  );

  const typeForProduct = (product: Product) =>
    product.is_shakh_store ? "shakh_store" : merchantMap[product.merchant_id || ""]?.merchant_type || "all";

  const categories = useMemo(
    () => catalogCategories.filter((item) => storeType === "all" || item.store_type === storeType),
    [catalogCategories, storeType]
  );
  const subcategories = useMemo(
    () => category === "all" ? [] : catalogSubcategories.filter((item) => item.category_id === category && item.is_active),
    [catalogSubcategories, category]
  );

  const selectedMerchant = selectedStoreId && selectedStoreId !== "shakh_store"
    ? merchants.find((merchant) => merchant.id === selectedStoreId) || null
    : null;
  const selectedStoreName = selectedStoreId === "shakh_store"
    ? "شاخ ستۆر"
    : selectedMerchant?.business_name || "دوکان";
  const selectedStoreAddress = selectedMerchant?.address?.trim() || "";

  const filtered = useMemo(() => products.filter((product) => {
    const merchant = product.merchant_id ? merchantMap[product.merchant_id] : null;
    const storeName = product.is_shakh_store ? "SHAKH Store شاخ ستۆر" : merchant?.business_name || "";
    const matchesSearch = (product.title + " " + (product.description || "") + " " + storeName + " " + (merchant?.address || ""))
      .toLowerCase().includes(search.toLowerCase());
    const matchesType = storeType === "all" || typeForProduct(product) === storeType;
    const matchesCategory = category === "all" || product.category_id === category;
    const matchesSubcategory = subcategory === "all" || product.subcategory_id === subcategory;
    const matchesSharedProduct = !sharedProductId || product.id === sharedProductId;
    const matchesStore = !selectedStoreId || (
      selectedStoreId === "shakh_store"
        ? product.is_shakh_store
        : !product.is_shakh_store && product.merchant_id === selectedStoreId
    );
    return matchesSearch && matchesType && matchesCategory && matchesSubcategory && matchesSharedProduct && matchesStore;
  }), [products, merchants, search, storeType, category, subcategory, sharedProductId, selectedStoreId]);

  function registerProductView(productId: string) {
    const viewClient = createClient();
    void viewClient.rpc("increment_product_views", {
      p_product_ids: [productId],
    }).then(({ data, error }) => {
      if (error || !data) return;
      const viewedProduct = data.find((item) => item.product_id === productId);
      const nextCount = Number(viewedProduct?.views_count);
      if (!Number.isFinite(nextCount)) return;

      setProducts((current) => current.map((product) =>
        product.id === productId ? { ...product, views_count: nextCount } : product
      ));
      setImagePreviewProduct((current) =>
        current?.id === productId ? { ...current, views_count: nextCount } : current
      );
    });
  }


  function readCartItems(): CartItem[] {
    try {
      const saved = JSON.parse(localStorage.getItem("shakh-cart") || "[]") as CartItem[];
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }

  function addToCart(product: Product, quantity = 1, variant?: ProductVariant) {
    const sharedStock = variant ? product.stock_quantity : null;
    const availableStock = product.stock_quantity ?? variant?.stock_quantity ?? null;
    if (availableStock === 0 || (availableStock !== null && quantity > availableStock)) {
      setMessage("ئەو بڕەی هەڵبژێردراو لە کۆگادا بەردەست نییە.");
      return;
    }
    try {
      const cart = readCartItems();
      const activeReferral = referralCampaignId || cart.find((item) => item.referral_campaign_id)?.referral_campaign_id || null;
      const otherReferral = cart.find((item) => item.referral_campaign_id && item.referral_campaign_id !== activeReferral);
      if (otherReferral) { setMessage("سەبەتەکەت بە لینکی شێر و خەڵاتێکی ترە؛ تکایە یەک لینک بەکاربهێنە."); return; }

      const sameProductItems = cart.filter((item) => item.product_id === product.id);
      const existing = sameProductItems.find((item) => (item.variant_id || "") === (variant?.id || ""));
      const totalProductQuantity = sameProductItems.reduce((total, item) => total + item.quantity, 0);
      if (sharedStock !== null && sharedStock !== undefined && totalProductQuantity + quantity > sharedStock) {
        setMessage("کۆگای هاوبەشی ئەم کاڵایە بەشی ئەو بڕە نییە؛ هەموو جۆرەکان لە یەک کۆگادا هەژمار دەکرێن.");
        return;
      }
      if ((sharedStock === null || sharedStock === undefined) && availableStock !== null && (existing?.quantity || 0) + quantity > availableStock) {
        setMessage("کۆگای ئەم جۆرە بەشی ئەو بڕە نییە.");
        return;
      }

      if (existing) {
        existing.quantity += quantity;
        existing.stock_quantity = availableStock;
        existing.shared_stock_quantity = sharedStock;
        if (activeReferral) existing.referral_campaign_id = activeReferral;
      } else {
        cart.push({
          product_id: product.id,
          ...(variant ? {
            variant_id: variant.id,
            variant_label: variant.variant_label,
            variant_image_path: variant.image_path,
          } : {}),
          title: product.title,
          price_iqd: variant?.price_iqd ?? product.price_iqd,
          merchant_id: product.merchant_id,
          quantity,
          unit: product.unit,
          stock_quantity: availableStock,
          shared_stock_quantity: sharedStock,
          referral_campaign_id: activeReferral,
        });
      }
      localStorage.setItem("shakh-cart", JSON.stringify(cart));
      window.dispatchEvent(new Event("shakh:cart-updated"));
      setCartCount(cart.reduce((total, item) => total + item.quantity, 0));
      setMessage(variant ? `جۆری «${variant.variant_label}» زیاد کرا بۆ سەبەتە.` : "کاڵا زیاد کرا بۆ سەبەتە.");
    } catch {
      setMessage("نەتوانرا کاڵا زیاد بکرێت بۆ سەبەتە.");
    }
  }

  function addSelectedVariantsToCart(product: Product, selections: { variant: ProductVariant; quantity: number }[]) {
    if (selections.length === 0) {
      setMessage("تکایە لانیکەم یەک جۆر هەڵبژێرە.");
      return false;
    }
    try {
      const cart = readCartItems();
      const activeReferral = referralCampaignId || cart.find((item) => item.referral_campaign_id)?.referral_campaign_id || null;
      const otherReferral = cart.find((item) => item.referral_campaign_id && item.referral_campaign_id !== activeReferral);
      if (otherReferral) {
        setMessage("سەبەتەکەت بە لینکی شێر و خەڵاتێکی ترە؛ تکایە یەک لینک بەکاربهێنە.");
        return false;
      }

      const sameProductItems = cart.filter((item) => item.product_id === product.id);
      const totalAlreadyInCart = sameProductItems.reduce((total, item) => total + item.quantity, 0);
      const selectedTotal = selections.reduce((total, item) => total + item.quantity, 0);
      const sharedStock = product.stock_quantity;

      if (sharedStock !== null && sharedStock !== undefined && totalAlreadyInCart + selectedTotal > sharedStock) {
        setMessage("کۆگای هاوبەشی ئەم کاڵایە بەشی کۆی جۆرە هەڵبژێردراوەکان نییە.");
        return false;
      }

      if (sharedStock === null || sharedStock === undefined) {
        for (const selection of selections) {
          const alreadySelected = sameProductItems
            .filter((item) => item.variant_id === selection.variant.id)
            .reduce((total, item) => total + item.quantity, 0);
          const stock = selection.variant.stock_quantity;
          if (stock !== null && stock !== undefined && alreadySelected + selection.quantity > stock) {
            setMessage(`کۆگای جۆری «${selection.variant.variant_label}» بەشی ئەو بڕە نییە.`);
            return false;
          }
        }
      }

      for (const selection of selections) {
        const { variant, quantity } = selection;
        const availableStock = product.stock_quantity ?? variant.stock_quantity;
        const existing = cart.find((item) => item.product_id === product.id && item.variant_id === variant.id);
        if (existing) {
          existing.quantity += quantity;
          existing.price_iqd = variant.price_iqd;
          existing.title = product.title;
          existing.variant_label = variant.variant_label;
          existing.variant_image_path = variant.image_path;
          existing.stock_quantity = availableStock;
          existing.shared_stock_quantity = sharedStock;
          if (activeReferral) existing.referral_campaign_id = activeReferral;
        } else {
          cart.push({
            product_id: product.id,
            variant_id: variant.id,
            variant_label: variant.variant_label,
            variant_image_path: variant.image_path,
            title: product.title,
            price_iqd: variant.price_iqd,
            merchant_id: product.merchant_id,
            quantity,
            unit: product.unit,
            stock_quantity: availableStock,
            shared_stock_quantity: sharedStock,
            referral_campaign_id: activeReferral,
          });
        }
      }

      localStorage.setItem("shakh-cart", JSON.stringify(cart));
      window.dispatchEvent(new Event("shakh:cart-updated"));
      setCartCount(cart.reduce((total, item) => total + item.quantity, 0));
      setMessage(`${selections.length} جۆری جیاواز زیاد کران بۆ سەبەتە.`);
      return true;
    } catch {
      setMessage("نەتوانرا جۆرە هەڵبژێردراوەکان زیاد بکرێن بۆ سەبەتە.");
      return false;
    }
  }

  function changeSelectedVariantQuantity(variant: ProductVariant, direction: -1 | 1) {
    if (!variantProduct) return;
    const step = variantProduct.unit === "kg" ? 0.5 : 1;
    const currentQuantity = selectedVariantQuantities[variant.id] || 0;
    const nextQuantity = Math.max(0, Math.round((currentQuantity + direction * step) * 1000) / 1000);

    if (direction > 0) {
      const selectedTotal = Object.values(selectedVariantQuantities).reduce((total, value) => total + value, 0);
      const sharedStock = variantProduct.stock_quantity;
      if (sharedStock !== null && sharedStock !== undefined) {
        if (variantCartProductQuantity + selectedTotal + step > sharedStock) {
          setMessage("کۆگای هاوبەشی ئەم کاڵایە تەواو دەبێت؛ بڕی جۆرەکان بەیەکەوە هەژمار دەکرێن.");
          return;
        }
      } else {
        const alreadyInCart = variantCartQuantities[variant.id] || 0;
        if (variant.stock_quantity !== null && variant.stock_quantity !== undefined &&
            alreadyInCart + nextQuantity > variant.stock_quantity) {
          setMessage(`کۆگای جۆری «${variant.variant_label}» بەشی ئەو بڕە نییە.`);
          return;
        }
      }
    }

    setSelectedVariantQuantities((current) => {
      const next = { ...current };
      if (nextQuantity > 0) next[variant.id] = nextQuantity;
      else delete next[variant.id];
      return next;
    });
    setMessage("");
  }

  async function add(product: Product) {
    if (loadingVariantProductId) return;
    setLoadingVariantProductId(product.id);
    try {
      let readyProduct = product;
      if (!product.variants_loaded) {
        const { data, error } = await createClient()
          .from("product_variants")
          .select("id,product_id,variant_label,image_path,price_iqd,stock_quantity")
          .eq("product_id", product.id)
          .eq("is_active", true)
          .order("sort_order");
        if (error) throw error;

        readyProduct = {
          ...product,
          variants: (data || []) as ProductVariant[],
          variants_loaded: true,
        };
        setProducts((current) => current.map((item) => item.id === product.id ? readyProduct : item));
      }

      if (readyProduct.variants.length > 0) {
        const existingItems = readCartItems().filter((item) => item.product_id === readyProduct.id);
        setVariantCartProductQuantity(existingItems.reduce((total, item) => total + item.quantity, 0));
        setVariantCartQuantities(Object.fromEntries(existingItems
          .filter((item) => item.variant_id)
          .map((item) => [item.variant_id as string, item.quantity])));
        setSelectedVariantQuantities({});
        setVariantProduct(readyProduct);
        setMessage("");
      } else {
        addToCart(readyProduct);
      }
    } catch {
      setMessage("نەتوانرا جۆرەکانی ئەم کاڵایە باربکرێن؛ تکایە دووبارە هەوڵ بدە.");
    } finally {
      setLoadingVariantProductId(null);
    }
  }


  function getShopShareUrl(productId?: string) {
    const url = new URL("https://www.daim-post.online/shop");
    if (selectedStoreId) url.searchParams.set("store", selectedStoreId);
    if (productId) url.searchParams.set("product", productId);
    if (referralCampaignId) url.searchParams.set("ref", referralCampaignId);
    return url.toString();
  }

  async function copyShareUrl(url: string) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      return;
    }
    const field = document.createElement("textarea");
    field.value = url;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    const copied = document.execCommand("copy");
    field.remove();
    if (!copied) throw new Error("Copy was not available");
  }

  async function shareUrl(url: string, title: string, text: string, successMessage: string) {
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title, text, url });
        setMessage(successMessage);
        return;
      }
      await copyShareUrl(url);
      setMessage("بەستەری شێرکردن کۆپی کرا؛ دەتوانیت لە هەر سۆشیال میدیایەک دایبنێیت.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      try {
        await copyShareUrl(url);
        setMessage("بەستەری شێرکردن کۆپی کرا؛ دەتوانیت لە هەر سۆشیال میدیایەک دایبنێیت.");
      } catch {
        setMessage("شێرکردن سەرکەوتوو نەبوو؛ تکایە دووبارە هەوڵ بدە.");
      }
    }
  }

  function shareProduct(product: Product) {
    const url = getShopShareUrl(product.id);
    const text = product.title + " — " + product.price_iqd.toLocaleString("en-US") +
      " د.ع. ئەم کاڵایە لە شاخ ستۆر ببینە و داوای بکە.";
    void shareUrl(url, product.title + " | SHAKH STORE", text, "لینکی ئەم پۆستە شێر کرا.");
  }

  function shareAllProducts() {
    const url = getShopShareUrl();
    const text = "هەموو " + products.length.toLocaleString("en-US") +
      " کاڵای بەردەست لە شاخ ستۆر ببینە؛ چێشتخانە، سوپەرمارکێت، گۆشت و سپیاتی و بەقالی لە یەک بازاڕدا.";
    void shareUrl(url, "بازاڕی شاخ ستۆر | SHAKH STORE", text, "لینکی هەموو کاڵاکانی بازاڕ شێر کرا.");
  }

  return (
    <main className="min-h-screen bg-[#090a09] px-4 py-8 text-white">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <ShakhBrand size="sm" />
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/support" className="inline-flex items-center gap-2 rounded-xl border border-[#3d392b] bg-[#171813] px-3 py-2 text-sm font-bold text-[#e4c34c] transition hover:bg-[#22231c]"><Headset size={16}/> پشتگیری</Link>
            <button type="button" onClick={shareAllProducts}
              className="inline-flex items-center gap-2 rounded-xl border border-[#6c5924] bg-[#1b1b15] px-3 py-2 text-sm font-bold text-[#e4c34c] transition hover:bg-[#2a281a]">
              <Share2 size={17}/> شێرکردنی هەموو کاڵاکان
            </button>
            <Link href="/cart" className="flex items-center gap-2 rounded-xl bg-[#dfbd3d] px-4 py-2 font-bold text-[#17140a]">
              <ShoppingCart size={18}/> سەبەتە ({cartCount})
            </Link>
          </div>
        </header>
        <p className="mt-3 text-sm leading-6 text-[#aaa99f]">هەموو کەس دەتوانێت کاڵاکان ببینێت و بیانخاتە سەبەتە؛ بۆ ناردنی داواکاری، هەژمارێکی بەکارهێنەر پێویستە.</p>

        {referralCampaignId && <p className="mt-5 rounded-xl border border-purple-900/60 bg-[#281b32] p-3 text-sm font-bold text-[#e3c0f1]">لینکی شێر و خەڵات چالاکە؛ ئەگەر لەم لینکەوە بکڕیت، خەڵاتی دیاریکراوی کاڵا بۆ خاوەن لینک تۆمار دەکرێت.</p>}
        <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
          <div dir="rtl" className="text-right">
            <p className="font-bold text-[#e5c54f]">{selectedStoreId ? "پەڕەی تایبەتی دوکان" : "بازاڕی شاخ"}</p>
            <h1 className="mt-2 text-3xl font-black text-white">{selectedStoreId ? selectedStoreName : "کاڵاکان و فرۆشگاکان"}</h1>
            {selectedStoreId && <p className="mt-2 text-xs font-semibold text-[#aaa99f]">{selectedStoreId === "shakh_store" ? "دوکانی فەرمی و تایبەت بە سوپەر ئەدمین" : selectedStoreAddress || "شوێنی دوکان دیاری نەکراوە"}</p>}
          </div>
          <label className="flex w-full max-w-sm items-center gap-2 rounded-xl border border-[#3d392b] bg-[#171813] px-3 text-white">
            <Search size={18} className="text-slate-400"/>
            <input aria-label="گەڕان بە ناوی کاڵا یان دوکان" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="گەڕان بە ناوی کاڵا یان دوکان..." className="w-full bg-transparent p-3 text-white outline-none placeholder:text-[#77766e]"/>
          </label>
        </div>

        {selectedStoreId && (
          <section dir="rtl" className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#4b432a] bg-[#171813] p-4 shadow-[0_10px_28px_rgba(0,0,0,.18)]">
            <div>
              <p className="text-xs font-black text-[#e5c54f]">{selectedStoreId === "shakh_store" ? "SHAKH STORE" : "دوکانی هاوبەش"}</p>
              <h2 className="mt-1 text-lg font-black text-white">{selectedStoreName}</h2>
              <p className="mt-1 text-xs font-semibold text-[#aaa99f]">{selectedStoreId === "shakh_store" ? "هەموو پۆست و کاڵاکانی دوکانی فەرمی شاخ" : selectedStoreAddress || "هەموو پۆست و کاڵاکانی ئەم دوکانە"}</p>
            </div>
            <Link href="/" className="inline-flex items-center gap-2 rounded-xl border border-[#6c5924] bg-[#22231c] px-4 py-2.5 text-xs font-black text-[#e5c54f] transition hover:bg-[#302d1d]">
              گەڕانەوە بۆ دوکانەکان <ArrowLeft size={14}/>
            </Link>
          </section>
        )}

        {sharedProductId && <p className="mt-5 rounded-xl border border-purple-900/60 bg-[#281b32] p-3 text-sm font-bold text-[#e3c0f1]">ئەمە لینکی تایبەتی پۆستی شێرکراوە؛ تەنها ئەم کاڵایە پیشان دەدرێت. خەڵاتی خاوەن لینک دوای گەیاندنی داواکاری زیاد دەبێت.</p>}
        <section className="mt-6 rounded-2xl border border-[#3d392b] bg-[#151613] p-4 shadow-soft">
          <div className="flex items-center gap-2 text-sm font-bold text-[#d4c47d]"><SlidersHorizontal size={16}/> جۆری دوکان</div>
          <div className="mt-3 flex flex-wrap gap-2">
            {storeTypes.map((type) => (
              <button key={type.value} onClick={() => { setStoreType(type.value); setCategory("all"); setSubcategory("all"); }}
                className={`rounded-full border px-4 py-2 text-sm font-bold transition ${storeType === type.value ? "border-[#e5c54f] bg-[#dfbd3d] text-[#17140a]" : "border-[#3d392b] bg-[#20211c] text-[#c4c1b5] hover:bg-[#2c2d26]"}`}>
                {type.label}
              </button>
            ))}
          </div>
          <div className="mt-3">
            <div className="flex flex-wrap gap-3">
              <select aria-label="کاتەگۆری سەرەکی" value={category} onChange={(event) => { setCategory(event.target.value); setSubcategory("all"); }} className="w-full max-w-xs rounded-xl border border-[#3d392b] bg-[#20211c] p-3 text-sm text-white">
                <option value="all">هەموو بەشەکانی کاڵا</option>
                {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
              <select aria-label="ژێرکاتەگۆری کاڵا" value={subcategory} onChange={(event) => setSubcategory(event.target.value)} disabled={category === "all" || subcategories.length === 0} className="w-full max-w-xs rounded-xl border border-[#3d392b] bg-[#20211c] p-3 text-sm text-white disabled:bg-[#171813] disabled:text-[#77766e]">
                <option value="all">{category === "all" ? "سەرەتا کاتەگۆری هەڵبژێرە" : "هەموو ژێرکاتەگۆرییەکان"}</option>
                {subcategories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </div>
          </div>
        </section>

        {message && <p role="status" className="mt-4 rounded-xl border border-[#28435a] bg-[#172532] p-3 text-sm text-[#b7d8f0]">{message}</p>}

        {imagePreviewProduct && (
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/75 p-3 sm:p-6"
            role="presentation"
            onClick={(event) => { if (event.target === event.currentTarget) setImagePreviewProduct(null); }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="product-image-preview-title"
              className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-4 shadow-2xl sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-shakh-orange">پێداچوونەوەی کاڵا</p>
                  <h2 id="product-image-preview-title" className="mt-1 truncate text-lg font-black text-slate-900">{imagePreviewProduct.title}</h2>
                </div>
                <button type="button" onClick={() => setImagePreviewProduct(null)} aria-label="داخستن" className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"><span aria-hidden="true">×</span></button>
              </div>
              <div className="mt-4 grid min-h-[220px] place-items-center overflow-hidden rounded-2xl bg-slate-50">
                {imagePreviewProduct.image_path ? (
                  <img
                    src={createClient().storage.from("product-images").getPublicUrl(imagePreviewProduct.image_path).data.publicUrl}
                    alt={imagePreviewProduct.title}
                    className="max-h-[62vh] w-full object-contain"
                  />
                ) : <Store size={52} className="text-slate-300"/>}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">
                    {catalogCategories.find((item) => item.id === imagePreviewProduct.category_id)?.name || categoryLabels[imagePreviewProduct.category_key] || imagePreviewProduct.category_key}
                    {catalogSubcategories.find((item) => item.id === imagePreviewProduct.subcategory_id)?.name
                      ? " · " + catalogSubcategories.find((item) => item.id === imagePreviewProduct.subcategory_id)?.name
                      : ""}
                  </p>
                  <b className="mt-1 block text-xl text-shakh-orange">{Number(imagePreviewProduct.price_iqd).toLocaleString("en-US")} د.ع</b>
                </div>
                <p className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600">
                  <Eye size={14}/> {Number(products.find((item) => item.id === imagePreviewProduct.id)?.views_count ?? imagePreviewProduct.views_count).toLocaleString("en-US")} بینین
                </p>
              </div>
              {imagePreviewProduct.description && <p className="mt-3 whitespace-pre-line text-sm leading-7 text-slate-600">{imagePreviewProduct.description}</p>}
              <button
                type="button"
                disabled={imagePreviewProduct.stock_quantity === 0 || Boolean(loadingVariantProductId)}
                onClick={() => {
                  const selectedProduct = imagePreviewProduct;
                  setImagePreviewProduct(null);
                  void add(selectedProduct);
                }}
                className="mt-5 min-h-12 w-full rounded-xl bg-shakh-orange px-4 font-black text-white disabled:opacity-50"
              >
                زیادکردن بۆ سەبەتە
              </button>
            </section>
          </div>
        )}

        {variantProduct && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-3 sm:items-center" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setVariantProduct(null); }}>
            <section role="dialog" aria-modal="true" aria-labelledby="variant-dialog-title" className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-shakh-orange">هەڵبژاردنی جۆرەکانی کاڵا</p>
                  <h2 id="variant-dialog-title" className="mt-1 text-xl font-black">{variantProduct.title}</h2>
                  <p className="mt-1 text-xs leading-6 text-slate-500">دەتوانیت زیاتر لە یەک جۆر هەڵبژێریت؛ بۆ هەر جۆرێک بڕی خۆی دیاری بکە.</p>
                </div>
                <button type="button" onClick={() => setVariantProduct(null)} className="rounded-full border p-2" aria-label="داخستن">×</button>
              </div>
              <div className="mt-4 space-y-2">
                {variantProduct.variants.map((variant) => {
                  const quantity = selectedVariantQuantities[variant.id] || 0;
                  const alreadyInCart = variantCartQuantities[variant.id] || 0;
                  const availableStock = variantProduct.stock_quantity ?? variant.stock_quantity;
                  const exhausted = availableStock === 0;
                  const variantImageUrl = variant.image_path ? createClient().storage.from("product-images").getPublicUrl(variant.image_path).data.publicUrl : null;
                  const step = variantProduct.unit === "kg" ? 0.5 : 1;
                  const selectedTotal = Object.values(selectedVariantQuantities).reduce((total, value) => total + value, 0);
                  const canAddMore = !exhausted && (
                    variantProduct.stock_quantity !== null && variantProduct.stock_quantity !== undefined
                      ? variantCartProductQuantity + selectedTotal + step <= variantProduct.stock_quantity
                      : availableStock === null || alreadyInCart + quantity + step <= availableStock
                  );
                  return (
                    <div key={variant.id} className={`flex items-center gap-3 rounded-2xl border p-3 ${quantity > 0 ? "border-shakh-blue bg-blue-50 ring-1 ring-shakh-blue" : "border-slate-200"} ${exhausted ? "opacity-55" : ""}`}>
                      {variantImageUrl ? <img src={variantImageUrl} alt={variant.variant_label} loading="lazy" className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-1"/> : <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-300"><Package size={22}/></span>}
                      <div className="min-w-0 flex-1">
                        <b className="block text-sm leading-6">{variant.variant_label}</b>
                        <span className="mt-1 block text-xs font-black text-shakh-orange">{variant.price_iqd.toLocaleString("en-US")} د.ع</span>
                        <span className="mt-1 block text-[11px] text-slate-500">{exhausted ? "لە کۆگا نەماوە" : quantity > 0 ? "هەڵبژێردراوە" : "بەردەستە"}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2" dir="ltr">
                        <button type="button" aria-label={`کەمکردنەوەی ${variant.variant_label}`} disabled={quantity <= 0} onClick={() => changeSelectedVariantQuantity(variant, -1)} className="h-9 w-9 rounded-lg border bg-white disabled:opacity-35">−</button>
                        <b className="min-w-6 text-center tabular-nums">{quantity}</b>
                        <button type="button" aria-label={`زیادکردنی ${variant.variant_label}`} disabled={!canAddMore} onClick={() => changeSelectedVariantQuantity(variant, 1)} className="h-9 w-9 rounded-lg border bg-white disabled:opacity-35">+</button>
                      </div>
                    </div>
                  );
                })}
              </div>
              {Object.values(selectedVariantQuantities).some((quantity) => quantity > 0) && (
                <div className="mt-4 rounded-2xl bg-slate-50 p-4">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <b>{Object.values(selectedVariantQuantities).filter((quantity) => quantity > 0).length} جۆر هەڵبژێردراوە</b>
                    <span className="text-xs text-slate-500">کۆی بڕ: {Object.values(selectedVariantQuantities).reduce((total, value) => total + value, 0).toLocaleString("en-US")} {unitLabels[variantProduct.unit] || variantProduct.unit}</span>
                  </div>
                  <div className="mt-2 flex justify-between text-sm">
                    <span className="text-slate-500">کۆی نرخی جۆرەکان</span>
                    <b className="text-lg text-shakh-orange">{variantProduct.variants.reduce((total, variant) => total + variant.price_iqd * (selectedVariantQuantities[variant.id] || 0), 0).toLocaleString("en-US")} د.ع</b>
                  </div>
                </div>
              )}
              <button type="button"
                disabled={!Object.values(selectedVariantQuantities).some((quantity) => quantity > 0)}
                onClick={() => {
                  const selections = variantProduct.variants
                    .filter((variant) => (selectedVariantQuantities[variant.id] || 0) > 0)
                    .map((variant) => ({ variant, quantity: selectedVariantQuantities[variant.id] }));
                  if (addSelectedVariantsToCart(variantProduct, selections)) {
                    setVariantProduct(null);
                    setSelectedVariantQuantities({});
                  }
                }}
                className="mt-4 min-h-12 w-full rounded-xl bg-shakh-orange px-4 font-black text-white disabled:opacity-40">
                زیادکردنی جۆرە هەڵبژێردراوەکان بۆ سەبەتە
              </button>
            </section>
          </div>
        )}
        {loading ? (
          <div className="mt-6 grid grid-cols-2 items-start gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4" aria-label="بارکردنی کاڵاکان">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="animate-pulse overflow-hidden rounded-2xl bg-white shadow-soft">
                <div className="aspect-square bg-slate-200"/>
                <div className="space-y-2 p-3"><div className="h-3 w-2/3 rounded bg-slate-200"/><div className="h-4 w-full rounded bg-slate-200"/><div className="h-5 w-1/3 rounded bg-slate-200"/></div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-8 rounded-2xl bg-white p-10 text-center text-slate-500">
            <Package size={32} className="mx-auto mb-3 text-slate-300"/>
            هیچ کاڵایەکی گونجاو لەگەڵ ئەم هەڵبژاردنە نەدۆزرایەوە.
          </div>
        ) : (
          <div className="mt-6 flex flex-col gap-3">
            {filtered.map((product) => {
              const merchant = product.merchant_id ? merchantMap[product.merchant_id] : null;
              const storeName = product.is_shakh_store ? "شاخ ستۆر" : merchant?.business_name || "فرۆشگا";
              const storeLabel = product.is_shakh_store ? "شاخ ستۆر" : typeLabels[merchant?.merchant_type || ""] || "فرۆشیار";
              const storeAddress = product.is_shakh_store ? "" : merchant?.address?.trim() || "";
              const imageUrl = product.image_path
                ? createClient().storage.from("product-images").getPublicUrl(product.image_path).data.publicUrl
                : null;
              const outOfStock = product.stock_quantity === 0;
              const listedPrice = product.variants.length > 0
                ? Math.min(...product.variants.map((variant) => variant.price_iqd))
                : product.price_iqd;
              const categoryName = catalogCategories.find((item) => item.id === product.category_id)?.name || categoryLabels[product.category_key] || product.category_key;
              const subcategoryName = catalogSubcategories.find((item) => item.id === product.subcategory_id)?.name || "";
              const detailsOpen = expandedProductIds.includes(product.id);

              return (
                <article key={product.id} className="group relative flex min-w-0 items-stretch gap-3 overflow-hidden rounded-[1.4rem] border border-[#3d392b] bg-[#151613] text-white shadow-[0_10px_28px_rgba(0,0,0,.2)] transition duration-300 hover:border-[#d9b943]/70 hover:bg-[#1b1c17]">
                  <div className="relative grid min-h-[132px] w-28 shrink-0 place-items-center overflow-hidden bg-[#20211c] text-[#d9bd4e] sm:w-32">
                    {imageUrl ? (
                      <button
                        type="button"
                        onClick={() => {
                          registerProductView(product.id);
                          setImagePreviewProduct(product);
                        }}
                        aria-label={`کردنەوەی وێنە و زانیاری ${product.title}`}
                        className="h-full w-full cursor-zoom-in p-2 transition hover:bg-white/40 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-shakh-blue sm:p-3"
                      >
                        <img src={imageUrl} alt={product.title} loading="lazy" className="h-full w-full object-contain"/>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          registerProductView(product.id);
                          setImagePreviewProduct(product);
                        }}
                        className="grid h-full w-full place-items-center"
                        aria-label={`کردنەوەی زانیاری ${product.title}`}
                      >
                        <Store size={36}/>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => add(product)}
                      disabled={outOfStock || Boolean(loadingVariantProductId)}
                      aria-label={outOfStock ? "ئەم کاڵایە لە کۆگا نەماوە" : loadingVariantProductId === product.id ? "بارکردنی جۆرەکان..." : "زیادکردن بۆ سەبەتە"}
                      title={outOfStock ? "لە کۆگا نەماوە" : loadingVariantProductId === product.id ? "بارکردنی جۆرەکان..." : "زیادکردن بۆ سەبەتە"}
                      className="absolute bottom-2 right-2 z-10 grid h-8 w-8 place-items-center rounded-full border border-[#e5c54f] bg-[#dfbd3d] text-[#17140a] shadow-md transition hover:scale-105 disabled:cursor-not-allowed disabled:bg-slate-500 disabled:opacity-75"
                    >
                      <ShoppingBasket size={16} strokeWidth={2.3}/>
                    </button>
                    <button
                      type="button"
                      onClick={() => shareProduct(product)}
                      aria-label="شێرکردنی کاڵا"
                      title="شێرکردن"
                      className="absolute right-2 top-2 z-10 grid h-8 w-8 place-items-center rounded-full border border-[#6c5924] bg-[#171813] text-[#e5c54f] shadow-md transition hover:scale-105 hover:bg-[#302d1d]"
                    >
                      <Share2 size={15}/>
                    </button>
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-2 py-3 pl-1 pr-0 sm:py-4">
                    <h3 className="line-clamp-2 text-sm font-black leading-6 text-white">{product.title}</h3><p className="truncate text-xs font-bold text-[#d8c36b]">{storeName}</p>
                    {storeAddress && <p className="flex items-center gap-1 truncate text-[10px] font-semibold text-[#aaa99f]"><MapPin size={12} className="shrink-0 text-[#f47721]"/>{storeAddress}</p>}
                    <p className="text-[11px] text-[#aaa99f]">{categoryName}{subcategoryName ? " · " + subcategoryName : ""}</p>
                    <p className="font-black text-lg text-[#e5c54f]">{product.variants.length > 0 ? "لە " : ""}{listedPrice.toLocaleString("en-US")} د.ع</p>
                    <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#aaa99f]" aria-label={`بینراوە ${product.views_count.toLocaleString("en-US")} جار`}>
                      <Eye size={14} className="text-[#aaa99f]" />
                      {Number(product.views_count || 0).toLocaleString("en-US")} بینین
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        if (!detailsOpen) registerProductView(product.id);
                        setExpandedProductIds((current) => detailsOpen ? current.filter((id) => id !== product.id) : [...current, product.id]);
                      }}
                      aria-expanded={detailsOpen}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#3d392b] bg-[#20211c] px-3 py-2 text-xs font-bold text-[#e5c54f] transition hover:bg-[#2a2b23]"
                    >
                      {detailsOpen ? "داخستنی زانیاری" : "زانیاری زیاتر"}
                      <span aria-hidden="true" className={`text-base transition-transform ${detailsOpen ? "rotate-180" : ""}`}>⌄</span>
                    </button>
                    {detailsOpen && (
                      <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-shakh-orange">{storeLabel}</span>
                          <span className="text-xs text-slate-400">{categoryName}{subcategoryName ? " / " + subcategoryName : ""}</span>
                        </div>
                        <h2 className="font-bold leading-6 text-white">{product.title}</h2>
                        {product.description && <p className="text-xs leading-5 text-[#c0bfb4]">{product.description}</p>}
                        {storeAddress && <p className="flex items-start gap-1 text-xs text-[#c0bfb4]"><span aria-hidden="true">📍</span><span>شوێنی دوکان: {storeAddress}</span></p>}
                        {product.variants.length > 0 ? (
                          <div className="rounded-xl border border-[#28435a] bg-[#172532] p-2.5 text-xs text-[#b7d8f0]">
                            {product.variants.length} جۆری جیاواز هەیە · نرخ و کۆگای هەر جۆرێک جیاوازە
                          </div>
                        ) : <>
                          <p className="text-xs text-[#aaa99f]">یەکە: {unitLabels[product.unit] || product.unit}</p>
                          <p className={`text-xs ${outOfStock ? "text-red-400" : "text-green-400"}`}>
                            {outOfStock ? "کۆگا تەواو بووە" : product.stock_quantity === null ? "بەردەست" : `ماوە: ${product.stock_quantity.toLocaleString("en-US")} ${unitLabels[product.unit] || product.unit}`}
                          </p>
                        </>}
                        {product.referral_commission_iqd > 0 && (
                          <div className="w-full rounded-xl border border-purple-900/60 bg-[#281b32] px-2.5 py-2 text-xs font-black leading-5 text-[#e3c0f1]">
                            <span className="mr-1 inline-block">🎁</span>
                            شێر بکە و {product.referral_commission_iqd.toLocaleString("en-US")} د.ع خەڵات وەربگرە / هەر دانە
                          </div>
                        )}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => void add(product)}
                      disabled={outOfStock || Boolean(loadingVariantProductId)}
                      className="mt-auto inline-flex min-h-11 w-11 shrink-0 items-center justify-center self-end rounded-xl border border-[#6c5924] bg-[#dfbd3d] p-0 text-[#17140a] shadow-sm transition hover:-translate-y-0.5 hover:bg-[#f0d45c] disabled:cursor-not-allowed disabled:bg-slate-600 disabled:text-white disabled:opacity-50"
                    >
                      <ShoppingBasket size={16}/>
                      {outOfStock ? "لە کۆگا نەماوە" : "زیادکردن بۆ سەبەتە"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
