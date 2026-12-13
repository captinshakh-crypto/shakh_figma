"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { CalendarDays, Check, Gift, Package, Printer, RefreshCw, Search, ShieldCheck, Ticket, Users } from "lucide-react";

type ProductRow = {
  id: string;
  title: string;
  merchant_id: string | null;
  is_shakh_store: boolean;
};

type OrderRow = {
  id: string;
  customer_id: string;
  delivery_phone: string | null;
  placed_at: string;
};

type ItemRow = {
  order_id: string;
  product_id: string | null;
  product_title_snapshot: string;
};

type ProfileRow = {
  id: string;
  full_name: string | null;
  phone: string | null;
};

type DrawMode = "date" | "post" | "both";

type DrawEntry = {
  orderId: string;
  shortOrderId: string;
  customerName: string;
  phone: string;
  placedAt: string;
  products: string[];
};

const PAGE_SIZE = 500;
const IN_CLAUSE_SIZE = 100;
const MAX_ORDERS = 10000;
const TICKETS_PER_PAGE = 30;

function splitIntoChunks<T>(rows: T[], size: number) {
  const chunks: T[][] = [];
  for (let index = 0; index < rows.length; index += size) {
    chunks.push(rows.slice(index, index + size));
  }
  return chunks;
}

function errorMessage(error: unknown) {
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return "هەڵەیەکی نەزانراو ڕوویدا. تکایە دووبارە هەوڵ بدە.";
}

