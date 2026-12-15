"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Enums } from "@/lib/supabase/database.types";
import { useShakhLanguage } from "@/lib/i18n";

type Profile = {
  email: string | null;
  full_name: string | null;
  phone: string | null;
  role: Enums<"app_role">;
};
type Merchant = { id: string; business_name: string };
type CaptainProfile = { captain_type: Enums<"captain_type">; merchant_id: string | null; is_active: boolean };
type Application = {
  id: string;
  captain_type: Enums<"captain_type">;
  merchant_id: string | null;
  note: string | null;
  status: Enums<"record_status">;
  created_at: string;
};

const roleNames: Record<string, string> = {
  super_admin: "سوپەر ئەدمین",
  customer: "کڕیار",
  captain: "کاپتن",
  supermarket: "سوپەرمارکێت",
  restaurant: "چێشتخانە",
  butcher_poultry: "گۆشت و سپیاتی",
  grocery: "بەقالی",
};

const statusNames: Record<string, string> = {
  pending: "لە چاوەڕوانی پەسەندکردندایە",
  approved: "پەسەند کرا",
  rejected: "ڕەتکرایەوە",
};

export default function ProfilePage() {
  const { t, direction, locale } = useShakhLanguage();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [captain, setCaptain] = useState<CaptainProfile | null>(null);
  const [applications, setApplications] = useState<Application[]>([]);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [captainType, setCaptainType] = useState<Enums<"captain_type">>("shakh");
  const [merchantId, setMerchantId] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function load() {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { window.location.href = "/login"; return; }

    const [p, c, a, m, roleResult] = await Promise.all([
      supabase.from("profiles").select("email,full_name,phone,role").eq("id", user.id).single(),
      supabase.from("captain_profiles").select("captain_type,merchant_id,is_active").eq("user_id", user.id).maybeSingle(),
      supabase.from("captain_applications").select("id,captain_type,merchant_id,note,status,created_at").eq("user_id", user.id).order("created_at", { ascending: false }),
      supabase.from("merchant_profiles").select("id,business_name").eq("approval_status", "approved").order("business_name"),
      supabase.rpc("current_app_role"),
    ]);

    if (p.error) throw p.error;
    if (roleResult.error) throw roleResult.error;
    setProfile({
      ...p.data,
      role: roleResult.data || p.data.role,
    });
    setName(p.data.full_name || "");
    setPhone(p.data.phone || "");
    setCaptain(c.data);
    setApplications(a.data || []);
    setMerchants(m.data || []);
    if (c.data?.captain_type) setCaptainType(c.data.captain_type);
    setLoading(false);
  }

  useEffect(() => {
    load().catch(() => { setMessage(t("profile.loadError")); setLoading(false); });
  }, []);

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const { error } = await createClient().rpc("update_my_profile", {
        p_full_name: name.trim(),
        p_phone: phone.trim(),
      });
      if (error) throw error;
      setMessage(t("profile.saved"));
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("profile.saveError"));
    } finally {
      setSaving(false);
    }
  }

  async function applyForCaptain(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const { error } = await createClient().rpc("request_captain_application", {
        p_captain_type: captainType,
        ...(captainType === "merchant" ? { p_merchant_id: merchantId } : {}),
        p_note: note.trim(),
      });
      if (error) throw error;
      setMessage(t("profile.applied"));
      setNote("");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("profile.applyError"));
    } finally {
      setSaving(false);
    }
  }

  const selectedStore = merchants.find((merchant) => merchant.id === captain?.merchant_id)?.business_name;
  const pending = applications.some((application) => application.status === "pending");

  return (
    <main dir={direction} className="shakh-route-profile min-h-screen px-4 py-8">
      <div className="mx-auto max-w-3xl">
        <Link href="/dashboard" className="font-bold text-shakh-blue">← {t("profile.dashboard")}</Link>
        <h1 className="mt-6 text-3xl font-black text-shakh-ink">{t("profile.title")}</h1>
        <p className="mt-2 text-sm text-slate-500">{t("profile.intro")}</p>

        {message && <p role="status" className="mt-5 rounded-xl bg-blue-50 p-4 text-sm text-blue-800">{message}</p>}
        {loading ? <p className="mt-8">{t("profile.wait")}</p> : profile && <>
          <section className="mt-6 rounded-2xl bg-white p-6 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-slate-500">{t("profile.email")}</p>
                <p className="mt-1 font-bold">{profile.email || "—"}</p>
              </div>
              <span className="rounded-full bg-orange-50 px-4 py-2 text-sm font-black text-shakh-orange">
                {({ admin: t("dash.adminRole"), super_admin: t("dash.admin"), customer: t("dash.customer"), captain: t("dash.captain"), supermarket: t("dash.supermarket"), restaurant: t("dash.restaurant"), butcher_poultry: t("dash.butcher"), grocery: t("dash.grocery") }[profile.role] || profile.role)}
              </span>
            </div>
            {profile.role === "captain" && captain && (
              <div className="mt-4 rounded-xl bg-blue-50 p-4 text-sm text-blue-900">
                {captain.captain_type === "shakh"
                  ? `${t("profile.captainShakhInfo")}`
                  : `${t("profile.captainStoreInfo")} ${selectedStore || (locale === "en" ? "the selected store" : locale === "ar" ? "المتجر المحدد" : "دوکانی دیاریکراو")}.`}
              </div>
            )}
          </section>

          <section className="mt-5 rounded-2xl bg-white p-6 shadow-soft">
            <h2 className="text-xl font-black">{t("profile.personal")}</h2>
            <form onSubmit={saveProfile} className="mt-5 space-y-4">
              <label className="block text-sm font-bold">{t("profile.name")}
                <input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"/>
              </label>
              <label className="block text-sm font-bold">{t("profile.phone")}
                <input type="tel" maxLength={30} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="07xxxxxxxxx" className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"/>
              </label>
              <button disabled={saving} className="rounded-xl bg-shakh-blue px-5 py-3 font-bold text-white disabled:opacity-50">
                {saving ? t("profile.wait") : t("profile.save")}
              </button>
            </form>
          </section>

          <section className="mt-5 rounded-2xl border border-red-100 bg-white p-6 shadow-soft">
            <h2 className="text-lg font-black text-red-800">{t("profile.account")}</h2>
            <p className="mt-2 text-sm leading-7 text-slate-600">{t("profile.accountDesc")}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href="/privacy" className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-shakh-blue">{t("profile.privacy")}</Link>
              <Link href="/delete-account" className="rounded-xl bg-red-600 px-4 py-3 text-sm font-bold text-white">{t("profile.delete")}</Link>
            </div>
          </section>

          {profile.role === "customer" && !captain?.is_active && (
            <section className="mt-5 rounded-2xl bg-white p-6 shadow-soft">
              <h2 className="text-xl font-black">{t("profile.becomeCaptain")}</h2>
              <p className="mt-2 text-sm leading-7 text-slate-600">{t("profile.captainIntro")}</p>

              {pending ? (
                <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">{t("profile.pending")}</p>
              ) : (
                <form onSubmit={applyForCaptain} className="mt-5 space-y-4">
                  <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-4">
                    <input type="radio" name="captainType" checked={captainType === "shakh"} onChange={() => setCaptainType("shakh")} className="mt-1"/>
                    <span><b className="block">{t("profile.shakhCaptain")}</b><small className="mt-1 block leading-6 text-slate-500">{t("profile.shakhCaptainDesc")}</small></span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-4">
                    <input type="radio" name="captainType" checked={captainType === "merchant"} onChange={() => setCaptainType("merchant")} className="mt-1"/>
                    <span><b className="block">{t("profile.storeCaptain")}</b><small className="mt-1 block leading-6 text-slate-500">{t("profile.storeCaptainDesc")}</small></span>
                  </label>

                  {captainType === "merchant" && (
                    <label className="block text-sm font-bold">{t("profile.store")}
                      <select required value={merchantId} onChange={(event) => setMerchantId(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3">
                        <option value="">{t("profile.chooseStore")}</option>
                        {merchants.map((merchant) => <option key={merchant.id} value={merchant.id}>{merchant.business_name}</option>)}
                      </select>
                      {merchants.length === 0 && <small className="mt-2 block text-amber-700">{t("profile.noStores")}</small>}
                    </label>
                  )}

                  <label className="block text-sm font-bold">{t("profile.note")}
                    <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} maxLength={500} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" placeholder={t("profile.notePlaceholder")}/>
                  </label>
                  <button disabled={saving || (captainType === "merchant" && !merchantId)} className="rounded-xl bg-shakh-orange px-5 py-3 font-bold text-white disabled:opacity-50">
                    {saving ? t("profile.wait") : t("profile.submit")}
                  </button>
                </form>
              )}
            </section>
          )}

          {applications.length > 0 && (
            <section className="mt-5 rounded-2xl bg-white p-6 shadow-soft">
              <h2 className="text-lg font-black">{t("profile.history")}</h2>
              {applications.map((application) => (
                <div key={application.id} className="mt-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-0">
                  <div>
                    <b>{application.captain_type === "shakh" ? t("profile.shakhCaptain") : t("profile.storeCaptain")}</b>
                    <p className="mt-1 text-xs text-slate-500">{new Date(application.created_at).toLocaleDateString(locale === "ar" ? "ar-IQ" : locale === "en" ? "en-US" : "ckb-IQ")}</p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{application.status === "pending" ? t("profile.pendingStatus") : application.status === "approved" ? t("profile.approved") : application.status === "rejected" ? t("profile.rejected") : application.status}</span>
                </div>
              ))}
            </section>
          )}
        </>}
      </div>
    </main>
  );
}
