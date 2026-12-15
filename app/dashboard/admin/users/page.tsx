"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Save, Search, ShieldCheck, Store, Truck, UserRound, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Enums } from "@/lib/supabase/database.types";
import { useShakhLanguage } from "@/lib/i18n";

type Role = Enums<"app_role">;
type UserRow = { id: string; email: string | null; full_name: string | null; role: Role; created_at: string };
type Draft = { role: Role; businessName: string; originalBusinessName: string };

const roleOptions: { value: Role; label: string; group: "base" | "merchant" | "admin" }[] = [
  { value: "customer", label: "کڕیار", group: "base" },
  { value: "captain", label: "کاپتنی شاخ", group: "base" },
  { value: "supermarket", label: "سوپەرمارکێت", group: "merchant" },
  { value: "restaurant", label: "چێشتخانە", group: "merchant" },
  { value: "butcher_poultry", label: "گۆشت و سپیاتی", group: "merchant" },
  { value: "grocery", label: "بەقالی", group: "merchant" },
  { value: "admin", label: "ئەدمین", group: "admin" },
  { value: "super_admin", label: "سوپەر ئەدمین", group: "admin" },
];
const roleLabels: Record<Role, string> = {
  customer: "کڕیار",
  captain: "کاپتنی شاخ",
  supermarket: "سوپەرمارکێت",
  restaurant: "چێشتخانە",
  butcher_poultry: "گۆشت و سپیاتی",
  grocery: "بەقالی",
  admin: "ئەدمین",
  super_admin: "سوپەر ئەدمین",
};
const merchantRoles = new Set<Role>(["supermarket", "restaurant", "butcher_poultry", "grocery"]);

