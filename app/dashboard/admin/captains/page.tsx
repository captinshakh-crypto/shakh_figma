"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useShakhLanguage } from "@/lib/i18n";
import type { Enums } from "@/lib/supabase/database.types";
import { MapPin, Phone, Package, RefreshCw } from "lucide-react";

type Order = {
  id: string;
  status: string;
  merchant_id: string | null;
  placed_at: string;
  delivery_address: string | null;
  delivery_phone: string | null;
  delivery_notes: string | null;
  subtotal_iqd: number;
  delivery_fee_iqd: number;
};

type Captain = {
  user_id: string;
  captain_type: Enums<"captain_type">;
  merchant_id: string | null;
  merchant_ids: string[];
  full_name: string | null;
  email: string | null;
};
type Merchant = { id: string; business_name: string; approval_status: string };

type Item = { id: string; order_id: string; product_title_snapshot: string; quantity: number };

export default function CaptainsPage() {
  const { t, direction, locale } = useShakhLanguage();
  const captainTypeLabel = (captain: Captain) => captain.captain_type === "shakh" ? t("adminCaptains.shakhCaptain") : `${t("adminCaptains.privateCaptain")} · ${captain.merchant_ids.length} ${t("adminCaptains.storeCount")}`;
  const [orders, setOrders] = useState<Order[]>([]);
  const [captains, setCaptains] = useState<Captain[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [merchantNames, setMerchantNames] = useState<Record<string, string>>({});
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [captainStoreDrafts, setCaptainStoreDrafts] = useState<Record<string, string[]>>({});
  const [storeSavingId, setStoreSavingId] = useState("");
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { window.location.href = "/login"; return; }
    const { data: admin, error: adminError } = await supabase.from("profiles").select("role").eq("id", user.id).single();
    if (adminError) throw adminError;
    if (admin?.role !== "super_admin") { window.location.href = "/dashboard"; return; }

    const [orderResult, captainResult, assignmentResult, merchantResult] = await Promise.all([
      supabase.from("orders")
        .select("id,status,merchant_id,placed_at,delivery_address,delivery_phone,delivery_notes,subtotal_iqd,delivery_fee_iqd")
        .eq("status", "ready_for_pickup").order("placed_at"),
      supabase.from("captain_profiles")
        .select("user_id,captain_type,merchant_id").eq("is_active", true),
      supabase.from("captain_merchant_assignments")
        .select("captain_user_id,merchant_id"),
      supabase.from("merchant_profiles")
        .select("id,business_name,approval_status").order("business_name"),
    ]);
    if (orderResult.error) throw orderResult.error;
    if (captainResult.error) throw captainResult.error;
    if (assignmentResult.error) throw assignmentResult.error;
    if (merchantResult.error) throw merchantResult.error;

    const userIds = [...new Set((captainResult.data || []).map((captain) => captain.user_id))];
    const profileResult = userIds.length
      ? await supabase.from("profiles").select("id,full_name,email").in("id", userIds).eq("role", "captain").eq("is_active", true)
      : { data: [], error: null };
    if (profileResult.error) throw profileResult.error;
    const profileMap = Object.fromEntries((profileResult.data || []).map((profile) => [profile.id, profile]));
    const assignmentMap = new Map<string, string[]>();
    for (const assignment of assignmentResult.data || []) {
      const current = assignmentMap.get(assignment.captain_user_id) || [];
      current.push(assignment.merchant_id);
      assignmentMap.set(assignment.captain_user_id, current);
    }
    const activeCaptains: Captain[] = (captainResult.data || [])
      .filter((captain) => !!profileMap[captain.user_id])
      .map((captain) => ({
        ...captain,
        ...profileMap[captain.user_id],
        merchant_ids: assignmentMap.get(captain.user_id)
          || (captain.merchant_id ? [captain.merchant_id] : []),
      }));
    setCaptains(activeCaptains);
    setCaptainStoreDrafts((current) => {
      const next = { ...current };
      for (const captain of activeCaptains) {
        if (captain.captain_type === "merchant" && !Object.prototype.hasOwnProperty.call(next, captain.user_id)) {
          next[captain.user_id] = [...captain.merchant_ids];
        }
      }
      return next;
    });

    const merchantRows = (merchantResult.data || []) as Merchant[];
    setMerchants(merchantRows.filter((merchant) => merchant.approval_status === "approved"));
    setMerchantNames(Object.fromEntries(merchantRows.map((merchant) => [merchant.id, merchant.business_name])));

    const rows = orderResult.data || [];
    setOrders(rows);
    const ids = rows.map((order) => order.id);
    const itemResult = ids.length
      ? await supabase.from("order_items").select("id,order_id,product_title_snapshot,quantity").in("order_id", ids)
      : { data: [], error: null };
    if (itemResult.error) throw itemResult.error;
    setItems(itemResult.data || []);
  }, [t]);

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    void load().catch(() => { if (active) setMessage(t("adminCaptains.loadError")); });
    const channel = supabase.channel("shakh-admin-dispatch")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => {
        if (active) void load().catch(() => setMessage(t("adminCaptains.refreshError")));
      })
      .subscribe();
    return () => { active = false; void supabase.removeChannel(channel); };
  }, [load]);

  async function assign(orderId: string, captainId: string) {
    if (!captainId) return;
    setBusyId(orderId);
    const { error } = await createClient().rpc("admin_assign_captain", {
      p_order_id: orderId,
      p_captain_user_id: captainId,
    });
    setBusyId("");
    setMessage(error?.message || t("adminCaptains.assigned"));
    if (!error) await load();
  }

  async function saveCaptainStores(captainId: string) {
    const merchantIds = [...new Set(captainStoreDrafts[captainId] || [])];
    if (!merchantIds.length) {
      setMessage(t("adminCaptains.chooseMerchant"));
      return;
    }
    setStoreSavingId(captainId);
    setMessage("");
    try {
      const { error } = await createClient().rpc("admin_update_captain_stores", {
        p_captain_user_id: captainId,
        p_merchant_ids: merchantIds,
      });
      if (error) throw error;
      setMessage(t("adminCaptains.storesSaved"));
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("adminCaptains.storesSaveError"));
    } finally {
      setStoreSavingId("");
    }
  }

  function toggleCaptainStore(captainId: string, merchantId: string, checked: boolean) {
    setCaptainStoreDrafts((current) => {
      const selected = new Set(current[captainId] || []);
      if (checked) selected.add(merchantId);
      else selected.delete(merchantId);
      return { ...current, [captainId]: [...selected] };
    });
  }

  return (
    <main dir={direction} className="shakh-route-admin-captains min-h-screen px-4 py-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/dashboard/admin" className="font-bold text-shakh-blue">← {t("adminCaptains.back")}</Link>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
          <div><h1 className="text-3xl font-black">{t("adminCaptains.title")}</h1><p className="mt-2 text-sm text-slate-500">{t("adminCaptains.subtitle")}</p></div>
          <button onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2 text-sm font-bold"><RefreshCw size={15}/> {t("adminCaptains.refresh")}</button>
        </div>
        {message && <p role="status" className="mt-4 rounded-xl bg-blue-50 p-3 text-sm text-blue-800">{message}</p>}

        {captains.some((captain) => captain.captain_type === "merchant") && (
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black">{t("adminCaptains.assignStoresTitle")}</h2>
                <p className="mt-1 text-sm text-slate-500">{t("adminCaptains.assignStoresDescription")}</p>
              </div>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">{captains.filter((captain) => captain.captain_type === "merchant").length} {t("adminCaptains.privateCount")}</span>
            </div>
            {merchants.length === 0 ? (
              <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{t("adminCaptains.noApprovedStores")}</p>
            ) : (
              <div className="mt-4 grid gap-3 lg:grid-cols-2">
                {captains.filter((captain) => captain.captain_type === "merchant").map((captain) => {
                  const selected = captainStoreDrafts[captain.user_id] || [];
                  return (
                    <article key={captain.user_id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <b className="block truncate text-sm">{captain.full_name || captain.email || captain.user_id}</b>
                          <span className="mt-1 block text-xs text-slate-500">{selected.length} {t("adminCaptains.selectedStores")}</span>
                        </div>
                        <button
                          type="button"
                          disabled={storeSavingId === captain.user_id || selected.length === 0}
                          onClick={() => void saveCaptainStores(captain.user_id)}
                          className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {storeSavingId === captain.user_id ? t("adminCaptains.saving") : t("adminCaptains.saveStores")}
                        </button>
                      </div>
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {merchants.map((merchant) => (
                          <label key={merchant.id} className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                            <input
                              type="checkbox"
                              checked={selected.includes(merchant.id)}
                              onChange={(event) => toggleCaptainStore(captain.user_id, merchant.id, event.target.checked)}
                              disabled={storeSavingId === captain.user_id}
                              className="h-4 w-4 accent-emerald-600"
                            />
                            <span className="min-w-0 truncate font-semibold">{merchant.business_name}</span>
                          </label>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {orders.map((order) => {
          const eligible = captains.filter((captain) =>
            captain.captain_type === "shakh" ||
            (captain.captain_type === "merchant" && !!order.merchant_id && captain.merchant_ids.includes(order.merchant_id))
          );
          const orderItems = items.filter((item) => item.order_id === order.id);
          return (
            <article key={order.id} className="mt-5 overflow-hidden rounded-2xl bg-white shadow-soft">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b p-5">
                <div><p className="text-xs text-slate-400">{t("adminCaptains.order")}</p><b className="font-mono">{order.id.slice(0, 8).toUpperCase()}</b></div>
                <span className="rounded-full bg-orange-50 px-3 py-1 text-sm font-bold text-orange-700">{t("adminCaptains.readyForPickup")}</span>
              </div>
              <div className="grid gap-4 p-5 md:grid-cols-[1fr_280px]">
                <div>
                  <p className="text-sm font-bold">{order.merchant_id ? merchantNames[order.merchant_id] || t("adminCaptains.partnerStore") : t("adminCaptains.shakhStore")}</p>
                  <p className="mt-1 text-xs text-slate-400">{new Date(order.placed_at).toLocaleString(locale === "ckb" ? "ckb-IQ" : locale === "ar" ? "ar-IQ" : "en-US")}</p>
                  <div className="mt-3 rounded-xl bg-slate-50 p-4">
                    <p className="flex items-start gap-2 text-sm"><MapPin size={16} className="mt-0.5 shrink-0 text-shakh-orange"/>{order.delivery_address || t("adminCaptains.deliveryAddress")}</p>
                    {order.delivery_phone && <p className="mt-2 flex items-center gap-2 text-sm"><Phone size={15} className="text-shakh-blue"/><a href={`tel:${order.delivery_phone}`} dir="ltr">{order.delivery_phone}</a></p>}
                    {order.delivery_notes && <p className="mt-2 text-sm text-slate-600">{t("adminCaptains.customerNote")} {order.delivery_notes}</p>}
                  </div>
                  <p className="mt-4 flex items-center gap-2 text-sm font-black"><Package size={16}/> {t("adminCaptains.products")}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {orderItems.map((item) => <span key={item.id} className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs">{item.product_title_snapshot} × {item.quantity}</span>)}
                  </div>
                  <p className="mt-4 text-sm text-slate-500">{t("adminCaptains.productsTotal")} {order.subtotal_iqd.toLocaleString("en-US")} د.ع · {t("adminCaptains.deliveryFee")} {order.delivery_fee_iqd.toLocaleString("en-US")} د.ع</p>
                </div>
                <aside className="rounded-xl bg-shakh-mist p-4">
                  <p className="font-black">{t("adminCaptains.chooseCaptain")}</p>
                  <select disabled={busyId === order.id || eligible.length === 0} defaultValue="" onChange={(event) => void assign(order.id, event.target.value)} className="mt-3 w-full rounded-xl border bg-white p-3 text-sm">
                    <option value="">{t("adminCaptains.selectCaptain")}</option>
                    {eligible.map((captain) => (
                      <option key={captain.user_id} value={captain.user_id}>
                        {captain.full_name || captain.email || captain.user_id} — {captainTypeLabel(captain)}
                      </option>
                    ))}
                  </select>
                  {busyId === order.id && <p className="mt-2 text-xs text-slate-500">{t("adminCaptains.assigning")}</p>}
                  {eligible.length === 0 && <p className="mt-2 text-sm text-amber-700">{t("adminCaptains.noEligible")}</p>}
                </aside>
              </div>
            </article>
          );
        })}
        {orders.length === 0 && <p className="mt-6 rounded-2xl bg-white p-9 text-center text-slate-500">{t("adminCaptains.noOrders")}</p>}
      </div>
    </main>
  );
}
