"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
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

const captainTypeLabel = (captain: Captain) =>
  captain.captain_type === "shakh"
    ? "کاپتنی شاخ"
    : `کاپتنی تایبەت · ${captain.merchant_ids.length} دوکان`;

export default function CaptainsPage() {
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
  }, []);

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    void load().catch(() => { if (active) setMessage("نەتوانرا زانیاری باربکرێت."); });
    const channel = supabase.channel("shakh-admin-dispatch")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => {
        if (active) void load().catch(() => setMessage("نوێکردنەوەی داواکاری سەرکەوتوو نەبوو."));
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
    setMessage(error?.message || "کاپتن بۆ ئەم داواکارییە دیاریکرا و ئاگادار کرا.");
    if (!error) await load();
  }

  async function saveCaptainStores(captainId: string) {
    const merchantIds = [...new Set(captainStoreDrafts[captainId] || [])];
    if (!merchantIds.length) {
      setMessage("بۆ کاپتنی تایبەت لانیکەم یەک دوکانی پەسەندکراو هەڵبژێرە.");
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
      setMessage("دوکانەکانی کاپتن بە سەرکەوتوویی نوێکرانەوە.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "نوێکردنەوەی دوکانەکانی کاپتن سەرکەوتوو نەبوو.");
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
    <main className="shakh-rebuilt-page shakh-page-dashboard-admin-captains shakh-route-admin-captains min-h-screen px-4 py-8" data-shakh-route="dashboard-admin-captains">
      <div className="mx-auto max-w-5xl">
        <Link href="/dashboard/admin" className="font-bold text-shakh-blue">← سوپەر ئەدمین</Link>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
          <div><h1 className="text-3xl font-black">کاپتن و دوکانە پەیوەستەکان</h1><p className="mt-2 text-sm text-slate-500">کاپتنی شاخ بۆ داواکارییە گشتییەکانە؛ کاپتنی تایبەت دەتوانێت بۆ چەند دوکانێکی پەسەندکراو کار بکات.</p></div>
          <button onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2 text-sm font-bold"><RefreshCw size={15}/> نوێکردنەوە</button>
        </div>
        {message && <p role="status" className="mt-4 rounded-xl bg-blue-50 p-3 text-sm text-blue-800">{message}</p>}

        {captains.some((captain) => captain.captain_type === "merchant") && (
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black">دیاریکردنی چەند دوکان بۆ کاپتن</h2>
                <p className="mt-1 text-sm text-slate-500">بۆ هەر کاپتنی تایبەت دەتوانیت یەک یان چەند دوکانی پەسەندکراو هەڵبژێریت.</p>
              </div>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">{captains.filter((captain) => captain.captain_type === "merchant").length} کاپتنی تایبەت</span>
            </div>
            {merchants.length === 0 ? (
              <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">هیچ دوکانێکی پەسەندکراو بۆ پەیوەستکردن بەردەست نییە.</p>
            ) : (
              <div className="mt-4 grid gap-3 lg:grid-cols-2">
                {captains.filter((captain) => captain.captain_type === "merchant").map((captain) => {
                  const selected = captainStoreDrafts[captain.user_id] || [];
                  return (
                    <article key={captain.user_id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <b className="block truncate text-sm">{captain.full_name || captain.email || captain.user_id}</b>
                          <span className="mt-1 block text-xs text-slate-500">{selected.length} دوکان هەڵبژێردراوە</span>
                        </div>
                        <button
                          type="button"
                          disabled={storeSavingId === captain.user_id || selected.length === 0}
                          onClick={() => void saveCaptainStores(captain.user_id)}
                          className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {storeSavingId === captain.user_id ? "پاشەکەوت دەکرێت..." : "پاشەکەوتی دوکانەکان"}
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
                <div><p className="text-xs text-slate-400">داواکاری</p><b className="font-mono">{order.id.slice(0, 8).toUpperCase()}</b></div>
                <span className="rounded-full bg-orange-50 px-3 py-1 text-sm font-bold text-orange-700">ئامادەی وەرگرتنی کاپتنە</span>
              </div>
              <div className="grid gap-4 p-5 md:grid-cols-[1fr_280px]">
                <div>
                  <p className="text-sm font-bold">{order.merchant_id ? merchantNames[order.merchant_id] || "دوکانی هاوبەش" : "شاخ ستۆر"}</p>
                  <p className="mt-1 text-xs text-slate-400">{new Date(order.placed_at).toLocaleString("ckb-IQ")}</p>
                  <div className="mt-3 rounded-xl bg-slate-50 p-4">
                    <p className="flex items-start gap-2 text-sm"><MapPin size={16} className="mt-0.5 shrink-0 text-shakh-orange"/>{order.delivery_address || "ناونیشانی گەیاندن تۆمار نەکراوە"}</p>
                    {order.delivery_phone && <p className="mt-2 flex items-center gap-2 text-sm"><Phone size={15} className="text-shakh-blue"/><a href={`tel:${order.delivery_phone}`} dir="ltr">{order.delivery_phone}</a></p>}
                    {order.delivery_notes && <p className="mt-2 text-sm text-slate-600">تێبینی: {order.delivery_notes}</p>}
                  </div>
                  <p className="mt-4 flex items-center gap-2 text-sm font-black"><Package size={16}/> کاڵاکان</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {orderItems.map((item) => <span key={item.id} className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs">{item.product_title_snapshot} × {item.quantity}</span>)}
                  </div>
                  <p className="mt-4 text-sm text-slate-500">کۆی کاڵا: {order.subtotal_iqd.toLocaleString("en-US")} د.ع · گەیاندن: {order.delivery_fee_iqd.toLocaleString("en-US")} د.ع</p>
                </div>
                <aside className="rounded-xl bg-shakh-mist p-4">
                  <p className="font-black">کاپتنی شیاو هەڵبژێرە</p>
                  <select disabled={busyId === order.id || eligible.length === 0} defaultValue="" onChange={(event) => void assign(order.id, event.target.value)} className="mt-3 w-full rounded-xl border bg-white p-3 text-sm">
                    <option value="">کاپتن هەڵبژێرە</option>
                    {eligible.map((captain) => (
                      <option key={captain.user_id} value={captain.user_id}>
                        {captain.full_name || captain.email || captain.user_id} — {captainTypeLabel(captain)}
                      </option>
                    ))}
                  </select>
                  {busyId === order.id && <p className="mt-2 text-xs text-slate-500">دیاریکردن...</p>}
                  {eligible.length === 0 && <p className="mt-2 text-sm text-amber-700">کاپتنێکی چالاک و شیاو بۆ ئەم دوکانە نییە.</p>}
                </aside>
              </div>
            </article>
          );
        })}
        {orders.length === 0 && <p className="mt-6 rounded-2xl bg-white p-9 text-center text-slate-500">داواکاری ئامادەی گەیاندن نییە.</p>}
      </div>
    </main>
  );
}
