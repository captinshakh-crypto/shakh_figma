"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import OrderLiveMap from "@/components/order-live-map";
import DeliveryDestinationMap from "@/components/delivery-destination-map";
import { createClient } from "@/lib/supabase/client";
import { useShakhLanguage } from "@/lib/i18n";
import { MapPin, Phone, Package, Clock3, Wallet, CheckCircle2, RefreshCw, Navigation, NavigationOff } from "lucide-react";

type Order = {
  id: string;
  merchant_id: string | null;
  status: string;
  delivery_fee_iqd: number;
  platform_delivery_share_iqd: number;
  captain_delivery_share_iqd: number;
  placed_at: string;
  delivery_address: string | null;
  delivery_phone: string | null;
  delivery_notes: string | null;
  delivery_latitude: number | null;
  delivery_longitude: number | null;
  total_iqd: number | null;
  settled_at: string | null;
};

type Item = { id: string; order_id: string; product_title_snapshot: string; quantity: number; line_total_iqd: number; merchant_commission_per_unit_snapshot_iqd: number; merchant_commission_line_snapshot_iqd: number };
type Event = { id: string; order_id: string; to_status: string; created_at: string };
type LiveLocation = { order_id: string; latitude: number; longitude: number; accuracy_m: number | null; updated_at: string };
type RouteMapLocation = {
  order_id: string;
  order_status: string;
  shop_name: string | null;
  shop_address: string | null;
  shop_latitude: number | null;
  shop_longitude: number | null;
  customer_address: string;
  customer_latitude: number | null;
  customer_longitude: number | null;
};

const labels: Record<string, string> = {
  assigned: "داواکاری بۆ تۆ دیاریکرا",
  picked_up: "داواکاری وەرگیرا",
  delivered: "داواکاری گەیەنرا",
  accepted: "پەسەندکرا",
  preparing: "ئامادە دەکرێت",
  ready_for_pickup: "ئامادەی وەرگرتنە",
  cancelled: "هەڵوەشێنرایەوە",
};

