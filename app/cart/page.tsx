"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import ShakhBrand from "@/components/shakh-brand";
import { useShakhLanguage } from "@/lib/i18n";
import { CheckCircle2, LocateFixed, MapPin } from "lucide-react";

type CartItem = {
  product_id: string;
  title: string;
  price_iqd: number;
  merchant_id: string | null;
  quantity: number;
  unit?: string;
  stock_quantity?: number | null;
  shared_stock_quantity?: number | null;
  variant_id?: string;
  variant_label?: string;
  variant_image_path?: string | null;
  is_shakh_store?: boolean;
  referral_campaign_id?: string | null;
};

type ProductSnapshot = {
  id: string;
  title: string;
  price_iqd: number;
  merchant_id: string | null;
  unit: string;
  stock_quantity: number | null;
  is_available: boolean;
  is_shakh_store: boolean;
};

type VariantSnapshot = {
  id: string;
  product_id: string;
  variant_label: string;
  image_path: string | null;
  price_iqd: number;
  stock_quantity: number | null;
  is_active: boolean;
};

type ZoneBoundary = { type: "Polygon"; coordinates: [number, number][][] };
type Zone = {
  id: string; name: string; merchant_id: string | null; delivery_fee_iqd: number; boundary_geojson: ZoneBoundary | null;
  zone_type: "polygon" | "circle"; circle_center_latitude: number | null; circle_center_longitude: number | null;
  circle_outer_radius_m: number | null; circle_inner_radius_m: number; circle_ring_order: number | null;
};
function pointInsidePolygon(boundary: ZoneBoundary, latitude: number, longitude: number) {
  const ring=boundary.coordinates?.[0]; if(!ring||ring.length<4)return false; let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [xi,yi]=ring[i]; const [xj,yj]=ring[j];
    const cross=(longitude-xi)*(yj-yi)-(latitude-yi)*(xj-xi);
    if(Math.abs(cross)<1e-10&&longitude>=Math.min(xi,xj)&&longitude<=Math.max(xi,xj)&&latitude>=Math.min(yi,yj)&&latitude<=Math.max(yi,yj))return true;
    const crosses=(yi>latitude)!==(yj>latitude)&&longitude<((xj-xi)*(latitude-yi))/(yj-yi)+xi;
    if(crosses)inside=!inside;
  }
  return inside;
}
function zoneContainsPoint(zone: Zone, latitude: number, longitude: number) {
  if(zone.zone_type==="circle"){
    if(zone.circle_center_latitude===null||zone.circle_center_longitude===null||zone.circle_outer_radius_m===null)return false;
    const rad=(value:number)=>(value*Math.PI)/180;
    const lat1=rad(zone.circle_center_latitude),lat2=rad(latitude);
    const dLat=rad(latitude-zone.circle_center_latitude),dLon=rad(longitude-zone.circle_center_longitude);
    const a=Math.sin(dLat/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin(dLon/2)**2;
    const distance=2*6371008.8*Math.asin(Math.min(1,Math.sqrt(Math.max(0,a))));
    return distance>=zone.circle_inner_radius_m&&distance<=zone.circle_outer_radius_m;
  }
  return zone.boundary_geojson?pointInsidePolygon(zone.boundary_geojson,latitude,longitude):false;
}

export default function CartPage() {
  const { t, direction } = useShakhLanguage();
  const unitLabels: Record<string, string> = {
    piece: t("cart.unit.piece"), kg: t("cart.unit.kg"), g: t("cart.unit.g"), liter: t("cart.unit.liter"),
    pack: t("cart.unit.pack"), box: t("cart.unit.box"), portion: t("cart.unit.portion"), plate: t("cart.unit.plate"),
    cup: t("cart.unit.cup"), bottle: t("cart.unit.bottle"), bunch: t("cart.unit.bunch"),
  };
  const roleLabels: Record<string, string> = {
    customer: t("cart.role.customer"), supermarket: t("cart.role.supermarket"), restaurant: t("cart.role.restaurant"),
    butcher_poultry: t("cart.role.butcher"), grocery: t("cart.role.grocery"), captain: t("cart.role.captain"),
    super_admin: t("cart.role.admin"),
  };
  const [items, setItems] = useState<CartItem[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [merchantNames, setMerchantNames] = useState<Record<string, string>>({});
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryPhone, setDeliveryPhone] = useState("");
  const [deliveryNotes, setDeliveryNotes] = useState("");
  const [deliveryCoordinates, setDeliveryCoordinates] = useState<{ latitude: number; longitude: number; accuracy: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [cartVerified, setCartVerified] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [accountRole, setAccountRole] = useState<string | null>(null);
  const [accountRoleLoaded, setAccountRoleLoaded] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      const supabase = createClient();
      let saved: CartItem[] = [];
      try {
        saved = JSON.parse(localStorage.getItem("shakh-cart") || "[]") as CartItem[];
        if (!Array.isArray(saved)) saved = [];
      } catch { saved = []; }

      if (saved.length > 0) {
        const ids = [...new Set(saved.map((item) => item.product_id))];
        const { data, error } = await supabase.from("products")
          .select("id,title,price_iqd,merchant_id,unit,stock_quantity,is_available,is_shakh_store")
          .in("id", ids);
        const variantIds = [...new Set(saved.map((item) => item.variant_id).filter((id): id is string => !!id))];
        const variantResult = variantIds.length
          ? await supabase.from("product_variants")
              .select("id,product_id,variant_label,image_path,price_iqd,stock_quantity,is_active")
              .in("id", variantIds)
          : { data: [], error: null };

        if (!active) return;
        if (error || variantResult.error) {
          setItems(saved);
          setMessage(t("cart.errorRefresh"));
          setCartVerified(false);
        } else {
          const productMap: Record<string, ProductSnapshot> = Object.fromEntries(
            (data || []).map((product) => [product.id, product as ProductSnapshot])
          );
          const variantMap: Record<string, VariantSnapshot> = Object.fromEntries(
            ((variantResult.data || []) as VariantSnapshot[]).map((variant) => [variant.id, variant])
          );
          let removed = 0;
          let adjusted = false;
          const remainingSharedStockByProduct = new Map<string, number>();
          const remainingVariantStockById = new Map<string, number>();
          const refreshed = saved.flatMap((item) => {
            const product = productMap[item.product_id];
            if (!product || !product.is_available || product.stock_quantity === 0) {
              removed += 1;
              return [];
            }
            const variant = item.variant_id ? variantMap[item.variant_id] : null;
            if (item.variant_id && (!variant || !variant.is_active || variant.product_id !== product.id)) {
              removed += 1;
              return [];
            }
            const currentPrice = variant?.price_iqd ?? product.price_iqd;
            const currentUnit = product.unit;
            const sharedStock = variant ? product.stock_quantity : null;
            const currentStock = product.stock_quantity ?? variant?.stock_quantity ?? null;
            let quantity = item.quantity;

            if (sharedStock !== null && sharedStock !== undefined) {
              const remaining = remainingSharedStockByProduct.has(product.id)
                ? remainingSharedStockByProduct.get(product.id) || 0
                : sharedStock;
              quantity = Math.min(quantity, remaining);
              remainingSharedStockByProduct.set(product.id, Math.max(0, remaining - quantity));
            } else if (variant?.stock_quantity !== null && variant?.stock_quantity !== undefined) {
              const remaining = remainingVariantStockById.has(variant.id)
                ? remainingVariantStockById.get(variant.id) || 0
                : variant.stock_quantity;
              quantity = Math.min(quantity, remaining);
              remainingVariantStockById.set(variant.id, Math.max(0, remaining - quantity));
            }

            if (quantity <= 0) { removed += 1; return []; }
            if (quantity !== item.quantity || currentPrice !== item.price_iqd ||
                currentStock !== item.stock_quantity || sharedStock !== item.shared_stock_quantity) adjusted = true;
            return [{
              ...item,
              title: product.title,
              price_iqd: currentPrice,
              merchant_id: product.merchant_id,
              unit: currentUnit,
              stock_quantity: currentStock,
              shared_stock_quantity: sharedStock,
              is_shakh_store: product.is_shakh_store,
              ...(variant ? {
                variant_label: variant.variant_label,
                variant_image_path: variant.image_path,
              } : {}),
              quantity,
            }];
          });
          setItems(refreshed);
          localStorage.setItem("shakh-cart", JSON.stringify(refreshed));
          const merchantIds = [...new Set(refreshed.map((item) => item.merchant_id).filter((id): id is string => !!id))];
          if (merchantIds.length > 0) {
            const { data: merchantRows } = await supabase.from("merchant_profiles")
              .select("id,business_name").in("id", merchantIds);
            if (active) setMerchantNames(Object.fromEntries((merchantRows || []).map((merchant) => [merchant.id, merchant.business_name])));
          }
          if (removed > 0 || adjusted) setMessage(t("cart.updated"));
          setCartVerified(true);
        }
      } else {
        setCartVerified(true);
      }

      const [{ data: { user } }, zoneResult] = await Promise.all([
        supabase.auth.getUser(),
        supabase.from("service_zones").select("id,name,merchant_id,delivery_fee_iqd,boundary_geojson,zone_type,circle_center_latitude,circle_center_longitude,circle_outer_radius_m,circle_ring_order").eq("is_active", true).order("name"),
      ]);
      if (!active) return;
      setIsAuthenticated(Boolean(user));
      if (user) {
        const { data: profile } = await supabase.from("profiles")
          .select("phone,role,is_active").eq("id", user.id).maybeSingle();
        if (!active) return;
        if (profile?.is_active) {
          setAccountRole(profile.role);
          if (profile.phone) setDeliveryPhone(profile.phone);
        } else {
          setAccountRole(null);
        }
      } else {
        setAccountRole(null);
      }
      setAccountRoleLoaded(true);
      const zoneRows = (zoneResult.data || []) as unknown as Omit<Zone, "circle_inner_radius_m">[];
      const circleRows = zoneRows.filter((item) => item.zone_type === "circle");
      const zoneRowsWithInner = zoneRows.map((item) => ({
        ...item,
        circle_inner_radius_m: item.zone_type === "circle"
          ? circleRows.filter((previous)=>
              previous.merchant_id === item.merchant_id &&
              (previous.circle_ring_order||0)<(item.circle_ring_order||0)
            ).reduce((max,previous)=>Math.max(max,previous.circle_outer_radius_m||0),0)
          : 0,
      })) as Zone[];
      const orderedZones = [
        ...zoneRowsWithInner.filter((item)=>item.zone_type==="circle").sort((a,b)=>(a.circle_ring_order||0)-(b.circle_ring_order||0)),
        ...zoneRowsWithInner.filter((item)=>item.zone_type!=="circle").sort((a,b)=>a.name.localeCompare(b.name)),
      ];
      setZones(orderedZones);
      if (zoneResult.error) {
        setMessage(t("cart.zoneLoadError"));
      }
      const savedKey = localStorage.getItem("shakh-checkout-key");
      if (savedKey) setIdempotencyKey(savedKey);
    }
    void load().catch(() => {
      if (active) { setMessage(t("cart.loadError")); setCartVerified(false); }
    });
    return () => { active = false; };
  }, []);

  const storeIds = Array.from(new Set(items.map((item) =>
    item.is_shakh_store || item.merchant_id === null ? "shakh_store" : item.merchant_id
  )));
  const storeGroups = storeIds.map((storeId) => {
    const groupItems = items.filter((item) =>
      (item.is_shakh_store || item.merchant_id === null ? "shakh_store" : item.merchant_id) === storeId
    );
    const merchantId = storeId === "shakh_store" ? null : storeId;
    return {
      storeId,
      merchantId,
      storeName: storeId === "shakh_store" ? t("cart.storeShakh") : merchantNames[storeId] || t("cart.storePartner"),
      items: groupItems,
      subtotal: groupItems.reduce((sum, item) => sum + item.price_iqd * item.quantity, 0),
    };
  });
  const subtotal = items.reduce((total, item) => total + item.price_iqd * item.quantity, 0);
  const referralIds = [...new Set(items.map((item) => item.referral_campaign_id).filter((id): id is string => !!id))];
  const referralCampaignId = referralIds.length === 1 ? referralIds[0] : null;
  const mixedReferrals = referralIds.length > 1;
  function zonesForGroup(group: (typeof storeGroups)[number]) {
    const ownZones = zones.filter((item) => item.merchant_id === group.merchantId);
    if (group.merchantId && ownZones.length > 0) return ownZones;
    return zones.filter((item) => item.merchant_id === null);
  }

  function zoneForGroupAtLocation(
    group: (typeof storeGroups)[number],
    coordinates: { latitude: number; longitude: number } | null
  ) {
    if (!coordinates) return null;
    return zonesForGroup(group).find((zone) =>
      zoneContainsPoint(zone, coordinates.latitude, coordinates.longitude)
    ) || null;
  }

  function selectedZoneForGroup(group: (typeof storeGroups)[number]) {
    return zoneForGroupAtLocation(group, deliveryCoordinates);
  }

  const allGroupsCovered = storeGroups.length > 0 && storeGroups.every((group) => !!selectedZoneForGroup(group));
  const deliveryFee = allGroupsCovered
    ? storeGroups.reduce((sum, group) => sum + (selectedZoneForGroup(group)?.delivery_fee_iqd || 0), 0)
    : null;
  const total = subtotal + (deliveryFee ?? 0);
  const checkoutRoleAllowed = accountRole === "customer" || accountRole === "super_admin";
  const checkoutRoleBlocked = isAuthenticated === true && accountRoleLoaded && !checkoutRoleAllowed;

  function persist(next: CartItem[]) {
    setItems(next);
    localStorage.setItem("shakh-cart", JSON.stringify(next));
    window.dispatchEvent(new Event("shakh:cart-updated"));
  }

  function changeQuantity(item: CartItem, direction: -1 | 1) {
    const step = item.unit === "kg" ? 0.5 : 1;
    const nextQuantity = Math.max(0, Math.round((item.quantity + direction * step) * 1000) / 1000);
    update(item.product_id, item.variant_id, nextQuantity);
  }

  function hasSharedStock(item: CartItem) {
    return item.shared_stock_quantity !== undefined
      ? item.shared_stock_quantity !== null
      : item.stock_quantity !== null && item.stock_quantity !== undefined;
  }

  function stockLimitForItem(item: CartItem) {
    return item.shared_stock_quantity === undefined
      ? item.stock_quantity
      : item.shared_stock_quantity ?? item.stock_quantity;
  }

  function canIncreaseItem(item: CartItem) {
    const step = item.unit === "kg" ? 0.5 : 1;
    const shared = hasSharedStock(item);
    const competingQuantity = shared
      ? items.filter((value) =>
          value.product_id === item.product_id &&
          (value.variant_id || "") !== (item.variant_id || "")
        ).reduce((total, value) => total + value.quantity, 0)
      : 0;
    const stockLimit = stockLimitForItem(item);
    return stockLimit === null || stockLimit === undefined ||
      competingQuantity + item.quantity + step <= stockLimit;
  }

  function update(id: string, variantId: string | undefined, quantity: number) {
    const item = items.find((value) => value.product_id === id && (value.variant_id || "") === (variantId || ""));
    if (!item) return;
    const shared = hasSharedStock(item);
    const otherVariantQuantity = shared
      ? items.filter((value) => value.product_id === id && (value.variant_id || "") !== (variantId || ""))
          .reduce((total, value) => total + value.quantity, 0)
      : 0;
    const stockLimit = stockLimitForItem(item);
    if (quantity > 0 && stockLimit !== null && stockLimit !== undefined && otherVariantQuantity + quantity > stockLimit) {
      setMessage(shared
        ? t("cart.sharedStock")
        : t("cart.variantStock"));
      return;
    }
    const next = items.map((value) => value.product_id === id && (value.variant_id || "") === (variantId || "")
      ? { ...value, quantity }
      : value).filter((value) => value.quantity > 0);
    persist(next);
  }

  function captureDeliveryLocation() {
    if (!navigator.geolocation) {
      setMessage(t("cart.gpsUnsupported"));
      return;
    }
    setLocating(true);
    setMessage("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coordinates={latitude:position.coords.latitude,longitude:position.coords.longitude,accuracy:position.coords.accuracy};
        setDeliveryCoordinates(coordinates); setLocating(false);
        const matches = storeGroups.map((group) => ({
          group,
          zone: zoneForGroupAtLocation(group, coordinates),
        }));
        const invalidMatch = matches.find((match) => !match.zone);
        if (invalidMatch) {
          const available = zonesForGroup(invalidMatch.group);
          setMessage(available.length === 0
            ? `بۆ ${invalidMatch.group.storeName} زۆنی گەیاندنی چالاک نییە.`
            : `ببورە، گەیاندن بۆ شوێنی دیاریکراوت لە ${invalidMatch.group.storeName} بەردەست نییە.`);
        } else {
          const fee = matches.reduce((sum, match) => sum + (match.zone?.delivery_fee_iqd || 0), 0);
          setMessage(`{t("cart.feeHere")}: ${fee.toLocaleString("en-US")} د.ع`);
        }
      },
      (error) => {
        setLocating(false);
        setMessage(error.code === error.PERMISSION_DENIED
          ? t("cart.gpsDenied")
          : t("cart.gpsError"));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  async function checkout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isAuthenticated === null || !accountRoleLoaded) {
      setMessage(t("cart.checkAccount"));
      return;
    }
    if (isAuthenticated === true && !checkoutRoleAllowed) {
      setMessage(accountRole
        ? `ئەم هەژمارە بە ڕۆڵی «${roleLabels[accountRole] || accountRole}» تۆمارکراوە. ${t("cart.blockedBody")}`
        : t("cart.customerAccountMissing"));
      return;
    }
    if (!items.length || !cartVerified || (deliveryCoordinates !== null && !allGroupsCovered)) return;
    if (storeGroups.length > 2) { setMessage(t("cart.maxStores")); return; }
    if (mixedReferrals) { setMessage(t("cart.mixedRewards")); return; }
    if (deliveryAddress.trim().length < 8) { setMessage(t("cart.enterAddress")); return; }
    if (deliveryPhone.replace(/\D/g, "").length < 7) { setMessage(t("cart.enterPhone")); return; }
    if (!deliveryCoordinates) {
      captureDeliveryLocation();
      if (navigator.geolocation) {
        setMessage(t("cart.allowGps"));
      }
      return;
    }
    const invalidGroup = storeGroups.find((group) => {
      const selectedZone = selectedZoneForGroup(group);
      return !selectedZone || !zoneContainsPoint(selectedZone,deliveryCoordinates.latitude,deliveryCoordinates.longitude);
    });
    if (invalidGroup) {
      const selectedZone = selectedZoneForGroup(invalidGroup);
      setMessage(selectedZone
        ? `شوێنی GPS لە دەرەوەی زۆنی گەیاندنی ${invalidGroup.storeName} ـە.`
        : `زۆنی گەیاندنی ${invalidGroup.storeName} دیاری نەکراوە.`);
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        window.location.assign("/login?next=%2Fcart&intent=checkout");
        return;
      }

      const key = idempotencyKey || localStorage.getItem("shakh-checkout-key") || crypto.randomUUID();
      setIdempotencyKey(key);
      localStorage.setItem("shakh-checkout-key", key);

      const groups = storeGroups.map((group) => ({
        merchant_id: group.merchantId,
        service_zone_id: selectedZoneForGroup(group)!.id,
        items: group.items.map((item) => ({
          product_id: item.product_id,
          ...(item.variant_id ? { variant_id: item.variant_id } : {}),
          quantity: item.quantity,
        })),
      }));
      const { data, error } = await supabase.rpc("create_multi_store_orders_with_location_v2", {
        p_groups: groups,
        p_delivery_address: deliveryAddress.trim(),
        p_delivery_phone: deliveryPhone.trim(),
        p_delivery_notes: deliveryNotes.trim(),
        p_reward_campaign_id: referralCampaignId || undefined,
        p_idempotency_key: key,
        p_delivery_latitude: deliveryCoordinates?.latitude ?? null,
        p_delivery_longitude: deliveryCoordinates?.longitude ?? null,
      });
      if (error) throw error;
      const orderIds = (data || []) as string[];
      if (orderIds.length !== storeGroups.length) throw new Error("ژمارەی ئۆردەرەکان لە وەڵامی سیستەمدا ناتەواوە.");

      localStorage.removeItem("shakh-cart");
      window.dispatchEvent(new Event("shakh:cart-updated"));
      localStorage.removeItem("shakh-checkout-key");
      setIdempotencyKey("");
      setItems([]);
      setMessage(t("cart.orderSuccess") +
        orderIds.map((orderId, index) => storeGroups[index]?.storeName + ": " + orderId).join(" · "));
    } catch (error) {
      const errorMessage = error instanceof Error
        ? error.message
        : error && typeof error === "object" && "message" in error && typeof error.message === "string"
          ? error.message
          : "";
      setMessage(/Store owners cannot order their own products/i.test(errorMessage)
        ? t("cart.ownProduct")
        : /Only customers can checkout/i.test(errorMessage)
          ? t("cart.onlyCustomer")
          : errorMessage || t("cart.submitError"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main dir={direction} className="shakh-cart-page min-h-screen px-4 py-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-5"><ShakhBrand size="sm" /></div>
        <Link href="/shop" className="font-bold text-shakh-blue">← {t("cart.back")}</Link>
        <h1 className="mt-6 text-3xl font-black">{t("cart.title")}</h1>
        {items.length === 0 ? (
          <div className="mt-6 rounded-2xl bg-white p-10 text-center">
            <p className="font-bold">{t("cart.empty")}</p>
            <Link href="/shop" className="mt-4 inline-block rounded-xl bg-shakh-orange px-5 py-3 font-bold text-white">{t("cart.browse")}</Link>
          </div>
        ) : (
          <>
            <section className="mt-6 space-y-4">
              {storeGroups.map((group) => (
                <div key={group.storeId} className="rounded-2xl bg-white p-5 shadow-soft">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                    <h2 className="font-black text-shakh-blue">{group.storeName}</h2>
                    <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-shakh-orange">{t("cart.independent")}</span>
                  </div>
                  {group.items.map((item) => (
                    <div key={`${item.product_id}:${item.variant_id || "base"}`} className="flex items-center justify-between gap-3 border-b py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        {item.variant_image_path ? <img src={createClient().storage.from("product-images").getPublicUrl(item.variant_image_path).data.publicUrl} alt={item.variant_label || item.title} className="h-14 w-14 shrink-0 rounded-xl border bg-white object-contain p-1"/> : null}
                        <div className="min-w-0">
                        <b>{item.title}</b>
                        {item.variant_label && <p className="mt-1 text-xs font-bold text-shakh-blue">{item.variant_label}</p>}
                        <p className="text-sm text-shakh-orange">{item.price_iqd.toLocaleString("en-US")} د.ع / {unitLabels[item.unit || "piece"] || item.unit}</p>
                        {item.stock_quantity !== null && item.stock_quantity !== undefined && <p className="mt-1 text-xs text-slate-500">{t("cart.stock")}: {item.stock_quantity.toLocaleString("en-US")}</p>}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button type="button" aria-label="aria-label={t("cart.decrease")}" onClick={() => changeQuantity(item, -1)} className="h-9 w-9 rounded-lg bg-slate-100">−</button>
                        <b className="min-w-16 text-center">{item.quantity.toLocaleString("en-US", { maximumFractionDigits: 3 })} {unitLabels[item.unit || "piece"] || item.unit}</b>
                        <button type="button" aria-label="aria-label={t("cart.increase")}" disabled={!canIncreaseItem(item)} onClick={() => changeQuantity(item, 1)} className="h-9 w-9 rounded-lg bg-slate-100 disabled:opacity-40">+</button>
                      </div>
                    </div>
                  ))}
                  <div className="mt-3 flex justify-between text-sm"><span>{t("cart.storeSubtotal")} {group.storeName}</span><b>{group.subtotal.toLocaleString("en-US")} د.ع</b></div>
                  <div className="mt-2 flex justify-between text-sm"><span>{t("cart.storeDelivery")}</span><b>{(selectedZoneForGroup(group)?.delivery_fee_iqd || 0).toLocaleString("en-US")} د.ع</b></div>
                </div>
              ))}
              <div className="rounded-2xl bg-white p-5 shadow-soft">
                <div className="flex justify-between text-lg font-black"><span>{t("cart.subtotal")}</span><span>{subtotal.toLocaleString("en-US")} د.ع</span></div>
                <p className="mt-2 text-xs text-slate-400">{t("cart.subtotalNote")}</p>
              </div>
            </section>

            {isAuthenticated === false && (
              <section className="mt-5 rounded-2xl border border-blue-100 bg-blue-50 p-4">
                <p className="text-sm font-bold text-blue-900">{t("cart.guestTitle")}</p>
                <p className="mt-1 text-sm leading-6 text-blue-800">{t("cart.guestText")}</p>
                <Link href="/login?next=%2Fcart&intent=checkout" className="mt-3 inline-flex min-h-11 items-center justify-center rounded-xl bg-shakh-blue px-4 py-2 text-sm font-bold text-white">{t("cart.login")}</Link>
              </section>
            )}
            <form onSubmit={checkout} className="mt-5 space-y-5">
              <section className="rounded-2xl bg-white p-5 shadow-soft">
                <h2 className="font-black">{t("cart.deliveryInfo")}</h2>
                <label className="mt-4 block text-sm font-bold">{t("cart.address")}
                  <textarea required minLength={8} maxLength={500} rows={3} value={deliveryAddress} onChange={(event) => setDeliveryAddress(event.target.value)} placeholder="{t("cart.addressPlaceholder")}" className="mt-2 w-full rounded-xl border border-slate-200 p-3"/>
                </label>
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 rounded-lg bg-orange-100 p-2 text-shakh-orange"><MapPin size={18}/></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold">{t("cart.gpsTitle")}</p>
                      <p className="mt-1 text-xs leading-6 text-slate-500">{t("cart.gpsHelp")}</p>
                      {deliveryCoordinates && <p className="mt-2 flex items-center gap-1 text-xs font-bold text-emerald-700"><CheckCircle2 size={14}/> GPS ±{Math.round(deliveryCoordinates.accuracy)} مەتر · {deliveryCoordinates.latitude.toFixed(5)}, {deliveryCoordinates.longitude.toFixed(5)}</p>}
                    </div>
                  </div>
                  {deliveryCoordinates && <iframe title="title={t("cart.mapTitle")}" className="mt-3 h-56 w-full rounded-xl border-0" loading="lazy" src={`https://www.openstreetmap.org/export/embed.html?bbox=${deliveryCoordinates.longitude-0.006},${deliveryCoordinates.latitude-0.004},${deliveryCoordinates.longitude+0.006},${deliveryCoordinates.latitude+0.004}&layer=mapnik&marker=${deliveryCoordinates.latitude},${deliveryCoordinates.longitude}`} />}
                  <button type="button" onClick={captureDeliveryLocation} disabled={locating} className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-shakh-blue px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                    <LocateFixed size={17}/>{locating ? "{t("cart.gpsLoading")}" : deliveryCoordinates ? "{t("cart.gpsRefresh")}" : "{t("cart.gpsEnable")}"}
                  </button>
                </div>
                <label className="mt-4 block text-sm font-bold">{t("cart.phone")}
                  <input required type="tel" minLength={7} maxLength={24} value={deliveryPhone} onChange={(event) => setDeliveryPhone(event.target.value)} placeholder="07xxxxxxxxx" className="mt-2 w-full rounded-xl border border-slate-200 p-3"/>
                </label>
                <label className="mt-4 block text-sm font-bold">{t("cart.notes")}
                  <textarea maxLength={500} rows={2} value={deliveryNotes} onChange={(event) => setDeliveryNotes(event.target.value)} placeholder="{t("cart.notesPlaceholder")}" className="mt-2 w-full rounded-xl border border-slate-200 p-3"/>
                </label>
              </section>

              <section className="rounded-2xl bg-white p-5 shadow-soft">
                <h2 className="font-black">{t("cart.feesTitle")}</h2>
                <p className="mt-1 text-xs leading-6 text-slate-500">{t("cart.feesHelp")}</p>
                <div className="mt-4 space-y-3">
                  {storeGroups.map((group) => {
                    const available = zonesForGroup(group);
                    const selected = selectedZoneForGroup(group);
                    const privateZonesExist = group.merchantId !== null && available.some((item) => item.merchant_id === group.merchantId);
                    return (
                      <div key={group.storeId} className="rounded-xl border border-slate-200 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <b className="text-shakh-blue">{group.storeName}</b>
                          <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${privateZonesExist ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-600"}`}>
                            {privateZonesExist ? "{t("cart.privateFee")}" : "{t("cart.publicFee")}"}
                          </span>
                        </div>
                        {!deliveryCoordinates ? (
                          <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs leading-6 text-slate-600">{t("cart.selectLocationHint")}</p>
                        ) : selected ? (
                          <div className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-emerald-50 p-3">
                            <span className="text-xs font-bold text-emerald-900">{t("cart.feeHere")}</span>
                            <b className="shrink-0 text-sm text-emerald-800">{selected.delivery_fee_iqd.toLocaleString("en-US")} د.ع</b>
                          </div>
                        ) : (
                          <p className="mt-3 rounded-lg bg-rose-50 p-3 text-xs leading-6 font-bold text-rose-800">
                            {available.length === 0 ? "{t("cart.zoneInactive")}" : "{t("cart.zoneUnavailable")}"}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="mt-4 rounded-xl bg-shakh-mist p-4">
                  <div className="flex justify-between text-sm"><span>{t("cart.subtotal")}</span><b>{subtotal.toLocaleString("en-US")} د.ع</b></div>
                  <div className="mt-2 flex justify-between text-sm"><span>{t("cart.deliveryTotal")}</span><b>{deliveryFee === null ? "{t("cart.afterLocation")}" : `${deliveryFee.toLocaleString("en-US")} د.ع`}</b></div>
                  <div className="mt-3 flex justify-between border-t pt-3 font-black"><span>{t("cart.grandTotal")}</span><span>{allGroupsCovered ? `${total.toLocaleString("en-US")} د.ع` : "{t("cart.chooseLocation")}"}</span></div>
                </div>
                {checkoutRoleBlocked && (
                  <div role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-7 text-amber-900">
                    <b className="block">{t("cart.blockedTitle")}</b>
                    {accountRole
                      ? <>ڕۆڵی هەژمارەکەت «{roleLabels[accountRole] || accountRole}» ـە. {t("cart.blockedBody")}</>
                      : <>هەژماری چالاکی کڕیار بۆ ئەم بەکارهێنەرە نەدۆزرایەوە. تکایە بە هەژماری کڕیار بچۆ ژوورەوە یان پەیوەندی بە پشتگیرییەوە بکە.</>}
                  </div>
                )}
                <button type="submit"
                  disabled={busy || locating || isAuthenticated === null || !accountRoleLoaded || checkoutRoleBlocked || (deliveryCoordinates !== null && !allGroupsCovered) || storeGroups.length > 2 || mixedReferrals || !cartVerified}
                  className="mt-4 w-full rounded-xl bg-shakh-orange px-4 py-3 font-bold text-white disabled:opacity-50">
                  {locating ? "{t("cart.gpsLoading")}" : busy ? "{t("cart.wait")}" : !cartVerified ? "{t("cart.checkingStock")}" : isAuthenticated === false ? "{t("cart.submitLogin")}" : checkoutRoleBlocked ? "{t("cart.submitRoleBlocked")}" : isAuthenticated === null ? "{t("cart.checkingAccount")}" : !deliveryCoordinates ? "{t("cart.submitGps")}" : "{t("cart.submitConfirm")}"}
                </button>
              </section>
            </form>
          </>
        )}
        {message && <p role="status" className="mt-4 rounded-xl bg-blue-50 p-4 text-sm text-blue-800">{message}</p>}
      </div>
    </main>
  );
}