function formatDate(value: string) {
  return new Date(value).toLocaleString("ckb-IQ", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminRewardTicketsPage() {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [drawMode, setDrawMode] = useState<DrawMode>("date");
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [productSearch, setProductSearch] = useState("");
  const [campaignTitle, setCampaignTitle] = useState("خەڵاتی سەری ساڵ");
  const [rewardName, setRewardName] = useState("دیاری تایبەت");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [entries, setEntries] = useState<DrawEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadProducts() {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) {
        window.location.href = "/login";
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role,is_active")
        .eq("id", user.id)
        .single();
      if (profileError) throw profileError;
      if (profile?.role !== "super_admin" || profile.is_active !== true) {
        window.location.href = "/dashboard";
        return;
      }

      const { data, error } = await supabase
        .from("products")
        .select("id,title,merchant_id,is_shakh_store")
        .order("title", { ascending: true });
      if (error) throw error;
      if (active) setProducts((data || []) as ProductRow[]);
    }

    void loadProducts()
      .catch((error) => {
        if (active) setMessage("بارکردنی لیستی کاڵاکان سەرکەوتوو نەبوو: " + errorMessage(error));
      })
      .finally(() => {
        if (active) setProductsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const filteredProducts = useMemo(() => {
    const query = productSearch.trim().toLocaleLowerCase();
    if (!query) return products;
    return products.filter((product) => product.title.toLocaleLowerCase().includes(query));
  }, [products, productSearch]);

  const selectedProducts = useMemo(
    () => products.filter((product) => selectedProductIds.includes(product.id)),
    [products, selectedProductIds]
  );

  const pages = useMemo(() => {
    const result: DrawEntry[][] = [];
    for (let index = 0; index < entries.length; index += TICKETS_PER_PAGE) {
      result.push(entries.slice(index, index + TICKETS_PER_PAGE));
    }
    return result;
  }, [entries]);

  function toggleProduct(productId: string) {
    setSelectedProductIds((current) =>
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId]
    );
    setLoaded(false);
    setEntries([]);
  }

  function changeDrawMode(mode: DrawMode) {
    setDrawMode(mode);
    setSelectedProductIds([]);
    setLoaded(false);
    setEntries([]);
    setMessage("");
  }

  async function loadEligibleOrders() {
    if (loading) return;
    const needsDateRange = drawMode !== "post";
    const needsProducts = drawMode !== "date";
    if (needsDateRange && (!fromDate || !toDate)) {
      setMessage("بۆ خەڵاتی بەرواری یان بەروار + پۆست، هەردوو بەرواری سەرەتا و کۆتایی دیاری بکە.");
      return;
    }
    if (needsDateRange && fromDate > toDate) {
      setMessage("بەرواری سەرەتا نابێت دوای بەرواری کۆتایی بێت.");
      return;
    }
    if (needsProducts && selectedProductIds.length === 0) {
      setMessage("بۆ خەڵاتی بە پێی پۆست، لانیکەم یەک کاڵا هەڵبژێرە.");
      return;
    }

    setLoading(true);
    setLoaded(false);
    setMessage("");
    setEntries([]);

    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!user) {
        window.location.href = "/login";
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role,is_active")
        .eq("id", user.id)
        .single();
      if (profileError) throw profileError;
      if (profile?.role !== "super_admin" || profile.is_active !== true) {
        throw new Error("ئەم بەشە تەنها بۆ سوپەر ئەدمینی چالاکە.");
      }

      const orders: OrderRow[] = [];
      for (let offset = 0; offset < MAX_ORDERS; offset += PAGE_SIZE) {
        let query = supabase
          .from("orders")
          .select("id,customer_id,delivery_phone,placed_at")
          .eq("status", "delivered")
          .order("placed_at", { ascending: false })
          .range(offset, offset + PAGE_SIZE - 1);

        if (needsDateRange) {
          query = query.gte("placed_at", new Date(fromDate + "T00:00:00").toISOString());
        }
        if (needsDateRange && toDate) {
          const until = new Date(toDate + "T00:00:00");
          until.setDate(until.getDate() + 1);
          query = query.lt("placed_at", until.toISOString());
        }

        const { data, error } = await query;
        if (error) throw error;
        const batch = (data || []) as OrderRow[];
        orders.push(...batch);
        if (batch.length < PAGE_SIZE) break;
        if (orders.length >= MAX_ORDERS) {
          throw new Error("زیاتر لە ١٠٬٠٠٠ ئۆردەری گەیەنراو هەیە. تکایە ماوەی بەروارەکان بچووکتر بکە.");
        }
      }

      if (orders.length === 0) {
        setEntries([]);
        setLoaded(true);
        setMessage("لەو ماوەیەدا هیچ ئۆردەرێکی گەیەنراو نەدۆزرایەوە.");
        return;
      }

      const orderIds = orders.map((order) => order.id);
      const itemRows: ItemRow[] = [];
      for (const idChunk of splitIntoChunks(orderIds, IN_CLAUSE_SIZE)) {
        let itemQuery = supabase
          .from("order_items")
          .select("order_id,product_id,product_title_snapshot")
          .in("order_id", idChunk);

        if (needsProducts) {
          itemQuery = itemQuery.in("product_id", selectedProductIds);
        }

        const { data, error } = await itemQuery;
        if (error) throw error;
        itemRows.push(...((data || []) as ItemRow[]));
      }

      const itemsByOrder = new Map<string, ItemRow[]>();
      for (const item of itemRows) {
        const current = itemsByOrder.get(item.order_id) || [];
        current.push(item);
        itemsByOrder.set(item.order_id, current);
      }

      const matchedOrders = orders.filter((order) => (itemsByOrder.get(order.id)?.length || 0) > 0);
      if (matchedOrders.length === 0) {
        setEntries([]);
        setLoaded(true);
        setMessage("هیچ ئۆردەرێکی گەیەنراو بەو کاڵایانەی هەڵتبژاردووە نەدۆزرایەوە.");
        return;
      }

      const customerIds = [...new Set(matchedOrders.map((order) => order.customer_id))];
      const profileRows: ProfileRow[] = [];
      for (const idChunk of splitIntoChunks(customerIds, IN_CLAUSE_SIZE)) {
        const { data, error } = await supabase
          .from("profiles")
          .select("id,full_name,phone")
          .in("id", idChunk);
        if (error) throw error;
        profileRows.push(...((data || []) as ProfileRow[]));
      }

      const profilesById = new Map(profileRows.map((profileRow) => [profileRow.id, profileRow]));
      const result: DrawEntry[] = matchedOrders.map((order) => {
        const customer = profilesById.get(order.customer_id);
        const matchedItems = itemsByOrder.get(order.id) || [];
        const itemTitles = [...new Set(matchedItems.map((item) => item.product_title_snapshot.trim()).filter(Boolean))];

        return {
          orderId: order.id,
          shortOrderId: order.id.slice(0, 8).toUpperCase(),
          customerName: customer?.full_name?.trim() || "ناوی کڕیار بەردەست نییە",
          phone: order.delivery_phone?.trim() || customer?.phone?.trim() || "ژمارەی مۆبایل تۆمار نەکراوە",
          placedAt: order.placed_at,
          products: itemTitles,
        };
      });

      setEntries(result);
      setLoaded(true);
      setMessage(
        result.length.toLocaleString("en-US") +
        " تیڕۆپشک بۆ " +
        Math.ceil(result.length / TICKETS_PER_PAGE).toLocaleString("en-US") +
        " پەڕەی A4 ئامادە کرا. هەر ئۆردەرێک تەنها یەک جار هەژمار کراوە."
      );
    } catch (error) {
      setMessage("پشکنینی ئۆردەرەکان سەرکەوتوو نەبوو: " + errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  function printTickets() {
    if (entries.length === 0 || !loaded) return;
    window.print();
  }

  return (
    <main className="shakh-rebuilt-page shakh-page-dashboard-admin-reward-tickets shakh-route-admin-reward-tickets min-h-screen px-4 py-8" data-shakh-route="dashboard-admin-reward-tickets">
      <div className="shakh-raffle-controls mx-auto max-w-6xl print:hidden">
        <Link href="/dashboard/admin" className="font-bold text-shakh-blue">← سوپەر ئەدمین</Link>

        <div className="mt-6 overflow-hidden rounded-3xl bg-gradient-to-l from-[#0a2b50] via-[#14517f] to-[#ed6b16] p-6 text-white shadow-xl sm:p-8">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/15"><Gift size={26}/></span>
            <div>
              <p className="text-xs font-black tracking-wider text-orange-100">SHAKH STORE · PRIZE DRAW</p>
              <h1 className="mt-1 text-2xl font-black sm:text-3xl">پرێنتی تیڕۆپشکی خەڵات</h1>
            </div>
          </div>
          <p className="mt-4 max-w-3xl text-sm leading-8 text-white/90">
            ئۆردەرە گەیەنراوەکان بەپێی کاڵای هەڵبژێردراو یان هەموو کاڵاکان کۆ بکەرەوە؛ ناوی کڕیار، ژمارەی مۆبایل و ژمارەی ئۆردەر وەک پارچەی بڕین بۆ سندوقی خەڵات چاپ بکە.
          </p>
          <div className="mt-5 flex flex-wrap gap-2 text-xs font-bold">
            <span className="rounded-full bg-white/15 px-3 py-2">٣٠ تیڕۆپشک لە هەر A4</span>
            <span className="rounded-full bg-white/15 px-3 py-2">تەنها ئۆردەری گەیەنراو</span>
            <span className="rounded-full bg-white/15 px-3 py-2">هەر ئۆردەر یەک تیڕۆپشک</span>
          </div>
        </div>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-soft sm:p-6">
          <h2 className="text-lg font-black">شێوازی شایستەبوونی خەڵات</h2>
          <p className="mt-1 text-sm leading-7 text-slate-500">یەکێک لە سێ شێوازەکە هەڵبژێرە. تەنها ئۆردەرە گەیەنراوەکان تیڕۆپشک وەردەگرن.</p>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <label className="text-sm font-bold text-slate-700" htmlFor="draw-title">ناوی بۆنە / کەمپەین
              <input id="draw-title" value={campaignTitle} onChange={(event) => setCampaignTitle(event.target.value)} maxLength={80} placeholder="بۆ نموونە: خەڵاتی سەری ساڵ" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3"/>
            </label>
            <label className="text-sm font-bold text-slate-700" htmlFor="reward-name">ناوی خەڵات / دیاری
              <input id="reward-name" value={rewardName} onChange={(event) => setRewardName(event.target.value)} maxLength={80} placeholder="بۆ نموونە: مۆبایل، کەشەی خواردن، کارتۆنی بەرهەم" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3"/>
            </label>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {([
              { value: "date" as const, title: "بەپێی بەروار", detail: "هەموو کاڵاکان؛ تەنها کڕینەکانی ناو ماوەی دیاریکراو." },
              { value: "post" as const, title: "بەپێی پۆست / کاڵا", detail: "کڕیاری کاڵای دیاریکراو، بەبێ سنووردارکردنی بەروار." },
              { value: "both" as const, title: "بەروار + پۆست", detail: "کاڵای دیاریکراو، تەنها لە ماوەی دیاریکراودا." },
            ]).map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={drawMode === option.value}
                onClick={() => changeDrawMode(option.value)}
                className={"rounded-2xl border p-4 text-right transition " + (drawMode === option.value ? "border-orange-400 bg-orange-50 shadow-sm ring-2 ring-orange-100" : "border-slate-200 bg-white hover:border-slate-300")}
              >
                <span className="block text-sm font-black">{option.title}</span>
                <span className="mt-2 block text-xs leading-6 text-slate-500">{option.detail}</span>
              </button>
            ))}
          </div>

          {(drawMode === "date" || drawMode === "both") && (
            <div className="mt-5 rounded-2xl border border-blue-100 bg-blue-50/50 p-4">
              <div className="flex items-center gap-2">
                <CalendarDays size={18} className="text-shakh-blue"/>
                <h3 className="font-black">ماوەی بەرواری کڕین</h3>
              </div>
              <p className="mt-1 text-xs leading-6 text-slate-500">هەردوو بەرواری سەرەتا و کۆتایی پێویستن؛ هەردوو بەروارەکە لەخۆدەگرێت.</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-bold text-slate-600">لە بەرواری
                  <input type="date" value={fromDate} onChange={(event) => { setFromDate(event.target.value); setLoaded(false); setEntries([]); }} className="mt-2 w-full rounded-xl border border-slate-200 p-3"/>
                </label>
                <label className="text-xs font-bold text-slate-600">تا بەرواری
                  <input type="date" value={toDate} onChange={(event) => { setToDate(event.target.value); setLoaded(false); setEntries([]); }} className="mt-2 w-full rounded-xl border border-slate-200 p-3"/>
                </label>
              </div>
            </div>
          )}

          {drawMode === "date" ? (
            <div className="mt-4 rounded-xl border border-green-100 bg-green-50 p-3 text-sm leading-7 text-green-900">
              لەم شێوازەدا هەموو کاڵاکان بەشدارن؛ هەر ئۆردەری گەیەنراوی ناو بەروارەکان یەک تیڕۆپشک وەردەگرێت.
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-slate-200 p-4">
              <h3 className="flex items-center gap-2 font-black"><Package size={18} className="text-shakh-orange"/> هەڵبژاردنی پۆست / کاڵا</h3>
              <p className="mt-1 text-xs leading-6 text-slate-500">یەک یان چەند کاڵا هەڵبژێرە؛ کڕینی هەر یەکێکیان ئۆردەرەکە دەخاتە ناو تیڕۆپشک.</p>
              <label className="mt-4 block text-xs font-bold text-slate-600" htmlFor="product-search">گەڕان بە ناوی کاڵا</label>
              <div className="relative mt-2">
                <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"/>
                <input id="product-search" value={productSearch} onChange={(event) => setProductSearch(event.target.value)} placeholder="ناوی کاڵا بنووسە..." className="w-full rounded-xl border border-slate-200 py-3 pr-9 pl-3"/>
              </div>
              <div className="mt-3 max-h-64 space-y-1 overflow-y-auto rounded-xl border border-slate-100 p-2">
                {productsLoading ? (
                  <p className="p-3 text-sm text-slate-500">لیستی کاڵاکان بار دەکرێت...</p>
                ) : filteredProducts.length === 0 ? (
                  <p className="p-3 text-sm text-slate-500">هیچ کاڵایەک نەدۆزرایەوە.</p>
                ) : filteredProducts.map((product) => (
                  <label key={product.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-slate-50">
                    <input type="checkbox" checked={selectedProductIds.includes(product.id)} onChange={() => toggleProduct(product.id)} className="h-4 w-4 accent-orange-600"/>
                    <span className="min-w-0 flex-1 text-sm font-bold text-slate-700">{product.title}</span>
                    {product.is_shakh_store && <small className="rounded-full bg-orange-50 px-2 py-1 text-[10px] font-bold text-orange-700">شاخ ستۆر</small>}
                  </label>
                ))}
              </div>
              <p className="mt-2 text-xs font-bold text-slate-600">کاڵای هەڵبژێردراو: {selectedProductIds.length.toLocaleString("en-US")}</p>
            </div>
          )}
        </section>

        <section className="mt-5 rounded-2xl border border-blue-100 bg-blue-50/70 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <ShieldCheck size={20} className="mt-0.5 shrink-0 text-blue-700"/>
            <div className="text-sm leading-7 text-blue-950">
              <b>یاسای هەژمارکردن:</b> تەنها ئۆردەری دۆخی «گەیەنرا» دەچێتە لیستەکە. ئەگەر ئۆردەرێک زیاتر لە یەک کاڵای هەڵبژێردراوی تێدا بێت، یەک تیڕۆپشکی بۆ چاپ دەکرێت؛ بەڵام دوو ئۆردەری جیاوازی هەمان کڕیار، دوو تیڕۆپشکی جیاوازن.
            </div>
          </div>
        </section>

        {message && <p role="status" className="mt-4 break-words rounded-xl bg-white p-4 text-sm font-bold text-blue-900 shadow-sm">{message}</p>}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => void loadEligibleOrders()} disabled={loading || productsLoading} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-shakh-blue px-5 py-3 font-black text-white shadow-md disabled:opacity-50">
            {loading ? <RefreshCw size={17} className="animate-spin"/> : <Users size={17}/>}
            {loading ? "پشکنینی ئۆردەرەکان..." : "کۆکردنەوەی ئۆردەرە شایستەکان"}
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-600 shadow-sm">{entries.length.toLocaleString("en-US")} تیڕۆپشک</span>
            <span className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-600 shadow-sm">{pages.length.toLocaleString("en-US")} پەڕەی A4</span>
            <button type="button" onClick={printTickets} disabled={!loaded || entries.length === 0 || loading} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-l from-[#ff9130] to-[#e85f0c] px-5 py-3 font-black text-white shadow-md disabled:opacity-40">
              <Printer size={17}/> پرێنتکردنی {TICKETS_PER_PAGE} دانە لە هەر A4
            </button>
          </div>
        </div>
      </div>

      {loaded && entries.length > 0 && (
        <div className="shakh-print-area" aria-label="پێشبینینی تیڕۆپشکەکانی خەڵات">
          {pages.map((page, pageIndex) => (
            <section className="shakh-raffle-page" key={pageIndex} dir="rtl">
              <div className="shakh-raffle-grid">
                {page.map((entry, index) => {
                  const ticketNumber = pageIndex * TICKETS_PER_PAGE + index + 1;
                  return (
                    <article className="shakh-raffle-ticket" key={entry.orderId}>
                      <div className="shakh-raffle-ticket-top">
                        <b>SHAKH STORE · شاخ ستۆر</b>
                        <span>{ticketNumber.toLocaleString("en-US").padStart(3, "0")}</span>
                      </div>
                      <div className="shakh-raffle-ticket-campaign">{campaignTitle.trim() || "تیڕۆپشکی خەڵات"}</div>
                      <div className="shakh-raffle-ticket-reward">{rewardName.trim() || "دیاری تایبەت"}</div>
                      <div className="shakh-raffle-ticket-name">{entry.customerName}</div>
                      <div className="shakh-raffle-ticket-details">
                        <span>مۆبایل: {entry.phone}</span>
                        <b>ئۆردەر: {entry.shortOrderId}</b>
                      </div>
                      <div className="shakh-raffle-ticket-products">{entry.products.slice(0, 2).join("، ")}</div>
                    </article>
                  );
                })}
              </div>
              <div className="shakh-raffle-page-footer">
                {campaignTitle.trim() || "تیڕۆپشکی خەڵات"} · {pageIndex + 1} / {pages.length}
              </div>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
