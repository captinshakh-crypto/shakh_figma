"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ShoppingCart, ShoppingBasket, Store, Search, Package, SlidersHorizontal, Share2, Copy, Eye, MapPin } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import ShakhBrand from "@/components/shakh-brand";
import { Headset } from "lucide-react";
import { copyProductLink, shareProductToTikTok } from "@/lib/share-to-tiktok";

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
  groceries: "خواردەمەنی", dairy: "شیرەمەنی", beverages: "خواردنەوە", cleaning: "پاککەرەوە",
  personal_care: "چاودێری کەسی", frozen: "بەرهەمی ساردکراو", meals: "خواردنی سەرەکی", breakfast: "نانی بەیانی",
  sides: "خواردنی لاوەکی", drinks: "خواردنەوە", desserts: "شیرینی", beef: "گۆشتی مانگا",
  lamb: "گۆشتی مەڕ", chicken: "گۆشتی مریشک", poultry: "باڵندە", spices: "سپیاتی و بەهارات",
  staples: "پێداویستی بنەڕەتی", snacks: "خواردنی سووک", household: "پێداویستی ماڵ", tomatoes: "تەماتە", cucumbers: "خیار", vegetables: "سەوزەوات", fruits: "میوە", leafy_greens: "سەوزەی گەڵادار", herbs: "سەوزە و گیا بەهاراتییەکان",
  biscuits_snacks: "بسکویت و سناکس", baby_care: "پێداویستی منداڵ", bread_bakery: "نان و بەرهەمی نانەوا",
  sweets: "شیرینی و چۆکڵێت", fast_food: "فاست فوود", grills: "گریل و کەباب", rice: "برنج", oil: "ڕۆن",
  legumes: "پاقلەمەنی", soft_drinks: "خواردنەوەی گازی", fried_foods: "خواردنی سوورکراوە",
  general: "گشتی", electronics: "ئەلیکترۆنیات", accessories: "ئاکسسوارات", other: "هی تر",
};

const categoryCoverImages: Record<string, string> = {
  groceries: "/category-covers/groceries.svg",
  biscuits_snacks: "/category-covers/biscuits-snacks.svg",
  beverages: "/category-covers/beverages.svg",
  cleaning: "/category-covers/cleaning.svg",
  dairy: "/category-covers/dairy.svg",
  meals: "/category-covers/main-meals.svg",
  breakfast: "/category-covers/main-meals.svg",
  fast_food: "/category-covers/fast-food.svg",
  sides: "/category-covers/fried-foods.svg",
  fried_foods: "/category-covers/fried-foods.svg",
  drinks: "/category-covers/beverages.svg",
};

const categoryEmojis: Record<string, string> = {
  baby_care: "🍼", diapers: "🍼", formula: "🍼", personal_care: "🧴", frozen: "🧊",
  household: "🏠", bread_bakery: "🍞", sweets: "🍫", grills: "🍢", desserts: "🍰",
  meals: "🍲", breakfast: "🍳", fast_food: "🍔", sides: "🍟", drinks: "🥤", extras: "🧀",
  rice: "🍚", rice_dishes: "🍚", oil: "🫗", legumes: "🫘", soft_drinks: "🥤", water: "💧",
  juice: "🧃", tea_coffee: "☕", dairy: "🥛", cleaning: "🧽", biscuits: "🍪", wafers: "🍪",
  chips: "🍟", laundry: "🧺", dishwashing: "🫧", floor: "🧹", bathroom: "🧼",
  pasta: "🍝", grains: "🌾", dolma: "🍃", local_food: "🍛", burger: "🍔", pizza: "🍕",
  shawarma: "🌯", fries: "🍟", salad: "🥗", soup: "🥣", cakes: "🍰", chocolate: "🍫",
  bread: "🥖", pastries: "🥐", milk: "🥛", yogurt: "🥣", cheese: "🧀", eggs: "🥚",
};