export default function AdminUsersPage() {
  const { t, direction } = useShakhLanguage();
  const roleText = (role: Role) => t(`adminUsers.role.${role}`);
  const localizedRoleOptions = roleOptions.map((option) => ({ ...option, label: roleText(option.value) }));
  const [users, setUsers] = useState<UserRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);

  async function load() {
    const client = createClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user) { window.location.href = "/login"; return; }
    const profile = await client.from("profiles").select("role").eq("id", user.id).single();
    if (profile.data?.role !== "super_admin") { window.location.href = "/dashboard"; return; }
    const [result, merchantResult] = await Promise.all([
      client.from("profiles").select("id,email,full_name,role,created_at")
        .order("created_at", { ascending: false }).limit(200),
      client.from("merchant_profiles").select("user_id,business_name"),
    ]);
    if (result.error) throw result.error;
    if (merchantResult.error) throw merchantResult.error;
    const rows = (result.data || []) as UserRow[];
    const businessNames = Object.fromEntries((merchantResult.data || []).map((merchant) => [merchant.user_id, merchant.business_name]));
    setUsers(rows);
    setDrafts(Object.fromEntries(rows.map((row) => [row.id, {
      role: row.role,
      businessName: businessNames[row.id] || (merchantRoles.has(row.role) ? "" : row.full_name || ""),
      originalBusinessName: businessNames[row.id] || "",
    }])));
    setLoading(false);
  }

  useEffect(() => {
    load().catch((e) => {
      setError(e instanceof Error ? e.message : t("adminUsers.loadError"));
      setLoading(false);
    });
  }, [t]);

  function updateDraft(id: string, patch: Partial<Draft>) {
    setDrafts((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
  }

  async function saveRole(row: UserRow) {
    const draft = drafts[row.id];
    if (!draft || savingId) return;
    if (merchantRoles.has(draft.role) && !draft.businessName.trim()) {
      setError(t("adminUsers.businessNameRequired"));
      return;
    }
    setSavingId(row.id);
    setError("");
    setMessage("");
    try {
      const { error: rpcError } = await createClient().rpc("admin_update_user_role", {
        p_user_id: row.id,
        p_role: draft.role,
        ...(merchantRoles.has(draft.role) ? { p_business_name: draft.businessName.trim() } : {}),
      });
      if (rpcError) throw rpcError;
      setMessage(t("adminUsers.roleSaved") + roleText(draft.role) + ".");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("adminUsers.saveError"));
    } finally {
      setSavingId(null);
    }
  }

  const visibleUsers = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    if (!term) return users;
    return users.filter((row) =>
      [row.full_name || "", row.email || "", roleText(row.role)].some((value) =>
        value.toLocaleLowerCase().includes(term)
      )
    );
  }, [query, users, t]);

  return (
    <main dir={direction} className="shakh-route-admin-users min-h-screen bg-[#f5f8fc] px-4 py-8 text-[#102f49]">
      <div className="mx-auto max-w-6xl">
        <Link href="/dashboard/admin" className="inline-flex items-center gap-2 font-bold text-[#1769aa]"><ArrowRight size={17}/> {t("adminUsers.back")}</Link>
        <header className="mt-6 overflow-hidden rounded-[1.75rem] bg-gradient-to-l from-[#082b58] via-[#104674] to-[#f47721] p-6 text-white shadow-xl sm:p-8">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/15"><Users size={25}/></span>
            <div>
              <p className="text-xs font-black tracking-widest text-orange-100">SHAKH · ADMIN CONTROL</p>
              <h1 className="mt-1 text-2xl font-black sm:text-3xl">{t("adminUsers.title")}</h1>
            </div>
          </div>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-blue-50">{t("adminUsers.subtitle")}</p>
        </header>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm"><UserRound className="text-[#1769aa]"/><p className="mt-2 text-xs text-slate-500">{t("adminUsers.total")}</p><b className="text-2xl">{users.length}</b></div>
          <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm"><Store className="text-[#f47721]"/><p className="mt-2 text-xs text-slate-500">{t("adminUsers.merchantRoleCount")}</p><b className="text-2xl">٤</b></div>
          <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm"><Truck className="text-emerald-600"/><p className="mt-2 text-xs text-slate-500">{t("adminUsers.captainCount")}</p><b className="text-2xl">١</b></div>
        </div>

        <section className="mt-5 rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm leading-7 text-blue-950">
          <div className="flex items-center gap-2 font-black"><ShieldCheck size={18}/> {t("adminUsers.protectionTitle")}</div>
          {t("adminUsers.protectionBody")}
        </section>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
          <div><b className="text-lg">{t("adminUsers.list")}</b><p className="mt-1 text-xs text-slate-500">{t("adminUsers.listHint")}</p></div>
          <label className="relative w-full sm:max-w-xs">
            <Search size={17} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"/>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("adminUsers.search")} className="w-full rounded-xl border border-slate-200 py-2.5 pe-10 ps-3 text-sm outline-none focus:border-[#f47721]"/>
          </label>
        </div>

        {error && <p role="alert" className="mt-4 break-words rounded-xl bg-red-50 p-4 text-sm font-bold text-red-700">{error}</p>}
        {message && <p role="status" className="mt-4 break-words rounded-xl bg-emerald-50 p-4 text-sm font-bold text-emerald-800">{message}</p>}
        {loading ? <p className="mt-6 rounded-2xl bg-white p-8 text-center">{t("adminUsers.loading")}</p> : (
          <div className="mt-4 space-y-3">
            {visibleUsers.map((row) => {
              const draft = drafts[row.id] || { role: row.role, businessName: row.full_name || "", originalBusinessName: "" };
              const protectedAdmin = row.role === "super_admin";
              const changed = draft.role !== row.role || (merchantRoles.has(draft.role) && draft.businessName.trim() !== draft.originalBusinessName.trim());
              return (
                <article key={row.id} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <b className="block break-words text-base">{row.full_name || t("adminUsers.noName")}</b>
                      <p className="mt-1 break-all text-xs text-slate-500">{row.email || t("adminUsers.noEmail")}</p>
                      <p className="mt-1 font-mono text-[10px] text-slate-400">{row.id.slice(0, 8)}</p>
                      <span className="mt-2 inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-700">ڕۆڵی ئێستا: {roleText(row.role)}</span>
                    </div>
                    {protectedAdmin && <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-black text-amber-800">{t("adminUsers.protectedAdmin")}</span>}
                  </div>

                  {!protectedAdmin && (
                    <div className="mt-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end">
                      <label className="block text-xs font-black text-slate-600">{t("adminUsers.newRole")}
                        <select value={draft.role} onChange={(event) => updateDraft(row.id, { role: event.target.value as Role })} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm font-bold text-slate-800 outline-none focus:border-[#f47721]">
                          <optgroup label={t("adminUsers.groupBase")}>
                            {localizedRoleOptions.filter((option) => option.group === "base").map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                          </optgroup>
                          <optgroup label={t("adminUsers.groupMerchant")}>
                            {localizedRoleOptions.filter((option) => option.group === "merchant").map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                          </optgroup>
                          <optgroup label={t("adminUsers.groupAdmin")}>
                            {localizedRoleOptions.filter((option) => option.group === "admin").map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                          </optgroup>
                        </select>
                      </label>
                      {merchantRoles.has(draft.role) ? (
                        <label className="block text-xs font-black text-slate-600">{t("adminUsers.storeName")}
                          <input value={draft.businessName} onChange={(event) => updateDraft(row.id, { businessName: event.target.value })} maxLength={120} placeholder={t("adminUsers.storePlaceholder")} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm font-medium text-slate-800 outline-none focus:border-[#f47721]"/>
                        </label>
                      ) : <div className="hidden md:block text-xs leading-6 text-slate-400">{t("adminUsers.saveHint")}</div>}
                      <button type="button" onClick={() => void saveRole(row)} disabled={!changed || savingId !== null} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#f47721] px-4 py-3 text-sm font-black text-white shadow-md shadow-orange-100 transition hover:bg-[#e76517] disabled:cursor-not-allowed disabled:opacity-40">
                        <Save size={16}/>{savingId === row.id ? t("adminUsers.saving") : t("adminUsers.save")}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
            {visibleUsers.length === 0 && <p className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">{t("adminUsers.empty")}</p>}
          </div>
        )}
      </div>
    </main>
  );
}