export default function DeliveriesPage() {
  const { t, direction, locale } = useShakhLanguage();
  const statusText = (status: string) => { const key = `orders.status.${status}`; const value = t(key); return value === key ? labels[status] || status : value; };
  const [orders, setOrders] = useState<Order[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [liveLocations, setLiveLocations] = useState<Record<string, LiveLocation>>({});
  const [routeLocations, setRouteLocations] = useState<Record<string, RouteMapLocation>>({});
  const [merchantAddresses, setMerchantAddresses] = useState<Record<string, string>>({});
  const [trackingOrderId, setTrackingOrderId] = useState<string | null>(null);
  const [trackingMessage, setTrackingMessage] = useState("");
  const watchIdRef = useRef<number | null>(null);
  const trackingOrderRef = useRef<string | null>(null);
  const lastSentAtRef = useRef(0);
  const uploadInProgressRef = useRef(false);
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { window.location.href = "/login"; return; }
    const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", user.id).single();
    if (profileError) throw profileError;
    if (profile?.role !== "captain") { window.location.href = "/dashboard"; return; }

    const { data, error } = await supabase.from("orders")
      .select("id,merchant_id,status,delivery_fee_iqd,platform_delivery_share_iqd,captain_delivery_share_iqd,placed_at,delivery_address,delivery_phone,delivery_notes,delivery_latitude,delivery_longitude,total_iqd,settled_at")
      .or(`captain_user_id.eq.${user.id},and(status.eq.ready_for_pickup,captain_user_id.is.null)`)
      .order("placed_at", { ascending: false }).limit(100);
    if (error) throw error;
    const rows = (data || []) as Order[];
    setOrders(rows);
    const merchantIds = [...new Set(rows.map((row) => row.merchant_id).filter((id): id is string => !!id))];
    const ids = rows.map((row) => row.id);
    if (!ids.length) { setItems([]); setEvents([]); setLiveLocations({}); setRouteLocations({}); setLoading(false); return; }

    const [itemResult, eventResult, locationResult, merchantResult] = await Promise.all([
      supabase.from("order_items").select("id,order_id,product_title_snapshot,quantity,line_total_iqd,merchant_commission_per_unit_snapshot_iqd,merchant_commission_line_snapshot_iqd").in("order_id", ids),
      supabase.from("order_status_history").select("id,order_id,to_status,created_at").in("order_id", ids).order("created_at"),
      supabase.from("order_live_locations").select("order_id,latitude,longitude,accuracy_m,updated_at").in("order_id", ids),
      merchantIds.length ? supabase.from("merchant_profiles").select("id,address").in("id", merchantIds) : Promise.resolve({ data: [], error: null }),
    ]);
    if (itemResult.error) throw itemResult.error;
    if (eventResult.error) throw eventResult.error;
    if (locationResult.error) throw locationResult.error;
    if (merchantResult.error) throw merchantResult.error;
    const routeRequests = await Promise.all(rows
      .filter((order) => ["assigned", "picked_up"].includes(order.status))
      .map(async (order) => {
        const { data, error } = await supabase.rpc("get_order_route_map", { p_order_id: order.id });
        if (error) return null;
        const route = data?.[0] as RouteMapLocation | undefined;
        return route ? [order.id, route] as const : null;
      }));
    setRouteLocations(Object.fromEntries(routeRequests.filter(
      (entry): entry is readonly [string, RouteMapLocation] => entry !== null
    )));
    setMerchantAddresses(Object.fromEntries((merchantResult.data || []).map((merchant) => [merchant.id, merchant.address || ""])));
    setItems(itemResult.data || []);
    setEvents(eventResult.data || []);
    setLiveLocations(Object.fromEntries((locationResult.data || []).map((location) => [location.order_id, { ...location, order_id: location.order_id }])));
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    void load().catch(() => { if (active) { setMessage(t("deliveries.loadError")); setLoading(false); } });
    const channel = supabase.channel("shakh-captain-deliveries")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => {
        if (active) void load().catch(() => setMessage(t("deliveries.refreshError")));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "order_status_history" }, () => {
        if (active) void load().catch(() => setMessage(t("deliveries.historyRefreshError")));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "order_live_locations" }, () => {
        if (active) void load().catch(() => setMessage(t("deliveries.gpsRefreshError")));
      }).subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      const activeOrderId = trackingOrderRef.current;
      trackingOrderRef.current = null;
      if (activeOrderId) void supabase.rpc("clear_captain_live_location", { p_order_id: activeOrderId });
    };
  }, [load]);

  function stopLocalTracking() {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    trackingOrderRef.current = null;
    setTrackingOrderId(null);
    lastSentAtRef.current = 0;
    uploadInProgressRef.current = false;
  }

  async function startTracking(orderId: string) {
    if (!navigator.geolocation) {
      setTrackingMessage(t("deliveries.gpsUnsupported"));
      return;
    }
    const previousOrder = trackingOrderRef.current;
    if (previousOrder) {
      stopLocalTracking();
      if (previousOrder !== orderId) {
        await createClient().rpc("clear_captain_live_location", { p_order_id: previousOrder });
        setLiveLocations((current) => {
          const next = { ...current };
          delete next[previousOrder];
          return next;
        });
      }
    }
    setTrackingMessage(t("deliveries.gpsPermissionWaiting"));
    trackingOrderRef.current = orderId;
    setTrackingOrderId(orderId);
    watchIdRef.current = navigator.geolocation.watchPosition(
      async (position) => {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;
        const accuracy = position.coords.accuracy;
        const now = Date.now();
        if (now - lastSentAtRef.current < 20000 || uploadInProgressRef.current) return;
        uploadInProgressRef.current = true;
        const { error } = await createClient().rpc("update_captain_live_location", {
          p_order_id: orderId,
          p_latitude: latitude,
          p_longitude: longitude,
          p_accuracy_m: accuracy,
        });
        uploadInProgressRef.current = false;
        if (error) {
          setTrackingMessage(t("deliveries.gpsSendError") + error.message);
          return;
        }
        lastSentAtRef.current = now;
        setTrackingMessage(t("deliveries.gpsActive"));
        setLiveLocations((current) => ({
          ...current,
          [orderId]: { order_id: orderId, latitude, longitude, accuracy_m: accuracy, updated_at: new Date(now).toISOString() },
        }));
      },
      (error) => {
        const errorMessage = error.code === error.PERMISSION_DENIED
          ? t("deliveries.gpsDenied")
          : error.code === error.POSITION_UNAVAILABLE
            ? t("deliveries.gpsUnavailable")
            : t("deliveries.gpsTimeout");
        setTrackingMessage(errorMessage);
        const activeOrder = trackingOrderRef.current;
        stopLocalTracking();
        if (activeOrder) void createClient().rpc("clear_captain_live_location", { p_order_id: activeOrder });
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
  }

  async function stopTracking(orderId: string) {
    stopLocalTracking();
    const { error } = await createClient().rpc("clear_captain_live_location", { p_order_id: orderId });
    setLiveLocations((current) => {
      const next = { ...current };
      delete next[orderId];
      return next;
    });
    setTrackingMessage(error ? t("deliveries.trackingStoppedError") : t("deliveries.trackingStopped"));
  }

  async function claimDelivery(id: string) {
    setBusyId(id);
    setMessage("");
    const { error } = await createClient().rpc("claim_available_delivery", {
      p_order_id: id,
    });
    setBusyId("");
    setMessage(error?.message || t("deliveries.claimed"));
    await load();
  }

  async function updateStatus(id: string, status: string) {
    setBusyId(id);
    const { error } = await createClient().rpc("update_order_status", { p_order_id: id, p_status: status });
    if (error) {
      setMessage(error.message);
    } else if (status === "delivered") {
      if (trackingOrderRef.current === id) stopLocalTracking();
      const { error: settlementError } = await createClient().rpc("settle_delivered_order", { p_order_id: id });
      setMessage(settlementError ? t("deliveries.settlementCheck") + settlementError.message : t("deliveries.completedMessage"));
    } else {
      setMessage(t("deliveries.statusUpdated"));
    }
    setBusyId("");
    await load();
  }

  function wazeUrl(address: string | null | undefined) {
    return address?.trim() ? `https://waze.com/ul?q=${encodeURIComponent(address.trim())}&navigate=yes` : null;
  }

  async function settle(id: string) {
    setBusyId(id);
    const { error } = await createClient().rpc("settle_delivered_order", { p_order_id: id });
    setMessage(error?.message || t("deliveries.settlementSuccess"));
    setBusyId("");
    await load();
  }

  return (
    <main dir={direction} className="shakh-route-captain-deliveries min-h-screen px-4 py-8">
      <div className="mx-auto max-w-4xl">
        <Link href="/dashboard" className="font-bold text-shakh-blue">← {t("deliveries.back")}</Link>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
          <div><h1 className="text-3xl font-black">{t("deliveries.title")}</h1><p className="mt-2 text-sm text-slate-500">{t("deliveries.subtitle")}</p></div>
          <button onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2 text-sm font-bold"><RefreshCw size={15}/> {t("deliveries.refresh")}</button>
        </div>
        {message && <p role="status" className="mt-4 rounded-xl bg-blue-50 p-3 text-sm text-blue-800">{message}</p>}
        {trackingMessage && <p role="status" className="mt-3 rounded-xl bg-sky-50 p-3 text-sm text-sky-800">{trackingMessage}</p>}
        {loading ? <p className="mt-6 text-slate-500">{t("deliveries.loading")}</p> : orders.length === 0 ? (
          <div className="mt-6 rounded-2xl bg-white p-9 text-center text-slate-500">{t("deliveries.empty")}</div>
        ) : (
          <div className="mt-6 space-y-4">
            {orders.map((order) => {
              const orderItems = items.filter((item) => item.order_id === order.id);
              const orderEvents = events.filter((event) => event.order_id === order.id);
              return (
                <article key={order.id} className="overflow-hidden rounded-2xl bg-white shadow-soft">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b p-5">
                    <div><p className="text-xs text-slate-400">{t("deliveries.order")}</p><b className="font-mono">{order.id.slice(0, 8).toUpperCase()}</b></div>
                    <span className="rounded-full bg-orange-50 px-3 py-1.5 text-sm font-bold text-shakh-orange">{statusText(order.status)}</span>
                  </div>
                  <div className="grid gap-4 p-5 md:grid-cols-[1fr_220px]">
                    <div>
                      <div className="rounded-xl bg-slate-50 p-4">
                        <p className="flex items-start gap-2 text-sm"><MapPin size={17} className="mt-0.5 shrink-0 text-shakh-orange"/>{order.delivery_address || t("deliveries.addressMissing")}</p>
                        {wazeUrl(order.delivery_address) && <a href={wazeUrl(order.delivery_address)!} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-sm font-bold text-blue-700"><Navigation size={16}/> {t("deliveries.wazeCustomer")}</a>}
                        {order.merchant_id && wazeUrl(merchantAddresses[order.merchant_id]) && <a href={wazeUrl(merchantAddresses[order.merchant_id])!} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-sm font-bold text-slate-700"><Navigation size={16}/> {t("deliveries.wazeStore")}</a>}
                        {order.delivery_phone && <p className="mt-3 flex items-center gap-2 text-sm"><Phone size={16} className="text-shakh-blue"/><a href={`tel:${order.delivery_phone}`} dir="ltr" className="font-bold">{order.delivery_phone}</a></p>}
                        {order.delivery_notes && <p className="mt-3 text-sm text-slate-600">{t("deliveries.customerNote")} {order.delivery_notes}</p>}
                      </div>
                      {!["assigned", "picked_up"].includes(order.status) && (
                        order.delivery_latitude !== null && order.delivery_longitude !== null ? (
                          <div className="mt-4">
                            <DeliveryDestinationMap
                              latitude={Number(order.delivery_latitude)}
                              longitude={Number(order.delivery_longitude)}
                              address={order.delivery_address}
                            />
                          </div>
                        ) : (
                          <p className="mt-3 rounded-xl border border-dashed border-slate-300 p-3 text-xs leading-6 text-slate-500">{t("deliveries.gpsMissing")}</p>
                        )
                      )}
                      <h2 className="mt-4 flex items-center gap-2 font-black"><Package size={17}/> {t("deliveries.products")}</h2>
                      <div className="mt-2 divide-y rounded-xl border">
                        {orderItems.map((item) => <div key={item.id} className="flex justify-between gap-3 p-3 text-sm"><span>{item.product_title_snapshot} × {item.quantity}</span><div className="text-right"><b>{item.line_total_iqd.toLocaleString("en-US")} {t("currency.iqd")}</b>{item.merchant_commission_line_snapshot_iqd>0&&<p className="mt-1 text-xs text-orange-700">{t("orders.commission")} {item.merchant_commission_line_snapshot_iqd.toLocaleString("en-US")} {t("currency.iqd")}</p>}</div></div>)}
                      </div>
                      <div className="mt-4">
                        <h3 className="flex items-center gap-2 text-sm font-black"><Clock3 size={16}/> {t("deliveries.history")}</h3>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {orderEvents.map((event) => <span key={event.id} className="rounded-lg bg-slate-50 px-2 py-1 text-xs text-slate-600">{labels[event.to_status] || event.to_status} · {new Date(event.created_at).toLocaleTimeString("ckb-IQ")}</span>)}
                        </div>
                      </div>
                    </div>
                    <aside className="h-fit rounded-xl bg-shakh-mist p-4">
                      <p className="text-xs text-slate-500">{t("deliveries.fee")}</p><b className="mt-1 block text-xl">{order.delivery_fee_iqd.toLocaleString("en-US")} {t("currency.iqd")}</b>
                      <p className="mt-3 text-xs text-slate-500">{t("deliveries.captainShare")}</p><b className="mt-1 block text-lg text-shakh-blue">{order.captain_delivery_share_iqd.toLocaleString("en-US")} {t("currency.iqd")}</b>
                      <p className="mt-3 text-xs text-slate-500">{t("deliveries.shakhShare")}</p><b className="mt-1 block text-lg text-shakh-orange">{order.platform_delivery_share_iqd.toLocaleString("en-US")} {t("currency.iqd")}</b>
                      {order.status === "ready_for_pickup" && (
                        <button disabled={busyId === order.id} onClick={() => void claimDelivery(order.id)} className="mt-5 w-full rounded-xl bg-shakh-orange p-3 text-sm font-bold text-white disabled:opacity-50">
                          {busyId === order.id ? t("deliveries.wait") : t("deliveries.claim")}
                        </button>
                      )}
                      {order.status === "assigned" && <button disabled={busyId === order.id} onClick={() => void updateStatus(order.id, "picked_up")} className="mt-5 w-full rounded-xl bg-shakh-blue p-3 text-sm font-bold text-white disabled:opacity-50">{busyId === order.id ? t("deliveries.wait") : t("deliveries.pickup")}</button>}
                      {order.status === "picked_up" && <button disabled={busyId === order.id} onClick={() => void updateStatus(order.id, "delivered")} className="mt-5 w-full rounded-xl bg-green-600 p-3 text-sm font-bold text-white disabled:opacity-50">{busyId === order.id ? t("deliveries.wait") : t("deliveries.complete")}</button>}
                      {["assigned", "picked_up"].includes(order.status) && (
                        <div className="mt-4 space-y-2">
                          {trackingOrderId === order.id ? (
                            <button onClick={() => void stopTracking(order.id)} className="w-full rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-700"><NavigationOff size={16} className="mr-1 inline"/> {t("deliveries.stopTracking")}</button>
                          ) : (
                            <button onClick={() => void startTracking(order.id)} className="w-full rounded-xl bg-shakh-blue p-3 text-sm font-bold text-white"><Navigation size={16} className="mr-1 inline"/> {t("deliveries.startTracking")}</button>
                          )}
                          {(routeLocations[order.id] || liveLocations[order.id]) && (
                            <OrderLiveMap
                              latitude={liveLocations[order.id]?.latitude ?? null}
                              longitude={liveLocations[order.id]?.longitude ?? null}
                              accuracyM={liveLocations[order.id]?.accuracy_m ?? null}
                              updatedAt={liveLocations[order.id]?.updated_at ?? null}
                              pickupName={routeLocations[order.id]?.shop_name || (order.merchant_id ? t("orders.store") : "SHAKH STORE")}
                              pickupAddress={routeLocations[order.id]?.shop_address || merchantAddresses[order.merchant_id || ""] || null}
                              pickupLatitude={routeLocations[order.id]?.shop_latitude ?? null}
                              pickupLongitude={routeLocations[order.id]?.shop_longitude ?? null}
                              deliveryAddress={routeLocations[order.id]?.customer_address || order.delivery_address}
                              deliveryLatitude={routeLocations[order.id]?.customer_latitude ?? order.delivery_latitude}
                              deliveryLongitude={routeLocations[order.id]?.customer_longitude ?? order.delivery_longitude}
                              routeStage={order.status === "assigned" ? "pickup" : "delivery"}
                            />
                          )}
                          {!routeLocations[order.id] && !liveLocations[order.id] && (
                            <p className="rounded-xl border border-dashed border-slate-300 p-3 text-xs text-slate-500">{t("deliveries.noRoute")}</p>
                          )}
                        </div>
                      )}
                      {order.status === "delivered" && !order.settled_at && <button disabled={busyId === order.id} onClick={() => void settle(order.id)} className="mt-5 w-full rounded-xl bg-shakh-orange p-3 text-sm font-bold text-white disabled:opacity-50"><Wallet size={16} className="mr-1 inline"/>{busyId === order.id ? t("deliveries.wait") : t("deliveries.settle")}</button>}
                      {order.settled_at && <p className="mt-4 flex items-center gap-2 text-xs font-bold text-green-700"><CheckCircle2 size={15}/> {t("deliveries.settled")}</p>}
                    </aside>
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