export default function ShopPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [shareCounts, setShareCounts] = useState<Record<string, number>>({});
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
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<string | null>(null);
  const [identityLoaded, setIdentityLoaded] = useState(false);
  const [merchantOwnersLoaded, setMerchantOwnersLoaded] = useState(false);
  const [ownedMerchantIds, setOwnedMerchantIds] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    async function loadCurrentIdentity() {
      const supabase = createClient();
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error) throw error;
      if (!active) return;
      setCurrentUserId(user?.id || null);
      if (user) {
        const { data: profile, error: profileError } = await supabase
          .from("profiles").select("role").eq("id", user.id).maybeSingle();
        if (profileError) throw profileError;
        if (!active) return;
        setCurrentUserRole(profile?.role || null);
      } else {
        setCurrentUserRole(null);
      }
      setIdentityLoaded(true);
    }
    void loadCurrentIdentity().catch(() => {
      if (!active) return;
      setCurrentUserId(null);
      setCurrentUserRole(null);
      setIdentityLoaded(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const supabase = createClient();
    let active = true;
    let refreshing = false;
    let refreshAgain = false;
    let refreshTimer: number | null = null;

    const urlParams = new URLSearchParams(window.location.search);
    const urlReferral = urlParams.get("ref");
    const requestedStoreType = urlParams.get("type") || "";
    const requestedCategoryKey = urlParams.get("categoryKey") || "";
    setSelectedStoreId(urlParams.get("store") || (requestedStoreType === "shakh_store" ? "shakh_store" : ""));
    setSharedProductId(urlParams.get("product") || "");
    if (storeTypes.some((item) => item.value === requestedStoreType && item.value !== "all" && item.value !== "shakh_store")) {
      setStoreType(requestedStoreType);
    }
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
        const [catalogResponse, categoryResult, subcategoryResult] = await Promise.all([
          fetch("/api/public/catalog", { cache: "no-store" }),
          supabase.from("product_categories")
            .select("id,store_type,category_key,name,is_active").eq("is_active", true).order("sort_order").order("name"),
          supabase.from("product_subcategories")
            .select("id,category_id,subcategory_key,name,is_active").eq("is_active", true).order("sort_order").order("name"),
        ]);

        if (!active) return;
        if (!catalogResponse.ok) {
          setMessage("نەتوانرا پۆستە بەردەستەکانی بازاڕ باربکرێن. تکایە دووبارە هەوڵ بدە.");
          setLoading(false);
          return;
        }

        const catalog = await catalogResponse.json() as {
          products?: Omit<Product, "variants" | "variants_loaded">[];
          merchants?: Merchant[];
        };
        const productRows = catalog.products || [];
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
        setMerchants(catalog.merchants || []);
        setLoading(false);

        const { data: { user }, error: userError } = await supabase.auth.getUser();
        if (userError) {
          setOwnedMerchantIds([]);
          setMerchantOwnersLoaded(false);
        } else if (user) {
          const { data: ownMerchants, error: ownMerchantsError } = await supabase
            .from("merchant_profiles")
            .select("id")
            .eq("user_id", user.id)
            .eq("approval_status", "approved");
          if (ownMerchantsError) {
            setOwnedMerchantIds([]);
            setMerchantOwnersLoaded(false);
          } else {
            setOwnedMerchantIds((ownMerchants || []).map((merchant) => merchant.id));
            setMerchantOwnersLoaded(true);
          }
        } else {
          setOwnedMerchantIds([]);
          setMerchantOwnersLoaded(true);
        }

        if (!active) return;

        if (!categoryResult.error) {
          const nextCategories = (categoryResult.data || []) as ProductCategory[];
          setCatalogCategories(nextCategories);
          if (!urlParams.get("store") && requestedStoreType && requestedCategoryKey) {
            const requestedCategory = nextCategories.find((item) =>
              item.store_type === requestedStoreType && item.category_key === requestedCategoryKey
            );
            if (requestedCategory) {
              setCategory(requestedCategory.id);
              setSubcategory("all");
            }
          }
        }
        if (!subcategoryResult.error) setCatalogSubcategories((subcategoryResult.data || []) as ProductSubcategory[]);

        if (categoryResult.error || subcategoryResult.error) {
          setMessage("کاڵاکان پیشان دراون؛ بەڵام هەندێک زانیاریی کاتەگۆری بارنەکرا.");
        } else {
          setMessage("");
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

  const selectedMerchant = selectedStoreId && selectedStoreId !== "shakh_store"
    ? merchants.find((merchant) => merchant.id === selectedStoreId) || null
    : null;
  const selectedStoreType = selectedStoreId
    ? selectedStoreId === "shakh_store" ? "shakh_store" : selectedMerchant?.merchant_type || ""
    : storeType;

  // Only categories and subcategories with a currently published, approved post
  // are visible inside a selected store.
  const selectedStoreProducts = useMemo(
    () => !selectedStoreId ? [] : products.filter((product) =>
      selectedStoreId === "shakh_store"
        ? product.is_shakh_store
        : !product.is_shakh_store && product.merchant_id === selectedStoreId
    ),
    [products, selectedStoreId]
  );
  const postedCategoryIds = useMemo(
    () => new Set(selectedStoreProducts.map((product) => product.category_id).filter((id): id is string => Boolean(id))),
    [selectedStoreProducts]
  );
  const postedCategoryKeys = useMemo(
    () => new Set(selectedStoreProducts.map((product) => product.category_key).filter(Boolean)),
    [selectedStoreProducts]
  );
  const postedSubcategoryIds = useMemo(
    () => new Set(selectedStoreProducts.map((product) => product.subcategory_id).filter((id): id is string => Boolean(id))),
    [selectedStoreProducts]
  );

  const categories = useMemo(
    () => catalogCategories
      .filter((item) => selectedStoreType === "all" || item.store_type === selectedStoreType)
      .filter((item) => !selectedStoreId || postedCategoryIds.has(item.id) || postedCategoryKeys.has(item.category_key)),
    [catalogCategories, selectedStoreType, selectedStoreId, postedCategoryIds, postedCategoryKeys]
  );
  const subcategories = useMemo(
    () => category === "all" ? [] : catalogSubcategories
      .filter((item) => item.category_id === category && item.is_active)
      .filter((item) => !selectedStoreId || postedSubcategoryIds.has(item.id)),
    [catalogSubcategories, category, selectedStoreId, postedSubcategoryIds]
  );
  const storeCategoryTiles = useMemo(() => {
    // Shakh Store first opens its active departments. Selecting one department
    // then reveals only the posted subcategories inside that department.
    if (selectedStoreId === "shakh_store" && category !== "all") {
      const selectedDepartment = categories.find((item) => item.id === category);
      if (!selectedDepartment) return [];
      return catalogSubcategories
        .filter((item) => item.category_id === selectedDepartment.id && item.is_active && postedSubcategoryIds.has(item.id))
        .map((item) => ({
          id: `subcategory-${item.id}`,
          categoryId: selectedDepartment.id,
          subcategoryId: item.id,
          categoryKey: item.subcategory_key,
          name: item.name,
          parentName: selectedDepartment.name,
          isParent: false,
        }));
    }

    return categories.flatMap((categoryItem) => {
      const children = catalogSubcategories.filter(
        (item) => item.category_id === categoryItem.id && item.is_active &&
          (!selectedStoreId || selectedStoreId !== "shakh_store") && postedSubcategoryIds.has(item.id)
      );
      const parentTile = {
        id: `category-${categoryItem.id}`,
        categoryId: categoryItem.id,
        subcategoryId: null as string | null,
        categoryKey: categoryItem.category_key,
        name: categoryItem.name,
        parentName: categoryItem.name,
        isParent: true,
      };
      return selectedStoreId === "shakh_store" ? [parentTile] : [
        parentTile,
        ...children.map((item) => ({
          id: `subcategory-${item.id}`,
          categoryId: categoryItem.id,
          subcategoryId: item.id,
          categoryKey: item.subcategory_key,
          name: item.name,
          parentName: categoryItem.name,
          isParent: false,
        })),
      ];
    });
  }, [categories, catalogSubcategories, selectedStoreId, category, postedSubcategoryIds]);

  const merchantDirectory = useMemo(() => {
    if (storeType === "all" || selectedStoreId) return [];
    return merchants
      .filter((merchant) => merchant.merchant_type === storeType)
      .filter((merchant) => !search.trim() || (merchant.business_name + " " + (merchant.address || ""))
        .toLowerCase().includes(search.trim().toLowerCase()))
      .map((merchant) => {
        const merchantProducts = products.filter((product) =>
          !product.is_shakh_store && product.merchant_id === merchant.id
        );
        return {
          merchant,
          productCount: merchantProducts.length,
          coverPath: merchantProducts.find((product) => product.image_path)?.image_path || null,
        };
      });
  }, [merchants, products, storeType, selectedStoreId, search]);
  const showMerchantDirectory = !selectedStoreId && storeType !== "all";
  const selectedStoreBackHref = selectedStoreId === "shakh_store"
    ? "/"
    : selectedMerchant
      ? "/shop?type=" + encodeURIComponent(selectedMerchant.merchant_type)
      : "/";

  const selectedStoreName = selectedStoreId === "shakh_store"
    ? "شاخ ستۆر"
    : selectedMerchant?.business_name || (selectedStoreType === "all" ? "دوکان" : typeLabels[selectedStoreType] || "دوکان");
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

  function isOwnProduct(product: Product) {
    if (!currentUserId) return false;
    if (product.is_shakh_store) return currentUserRole === "super_admin";
    return Boolean(product.merchant_id && ownedMerchantIds.includes(product.merchant_id));
  }

  function addToCart(product: Product, quantity = 1, variant?: ProductVariant) {
    if (!identityLoaded || !merchantOwnersLoaded) {
      setMessage("تکایە چاوەڕێ بکە تا ناسنامەی خاوەن دوکان پشتڕاست دەکرێتەوە.");
      return;
    }
    if (isOwnProduct(product)) {
      setMessage("ناتوانیت داوای پۆست یان کاڵای خۆت بکەیت.");
      return;
    }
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
    if (!identityLoaded || !merchantOwnersLoaded) {
      setMessage("تکایە چاوەڕێ بکە تا ناسنامەی خاوەن دوکان پشتڕاست دەکرێتەوە.");
      return false;
    }
    if (isOwnProduct(product)) {
      setMessage("ناتوانیت داوای پۆست یان کاڵای خۆت بکەیت.");
      return false;
    }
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
    if (!identityLoaded || !merchantOwnersLoaded) {
      setMessage("تکایە چاوەڕێ بکە تا ناسنامەی خاوەن دوکان پشتڕاست دەکرێتەوە.");
      return;
    }
    if (isOwnProduct(product)) {
      setMessage("ناتوانیت داوای پۆست یان کاڵای خۆت بکەیت.");
      return;
    }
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

  async function shareUrl(
    url: string,
    title: string,
    text: string,
    successMessage: string,
    onShared?: () => void,
  ) {
    try {
      if (typeof navigator.share === "function") {
        try {
          await navigator.share({ title, text, url });
          setMessage(successMessage);
          onShared?.();
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") return;
        }
      }
      await copyShareUrl(url);
      setMessage("بەستەری شێرکردن کۆپی کرا؛ دەتوانیت لە هەر سۆشیال میدیایەک دایبنێیت.");
      onShared?.();
    } catch {
      setMessage("شێرکردن سەرکەوتوو نەبوو؛ تکایە دووبارە هەوڵ بدە.");
    }
  }

  async function shareProduct(product: Product) {
    const url = getShopShareUrl(product.id);
    const caption = product.title + " — " + product.price_iqd.toLocaleString("en-US") +
      " د.ع. ئەم کاڵایە لە شاخ ستۆر ببینە و داوای بکە.";
    const imageUrl = product.image_path
      ? createClient().storage.from("product-images").getPublicUrl(product.image_path).data.publicUrl
      : null;

    try {
      const result = await shareProductToTikTok({
        title: product.title + " | SHAKH STORE",
        caption,
        url,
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
    try {
      await copyProductLink(getShopShareUrl(product.id));
      setMessage("لینکی هەمان پۆست کۆپی کرا؛ دەتوانیت لە هەر ئەپێک دایبنێیت.");
    } catch {
      setMessage("کۆپی کردنی لینک سەرکەوتوو نەبوو؛ تکایە دووبارە هەوڵ بدە.");
    }
  }

  async function shareAllProducts() {
    const url = getShopShareUrl();
    const caption = "هەموو " + products.length.toLocaleString("en-US") +
      " کاڵای بەردەست لە شاخ ستۆر ببینە؛ چێشتخانە، سوپەرمارکێت، گۆشت و سپیاتی و بەقالی لە یەک بازاڕدا.";
    const imageUrl = new URL("/opengraph-image", window.location.origin).toString();
    try {
      const result = await shareProductToTikTok({
        title: "بازاڕی شاخ ستۆر | SHAKH STORE",
        caption,
        url,
        imageUrl,
      });
      if (result === "cancelled") return;
      setMessage(result === "shared"
        ? "وێنەی شاخ و بەستەری بازاڕ ئامادەی شێرکردنە؛ TikTok هەڵبژێرە."
        : "وێنەی شاخ داگیرا و بەستەرەکە کۆپی کرا؛ لە TikTok بڵاوی بکەرەوە.");
    } catch {
      setMessage("ئامادەکردنی وێنەی شێرکردن سەرکەوتوو نەبوو؛ تکایە دووبارە هەوڵ بدە.");
    }
  }

  return (
    <main className="shakh-marketplace min-h-screen">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <ShakhBrand size="sm" />
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/support" className="inline-flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-sm font-bold text-[#1769aa] transition hover:bg-blue-100"><Headset size={16}/> پشتگیری</Link>
            <button type="button" onClick={shareAllProducts}
              className="inline-flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-sm font-bold text-orange-800 transition hover:bg-orange-100">
              <Share2 size={17}/> شێرکردنی هەموو کاڵاکان
            </button>
            <Link href="/cart" className="flex items-center gap-2 rounded-xl bg-shakh-orange px-4 py-2 font-bold text-white">
              <ShoppingCart size={18}/> سەبەتە ({cartCount})
            </Link>
          </div>
        </header>
        <p className="mt-3 text-sm leading-6 text-slate-500">هەموو کەس دەتوانێت کاڵاکان ببینێت و بیانخاتە سەبەتە؛ بۆ ناردنی داواکاری، هەژمارێکی بەکارهێنەر پێویستە.</p>

        {referralCampaignId && <p className="mt-5 rounded-xl bg-purple-50 p-3 text-sm font-bold text-purple-800">لینکی شێر و خەڵات چالاکە؛ ئەگەر لەم لینکەوە بکڕیت، خەڵاتی دیاریکراوی کاڵا بۆ خاوەن لینک تۆمار دەکرێت.</p>}
        <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
          <div dir="rtl" className="text-right">
            <p className="font-bold text-shakh-orange">{selectedStoreId ? "پەڕەی تایبەتی دوکان" : "بازاڕی شاخ"}</p>
            <h1 className="mt-2 text-3xl font-black">{selectedStoreId ? selectedStoreName : storeType !== "all" ? typeLabels[storeType] : "کاڵاکان و فرۆشگاکان"}</h1>
            {selectedStoreId && <p className="mt-2 text-xs font-semibold text-slate-500">{selectedStoreId === "shakh_store" ? "دوکانی فەرمی و تایبەت بە سوپەر ئەدمین" : selectedStoreAddress || "شوێنی دوکان دیاری نەکراوە"}</p>}
          </div>
          <label className="flex w-full max-w-sm items-center gap-2 rounded-xl border bg-white px-3">
            <Search size={18} className="text-slate-400"/>
            <input aria-label="گەڕان بە ناوی کاڵا یان دوکان" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="گەڕان بە ناوی کاڵا یان دوکان..." className="w-full bg-transparent p-3 outline-none"/>
          </label>
        </div>

        {selectedStoreId && (
          <section dir="rtl" className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-100 bg-gradient-to-l from-[#fff5e9] via-white to-[#edf5fb] p-4 shadow-[0_10px_28px_rgba(8,43,88,.06)]">
            <div>
              <p className="text-xs font-black text-[#d95e12]">{selectedStoreId === "shakh_store" ? "SHAKH STORE" : "دوکانی هاوبەش"}</p>
              <h2 className="mt-1 text-lg font-black text-[#0a2d50]">{selectedStoreName}</h2>
              <p className="mt-1 text-xs font-semibold text-slate-500">{selectedStoreId === "shakh_store" ? "هەموو پۆست و کاڵاکانی دوکانی فەرمی شاخ" : selectedStoreAddress || "هەموو پۆست و کاڵاکانی ئەم دوکانە"}</p>
            </div>
            <Link href={selectedStoreBackHref} className="inline-flex items-center gap-2 rounded-xl border border-orange-200 bg-white px-4 py-2.5 text-xs font-black text-[#d95e12] transition hover:bg-orange-50">
              {selectedStoreId === "shakh_store" ? "گەڕانەوە بۆ دوکانەکان" : "گەڕانەوە بۆ دوکانەکانی ئەم بەشە"} <ArrowLeft size={14}/>
            </Link>
          </section>
        )}

        {sharedProductId && <p className="mt-5 rounded-xl border border-purple-100 bg-purple-50 p-3 text-sm font-bold text-purple-900">ئەمە لینکی تایبەتی پۆستی شێرکراوە؛ تەنها ئەم کاڵایە پیشان دەدرێت. خەڵاتی خاوەن لینک دوای گەیاندنی داواکاری زیاد دەبێت.</p>}
        {showMerchantDirectory ? (
          <section dir="rtl" className="mt-6 rounded-3xl border border-orange-100 bg-white p-4 shadow-[0_12px_30px_rgba(10,45,80,.06)] sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-black text-shakh-orange">دوکانە هاوبەشەکان</p>
                <h2 className="mt-1 text-lg font-black text-[#0a2d50]">دوکانەکانی {typeLabels[storeType]}</h2>
                <p className="mt-1 text-xs text-slate-500">دوکانێک هەڵبژێرە بۆ بینینی تەنها کاتەگۆری و پۆستە چالاکەکانی خۆی.</p>
              </div>
              <span className="text-xs font-semibold text-slate-400">{merchantDirectory.length.toLocaleString("en-US")} دوکان</span>
            </div>
            {merchantDirectory.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
                <Store size={34} className="mx-auto text-slate-300"/>
                <p className="mt-3 text-sm font-bold text-slate-600">لە ئێستادا دوکانێکی پەسەندکراو لەم بەشەدا نەدۆزرایەوە.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {merchantDirectory.map(({ merchant, productCount, coverPath }) => (
                  <Link
                    key={merchant.id}
                    href={"/shop?store=" + encodeURIComponent(merchant.id)}
                    className="group rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-sm transition hover:-translate-y-1 hover:border-shakh-orange/50 hover:shadow-md sm:p-4"
                  >
                    <span className="mx-auto grid h-20 w-20 place-items-center overflow-hidden rounded-2xl bg-gradient-to-br from-orange-50 to-blue-50 text-shakh-blue">
                      {coverPath ? (
                        <img src={createClient().storage.from("product-images").getPublicUrl(coverPath).data.publicUrl} alt={merchant.business_name} loading="lazy" className="h-full w-full object-cover"/>
                      ) : (
                        <Store size={34}/>
                      )}
                    </span>
                    <b className="mt-3 block line-clamp-2 text-sm font-black text-slate-800">{merchant.business_name}</b>
                    {merchant.address && <span className="mt-1 block line-clamp-1 text-[10px] text-slate-500">{merchant.address}</span>}
                    <span className="mt-2 inline-flex rounded-full bg-orange-50 px-2.5 py-1 text-[10px] font-black text-orange-800">{productCount.toLocaleString("en-US")} پۆستی چالاک</span>
                    <span className="mt-3 flex items-center justify-center gap-1 text-xs font-black text-shakh-blue">بینینی دوکان <ArrowLeft size={12}/></span>
                  </Link>
                ))}
              </div>
            )}
            <div className="mt-4 flex justify-end">
              <Link href="/" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50">
                گەڕانەوە بۆ دوکانەکان <ArrowLeft size={13}/>
              </Link>
            </div>
          </section>
        ) : selectedStoreId ? (
          <section dir="rtl" className="mt-6 rounded-3xl border border-orange-100 bg-white p-4 shadow-[0_12px_30px_rgba(10,45,80,.06)]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-black text-shakh-orange">
                  {selectedStoreId === "shakh_store" ? "بەشەکانی ناو شاخ ستۆر" : "پۆلێنی تایبەت بە دوکان"}
                </p>
                <h2 className="mt-1 text-lg font-black text-[#0a2d50]">
                  {selectedStoreId === "shakh_store" ? "دوکان و بەشە بەردەستەکانی شاخ ستۆر" : "کاتەگۆرییەکانی " + selectedStoreName}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {selectedStoreId === "shakh_store" && category !== "all"
                    ? "ئێستا تەنها کاتەگۆرییەکانی ئەم بەشە پیشان دەدرێن کە پۆستی چالاکیان هەیە."
                    : "تەنها ئەو بەشانە دەردەکەون کە لانیکەم یەک پۆستی پەسەندکراو و چالاکیان هەیە."}
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-400">{categories.length.toLocaleString("en-US")} بەش</span>
            </div>
            {storeCategoryTiles.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
                <Package size={32} className="mx-auto text-slate-300"/>
                <p className="mt-3 text-sm font-bold text-slate-600">
                  {selectedStoreId === "shakh_store" ? "هێشتا هیچ پۆستی چالاک لە بەشەکانی شاخ ستۆر نییە." : "هێشتا هیچ کاتەگۆرییەک لەم دوکانە پۆستی چالاکی تێدا نییە."}
                </p>
              </div>
            ) : (
              <div className="shakh-market-category-rail" aria-label="کاتەگۆرییە تایبەتەکان">
                <button
                  type="button"
                  onClick={() => { setCategory("all"); setSubcategory("all"); }}
                  aria-pressed={category === "all"}
                  className={`shakh-market-category-card ${category === "all" ? "is-active" : ""}`}
                >
                  <span className="shakh-market-category-circle"><span className="text-2xl">🛍️</span></span>
                  <span className="shakh-market-category-label">هەموو کاڵاکان</span>
                </button>
                {storeCategoryTiles.map((item) => {
                  const active = category === item.categoryId &&
                    (item.subcategoryId ? subcategory === item.subcategoryId : subcategory === "all");
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => { setCategory(item.categoryId); setSubcategory(item.subcategoryId || "all"); }}
                      aria-pressed={active}
                      className={`shakh-market-category-card ${active ? "is-active" : ""}`}
                      title={item.isParent ? `هەموو: ${item.name}` : item.parentName}
                    >
                      <span className="shakh-market-category-circle">
                        {categoryCoverImages[item.categoryKey] ? (
                          <img src={categoryCoverImages[item.categoryKey]} alt="" loading="lazy"/>
                        ) : (
                          <span className="text-2xl" aria-hidden="true">{categoryEmojis[item.categoryKey] || "🧺"}</span>
                        )}
                      </span>
                      <span className="shakh-market-category-label">{item.name}</span>
                      <span className="text-[9px] font-semibold text-slate-400">{item.isParent ? "هەموو بەشەکە" : item.parentName}</span>
                    </button>
                  );
                })}
              </div>
            )}
            <div className="mt-4 flex justify-end">
              {selectedStoreId === "shakh_store" && category !== "all" && (
                <button
                  type="button"
                  onClick={() => { setCategory("all"); setSubcategory("all"); }}
                  className="inline-flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-black text-orange-800 transition hover:bg-orange-100"
                >
                  گەڕانەوە بۆ بەشەکانی شاخ ستۆر <ArrowLeft size={13}/>
                </button>
              )}
              <Link
                href={selectedStoreBackHref}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
              >
                {selectedStoreId === "shakh_store" ? "گەڕانەوە بۆ دوکانەکان" : "گەڕانەوە بۆ دوکانەکانی ئەم بەشە"} <ArrowLeft size={13}/>
              </Link>
            </div>
          </section>
        ) : (
          <section className="mt-6 rounded-2xl bg-white p-4 shadow-soft">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-500"><SlidersHorizontal size={16}/> جۆری دوکان</div>
            <div className="mt-3 flex flex-wrap gap-2">
              {storeTypes.map((type) => (
                <button key={type.value} onClick={() => { setSelectedStoreId(type.value === "shakh_store" ? "shakh_store" : ""); setStoreType(type.value === "shakh_store" ? "all" : type.value); setCategory("all"); setSubcategory("all"); }}
                  className={`rounded-full px-4 py-2 text-sm font-bold transition ${storeType === type.value ? "bg-shakh-blue text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
                  {type.label}
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-3">
              <select aria-label="کاتەگۆری سەرەکی" value={category} onChange={(event) => { setCategory(event.target.value); setSubcategory("all"); }} className="w-full max-w-xs rounded-xl border border-slate-200 p-3 text-sm">
                <option value="all">هەموو بەشەکانی کاڵا</option>
                {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
              <select aria-label="ژێرکاتەگۆری کاڵا" value={subcategory} onChange={(event) => setSubcategory(event.target.value)} disabled={category === "all" || subcategories.length === 0} className="w-full max-w-xs rounded-xl border border-slate-200 p-3 text-sm disabled:bg-slate-50 disabled:text-slate-400">
                <option value="all">{category === "all" ? "سەرەتا کاتەگۆری هەڵبژێرە" : "هەموو ژێرکاتەگۆرییەکان"}</option>
                {subcategories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </div>
          </section>
        )}

        {message && <p role="status" className="mt-4 rounded-xl bg-blue-50 p-3 text-sm text-blue-800">{message}</p>}

        {imagePreviewProduct && (
          <div
            className="shakh-product-detail-backdrop fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6"
            role="presentation"
            onClick={(event) => { if (event.target === event.currentTarget) setImagePreviewProduct(null); }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="product-image-preview-title"
              className="shakh-product-detail-dialog"
            >
              <div className="shakh-product-detail-image">
                {imagePreviewProduct.image_path ? (
                  <img
                    src={createClient().storage.from("product-images").getPublicUrl(imagePreviewProduct.image_path).data.publicUrl}
                    alt={imagePreviewProduct.title}
                  />
                ) : (
                  <Store size={58} className="text-slate-300"/>
                )}
                <button
                  type="button"
                  onClick={() => setImagePreviewProduct(null)}
                  aria-label="داخستن"
                  className="shakh-product-detail-close"
                >
                  <span aria-hidden="true">×</span>
                </button>
              </div>
              <div className="shakh-product-detail-content" dir="rtl">
                <span className="shakh-product-detail-kicker">زانیاری تەواوی پۆست</span>
                <h2 id="product-image-preview-title" className="shakh-product-detail-title">{imagePreviewProduct.title}</h2>
                {!imagePreviewProduct.is_shakh_store && (
                  <p className="shakh-product-detail-merchant">
                    <Store size={15}/>
                    {merchants.find((merchant) => merchant.id === imagePreviewProduct.merchant_id)?.business_name || "دوکان"}
                    <span>· {typeLabels[merchants.find((merchant) => merchant.id === imagePreviewProduct.merchant_id)?.merchant_type || ""] || "فرۆشگا"}</span>
                  </p>
                )}
                {!imagePreviewProduct.is_shakh_store && merchants.find((merchant) => merchant.id === imagePreviewProduct.merchant_id)?.address && (
                  <p className="shakh-product-detail-address">
                    <MapPin size={14}/>
                    {merchants.find((merchant) => merchant.id === imagePreviewProduct.merchant_id)?.address}
                  </p>
                )}
                {imagePreviewProduct.description && (
                  <p className="shakh-product-detail-description">{imagePreviewProduct.description}</p>
                )}
                <div className="shakh-product-detail-meta">
                  <span>
                    {catalogCategories.find((item) => item.id === imagePreviewProduct.category_id)?.name || categoryLabels[imagePreviewProduct.category_key] || imagePreviewProduct.category_key}
                    {catalogSubcategories.find((item) => item.id === imagePreviewProduct.subcategory_id)?.name
                      ? " · " + catalogSubcategories.find((item) => item.id === imagePreviewProduct.subcategory_id)?.name
                      : ""}
                  </span>
                  <span>یەکە: {unitLabels[imagePreviewProduct.unit] || imagePreviewProduct.unit}</span>
                  <span className={imagePreviewProduct.stock_quantity === 0 ? "is-unavailable" : "is-available"}>
                    {imagePreviewProduct.stock_quantity === 0 ? "لە کۆگا نەماوە" : imagePreviewProduct.stock_quantity === null ? "بەردەستە" : `ماوە: ${imagePreviewProduct.stock_quantity.toLocaleString("en-US")}`}
                  </span>
                  {imagePreviewProduct.variants.length > 0 && <span>{imagePreviewProduct.variants.length} جۆری بەردەست</span>}
                  <span className="shakh-product-detail-views"><Eye size={14}/>{Number(products.find((item) => item.id === imagePreviewProduct.id)?.views_count ?? imagePreviewProduct.views_count).toLocaleString("en-US")} بینین</span>
                </div>
                {isOwnProduct(imagePreviewProduct) && (
                  <p role="alert" className="shakh-product-detail-alert">
                    ئەم پۆستە هی تۆیە؛ دەتوانیت دەستکاری و بەڕێوەبردنی بکەیت، بەڵام ناتوانیت وەک کڕیار داوای بکەیت.
                  </p>
                )}
                {imagePreviewProduct.variants.length > 0 && (
                  <p className="shakh-product-detail-variant-note">
                    ئەم کاڵایە چەند جۆرێکی هەیە؛ لە کاتی زیادکردن بۆ سەبەتە دەتوانیت جۆر و بڕی خۆت هەڵبژێریت.
                  </p>
                )}
                <div className="shakh-product-detail-buy-row" dir="ltr">
                  <button
                    type="button"
                    disabled={!identityLoaded || !merchantOwnersLoaded || isOwnProduct(imagePreviewProduct) || imagePreviewProduct.stock_quantity === 0 || Boolean(loadingVariantProductId)}
                    onClick={() => {
                      const selectedProduct = imagePreviewProduct;
                      setImagePreviewProduct(null);
                      void add(selectedProduct);
                    }}
                    className="shakh-product-detail-add"
                  >
                    <ShoppingCart size={20}/>
                    <span>
                      {isOwnProduct(imagePreviewProduct)
                        ? "پۆستی خۆتە"
                        : !identityLoaded || !merchantOwnersLoaded
                          ? "پشکنینی خاوەن دوکان..."
                          : loadingVariantProductId === imagePreviewProduct.id
                            ? "چاوەڕوان بە..."
                            : "زیادکردن بۆ سەبەتە"}
                    </span>
                  </button>
                  <div className="shakh-product-detail-price" dir="rtl">
                    <span>نرخی بەرهەم</span>
                    <b>{imagePreviewProduct.variants.length > 0 ? "لە " : ""}{(imagePreviewProduct.variants.length > 0 ? Math.min(...imagePreviewProduct.variants.map((variant) => variant.price_iqd)) : Number(imagePreviewProduct.price_iqd)).toLocaleString("en-US")} د.ع</b>
                  </div>
                </div>
              </div>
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
                disabled={!identityLoaded || !merchantOwnersLoaded || isOwnProduct(variantProduct) || !Object.values(selectedVariantQuantities).some((quantity) => quantity > 0)}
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
                {isOwnProduct(variantProduct) ? "ناتوانیت داوای کاڵای خۆت بکەیت" : "زیادکردنی جۆرە هەڵبژێردراوەکان بۆ سەبەتە"}
              </button>
            </section>
          </div>
        )}
        {!showMerchantDirectory && (loading ? (
          <div className="shakh-premium-product-grid mt-6" aria-label="بارکردنی کاڵاکان">
            {Array.from({ length: 7 }).map((_, index) => (
              <div key={index} className="shakh-premium-product-card-skeleton animate-pulse">
                <span className="shakh-premium-product-card-skeleton__image"/>
                <span className="shakh-premium-product-card-skeleton__title"/>
                <span className="shakh-premium-product-card-skeleton__line"/>
                <span className="shakh-premium-product-card-skeleton__action"/>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-8 rounded-2xl bg-white p-10 text-center text-slate-500">
            <Package size={32} className="mx-auto mb-3 text-slate-300"/>
            هیچ کاڵایەکی گونجاو لەگەڵ ئەم هەڵبژاردنە نەدۆزرایەوە.
          </div>
        ) : (
          <div className="shakh-premium-product-grid mt-6" dir="rtl">
            {filtered.map((product) => {
              const imageUrl = product.image_path
                ? createClient().storage.from("product-images").getPublicUrl(product.image_path).data.publicUrl
                : null;
              const outOfStock = product.stock_quantity === 0;
              const listedPrice = product.variants.length > 0
                ? Math.min(...product.variants.map((variant) => variant.price_iqd))
                : product.price_iqd;
              const categoryName = catalogCategories.find((item) => item.id === product.category_id)?.name || categoryLabels[product.category_key] || product.category_key;
              const subcategoryName = catalogSubcategories.find((item) => item.id === product.subcategory_id)?.name || "";
              const merchantName = product.is_shakh_store
                ? "شاخ ستۆر"
                : merchants.find((merchant) => merchant.id === product.merchant_id)?.business_name || "فرۆشیاری شاخ";

              return (
                <article key={product.id} className="shakh-premium-product-card">
                  <div className="shakh-premium-product-card__image">
                    <button
                      type="button"
                      onClick={() => {
                        registerProductView(product.id);
                        setImagePreviewProduct(product);
                      }}
                      aria-label={`بینینی وێنە و زانیاری ${product.title}`}
                      className="shakh-premium-product-card__image-preview"
                    >
                      {imageUrl ? (
                        <img src={imageUrl} alt={product.title} loading="lazy"/>
                      ) : (
                        <span className="shakh-premium-product-card__image-fallback"><Store size={34}/></span>
                      )}
                    </button>
                    <div className="shakh-premium-product-card__image-toolbar" dir="ltr">
                      <button
                        type="button"
                        onClick={() => { void add(product); }}
                        disabled={!identityLoaded || !merchantOwnersLoaded || isOwnProduct(product) || outOfStock || Boolean(loadingVariantProductId)}
                        aria-label={`زیادکردنی ${product.title} بۆ سەبەتە`}
                        title={isOwnProduct(product) ? "پۆستی خۆتە" : outOfStock ? "لە کۆگا نەماوە" : "زیادکردن بۆ سەبەتە"}
                        className="shakh-premium-product-card__toolbar-cart"
                      >
                        <ShoppingCart size={19}/>
                      </button>
                      <button
                        type="button"
                        onClick={() => shareProduct(product)}
                        aria-label={`شێرکردنی ${product.title}`}
                        title="پیشاندانی ئەپەکانی شێرکردن"
                        className="shakh-premium-product-card__toolbar-share"
                      >
                        <Share2 size={16}/>
                        <span>{Number(shareCounts[product.id] || 0).toLocaleString("en-US")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyProductPostLink(product)}
                        aria-label={`کۆپی کردنی لینکی ${product.title}`}
                        title="کۆپی کردنی لینکی ئەم پۆستە"
                        className="shakh-premium-product-card__toolbar-share"
                      >
                        <Copy size={15}/>
                      </button>
                      <span className="shakh-premium-product-card__toolbar-views" aria-label={`${Number(product.views_count || 0).toLocaleString("en-US")} بینین`}>
                        <Eye size={16}/>
                        <span>{Number(product.views_count || 0).toLocaleString("en-US")}</span>
                      </span>
                    </div>
                    <span className="shakh-premium-product-card__source">{product.is_shakh_store ? "SHAKH STORE" : "فرۆشگای شاخ"}</span>
                    {(outOfStock || isOwnProduct(product)) && (
                      <span className={`shakh-premium-product-card__status ${outOfStock ? "is-out" : "is-own"}`}>
                        {outOfStock ? "لە کۆگا نەماوە" : "پۆستی خۆتە"}
                      </span>
                    )}
                  </div>
                  <div className="shakh-premium-product-card__body">
                    <div className="shakh-premium-product-card__merchant"><Store size={13}/>{merchantName}</div>
                    <button
                      type="button"
                      onClick={() => {
                        registerProductView(product.id);
                        setImagePreviewProduct(product);
                      }}
                      className="shakh-premium-product-card__title-button"
                    >
                      {product.title}
                    </button>
                    <span className="shakh-premium-product-card__category">{categoryName}{subcategoryName ? " · " + subcategoryName : ""}</span>
                    <div className="shakh-premium-product-card__footer">
                      <button
                        type="button"
                        onClick={() => {
                          registerProductView(product.id);
                          setImagePreviewProduct(product);
                        }}
                        className="shakh-premium-product-card__details"
                      >
                        <span>زانیاری زیاتر ببینە</span>
                        <ArrowLeft size={16}/>
                      </button>
                      <div className="shakh-premium-product-card__price-box">
                        {product.variants.length > 0 && <span className="shakh-premium-product-card__variant">چەند هەڵبژاردەیەک</span>}
                        <span className="shakh-premium-product-card__price">{product.variants.length > 0 ? "لە " : ""}{listedPrice.toLocaleString("en-US")} د.ع</span>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ))}
      </div>
    </main>
  );
}
