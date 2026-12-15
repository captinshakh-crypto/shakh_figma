"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useShakhLanguage } from "@/lib/i18n";
import { Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { ZoneBoundaryEditor, type ZoneBoundary } from "@/components/zone-boundary-editor";
import { ZoneCircleEditor } from "@/components/zone-circle-editor";

type Zone = {
  id: string;
  name: string;
  description: string | null;
  delivery_fee_iqd: number;
  merchant_id: string | null;
  shakh_delivery_share_iqd: number;
  captain_delivery_share_iqd: number;
  is_active: boolean;
  boundary_geojson: ZoneBoundary | null;
  zone_type: "polygon" | "circle";
  circle_center_latitude: number | null;
  circle_center_longitude: number | null;
  circle_outer_radius_m: number | null;
  circle_ring_order: number | null;
};

type CircleCenter = { latitude: number; longitude: number };

const initialForm = {
  name: "",
  description: "",
  fee: "1000",
  isActive: true,
};

export default function MerchantZonesPage() {
  const { t, direction, locale } = useShakhLanguage();
  const [zones, setZones] = useState<Zone[]>([]);
  const [merchantName, setMerchantName] = useState("");
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [boundary, setBoundary] = useState<ZoneBoundary | null>(null);
  const [boundaryEditorVersion, setBoundaryEditorVersion] = useState(0);
  const [zoneType, setZoneType] = useState<"polygon" | "circle">("circle");
  const [circleCenter, setCircleCenter] = useState<CircleCenter | null>(null);
  const [outerRadiusKm, setOuterRadiusKm] = useState("1");

  const fee = Number(form.fee);
  const validFee = Number.isSafeInteger(fee) && fee >= 0;

  async function load() {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { window.location.href = "/login"; return; }

    const [{ data: profile }, { data: merchant, error: merchantError }] = await Promise.all([
      supabase.from("profiles").select("role").eq("id", user.id).single(),
      supabase.from("merchant_profiles")
        .select("id,business_name,merchant_type,approval_status")
        .eq("user_id", user.id)
        .eq("approval_status", "approved")
        .maybeSingle(),
    ]);
    if (merchantError) throw merchantError;
    if (!merchant || profile?.role !== merchant.merchant_type) {
      window.location.href = "/dashboard";
      return;
    }

    setMerchantName(merchant.business_name);
    const { data, error } = await supabase.from("service_zones")
      .select("id,name,description,delivery_fee_iqd,merchant_id,shakh_delivery_share_iqd,captain_delivery_share_iqd,is_active,boundary_geojson,zone_type,circle_center_latitude,circle_center_longitude,circle_outer_radius_m,circle_ring_order")
      .eq("merchant_id", merchant.id)
      .order("name");
    if (error) throw error;
    setZones((data || []) as unknown as Zone[]);
    setLoading(false);
  }

  useEffect(() => {
    load().catch(() => { setMessage(t("storeZones.loadError")); setLoading(false); });
  }, []);

  function editZone(zone: Zone) {
    setEditingId(zone.id);
    setBoundaryEditorVersion((version) => version + 1);
    setBoundary(zone.boundary_geojson);
    setZoneType(zone.zone_type || "polygon");
    setCircleCenter(zone.zone_type === "circle" && zone.circle_center_latitude !== null && zone.circle_center_longitude !== null
      ? { latitude: zone.circle_center_latitude, longitude: zone.circle_center_longitude }
      : null);
    setOuterRadiusKm(zone.circle_outer_radius_m ? String(zone.circle_outer_radius_m / 1000) : "1");
    setForm({
      name: zone.name,
      description: zone.description || "",
      fee: String(zone.delivery_fee_iqd),
      isActive: zone.is_active,
    });
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetForm() {
    setEditingId(null);
    setForm(initialForm);
    setBoundary(null);
    setZoneType("circle");
    setCircleCenter(null);
    const lastRadius = circleZones.reduce((max, item) => Math.max(max, item.circle_outer_radius_m || 0), 0);
    setOuterRadiusKm(String(Math.max(1, (lastRadius + 1000) / 1000)));
    setBoundaryEditorVersion((version) => version + 1);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedOuterRadiusKm = Number(outerRadiusKm);
    if (!validFee || !form.name.trim()) {
      setMessage(t("storeZones.nameFeeInvalid"));
      return;
    }
    if (zoneType === "circle") {
      if (!effectiveCircleCenter) {
        setMessage(t("adminZones.centerRequired"));
        return;
      }
      if (!Number.isFinite(parsedOuterRadiusKm) || parsedOuterRadiusKm <= innerRadiusM / 1000 || parsedOuterRadiusKm > 100) {
        setMessage(t("adminZones.radiusInvalid"));
        return;
      }
    } else if (!boundary || boundary.coordinates?.[0]?.length < 4) {
      setMessage(t("storeZones.polygonPoints"));
      return;
    }

    setSaving(true);
    setMessage("");
    try {
      const supabase = createClient();
      const args = {
        p_name: form.name.trim(),
        p_description: form.description.trim(),
        p_delivery_fee_iqd: fee,
        p_is_active: form.isActive,
        ...(editingId ? { p_zone_id: editingId } : {}),
      };
      if (zoneType === "circle") {
        const { data: savedZoneId, error } = await supabase.rpc("merchant_save_service_zone_circle", {
          ...args,
          p_center_latitude: effectiveCircleCenter!.latitude,
          p_center_longitude: effectiveCircleCenter!.longitude,
          p_outer_radius_m: Math.round(parsedOuterRadiusKm * 1000),
        });
        if (error) throw error;
        if (!savedZoneId) throw new Error(t("adminZones.circleIdMissing"));
        setMessage(editingId ? t("storeZones.circleUpdated") : t("storeZones.circleCreated"));
      } else {
        const { data: savedZoneId, error } = await supabase.rpc("merchant_save_service_zone", {
          ...args,
          p_boundary_geojson: boundary,
        });
        if (error) throw error;
        if (!savedZoneId) throw new Error(t("adminZones.zoneIdMissing"));
        setMessage(editingId ? t("storeZones.polygonUpdated") : t("storeZones.polygonCreated"));
      }
      resetForm();
      if (zoneType === "circle") setOuterRadiusKm(String(Math.round((parsedOuterRadiusKm + 1) * 10) / 10));
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("adminZones.saveError"));
    } finally {
      setSaving(false);
    }
  }

  async function toggleZone(zone: Zone) {
    setSaving(true);
    setMessage("");
    const { error } = await createClient().rpc("merchant_set_service_zone_active", {
      p_zone_id: zone.id,
      p_is_active: !zone.is_active,
    });
    setSaving(false);
    setMessage(error?.message || (zone.is_active ? t("adminZones.deactivated") : t("adminZones.activated")));
    if (!error) await load();
  }

async function deleteZone(zone: Zone) {
    const confirmed = window.confirm(
      `${t("storeZones.deleteConfirm")}${zone.name}${t("storeZones.deleteConfirmEnd")}`
    );
    if (!confirmed) return;

    setSaving(true);
    setMessage("");
    try {
      const { error } = await createClient().rpc("merchant_delete_service_zone", {
        p_zone_id: zone.id,
      });
      if (error) throw new Error(error.message);

      if (editingId === zone.id) {
        const remainingCircleZones = circleZones.filter((item) => item.id !== zone.id);
        const remainingOuterRadius = remainingCircleZones.reduce(
          (max, item) => Math.max(max, item.circle_outer_radius_m || 0),
          0
        );
        setEditingId(null);
        setForm(initialForm);
        setBoundary(null);
        setZoneType("circle");
        setCircleCenter(null);
        setOuterRadiusKm(String(Math.max(1, (remainingOuterRadius + 1000) / 1000)));
        setBoundaryEditorVersion((version) => version + 1);
      }

      setMessage(t("storeZones.deleteSuccess"));
      await load().catch(() => {
        setMessage(t("storeZones.refreshAfterDeleteError"));
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message.toLowerCase() : "";
      if (reason.includes("existing orders") || reason.includes("order history")) {
        setMessage(t("storeZones.inUse"));
      } else if (reason.includes("merchant")) {
        setMessage(t("storeZones.attached"));
      } else if (reason.includes("outermost") || reason.includes("later circular")) {
        setMessage(t("storeZones.outermostOnly"));
      } else {
        setMessage(error instanceof Error ? error.message : t("storeZones.deleteError"));
      }
    } finally {
      setSaving(false);
    }
  }

    const circleZones = useMemo(
    () => zones.filter((zone) => zone.zone_type === "circle").sort((a, b) => (a.circle_ring_order || 0) - (b.circle_ring_order || 0)),
    [zones]
  );
  const editingZone = zones.find((zone) => zone.id === editingId) || null;
  const innerRadiusM = useMemo(() => {
    const ringOrder = editingZone?.zone_type === "circle" ? editingZone.circle_ring_order || 0 : Number.MAX_SAFE_INTEGER;
    return circleZones.reduce((max, item) => item.circle_ring_order !== null && item.circle_ring_order < ringOrder
      ? Math.max(max, item.circle_outer_radius_m || 0) : max, 0);
  }, [circleZones, editingZone]);
  const sharedCircleCenter = circleZones.length > 0 && circleZones[0].circle_center_latitude !== null && circleZones[0].circle_center_longitude !== null
    ? { latitude: circleZones[0].circle_center_latitude, longitude: circleZones[0].circle_center_longitude }
    : null;
  const effectiveCircleCenter = circleCenter || sharedCircleCenter;
  const canChangeCircleCenter = circleZones.length === 0 || (editingZone?.zone_type === "circle" && circleZones.length === 1);
  const activeCount = useMemo(() => zones.filter((zone) => zone.is_active).length, [zones]);

  return (
    <main dir={direction} className="shakh-route-merchant-zones min-h-screen px-4 py-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/dashboard/store" className="font-bold text-shakh-blue">← {t("storeZones.back")}</Link>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-black">{t("storeZones.title")} {merchantName || t("storeZones.store")}</h1>
            <p className="mt-2 text-sm leading-6 text-slate-500">{t("storeZones.subtitle")}</p>
          </div>
          <span className="rounded-full bg-blue-50 px-4 py-2 text-sm font-bold text-shakh-blue">{activeCount} {t("storeZones.activeCount")}</span>
        </div>

        {message && <p role="status" className="mt-5 rounded-xl bg-blue-50 p-4 text-sm text-blue-800">{message}</p>}

        <section className="mt-6 rounded-2xl bg-white p-6 shadow-soft">
          <div className="flex items-center gap-2">
            {editingId ? <Pencil className="text-shakh-orange"/> : <Plus className="text-shakh-orange"/>}
            <h2 className="text-xl font-black">{editingId ? t("storeZones.editTitle") : t("storeZones.addTitle")}</h2>
          </div>
          <form onSubmit={save} className="mt-5 space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-sm font-bold">{t("storeZones.name")}
                <input required maxLength={120} value={form.name} onChange={(event) => setForm((old) => ({ ...old, name: event.target.value }))} placeholder={t("storeZones.namePlaceholder")} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"/>
              </label>
              <label className="block text-sm font-bold">{t("storeZones.description")}
                <input maxLength={500} value={form.description} onChange={(event) => setForm((old) => ({ ...old, description: event.target.value }))} placeholder={t("storeZones.descriptionPlaceholder")} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"/>
              </label>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-sm font-bold">{t("storeZones.deliveryFee")} ({t("currency.iqd")})
                <input required type="number" min="0" step="1" value={form.fee} onChange={(event) => setForm((old) => ({ ...old, fee: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"/>
              </label>
              <div className="rounded-xl bg-blue-50 p-4 text-sm leading-6 text-blue-900">
                {t("storeZones.feeHelp")}
              </div>
            </div>

            {!editingId && (
              <label className="block text-sm font-bold">{t("storeZones.shape")}
                <select value={zoneType} onChange={(event) => setZoneType(event.target.value as "circle" | "polygon")} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3">
                  <option value="circle">{t("adminZones.circle")}</option>
                  <option value="polygon">{t("adminZones.polygon")}</option>
                </select>
              </label>
            )}
            {zoneType === "circle" ? (
              <div className="space-y-3">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl bg-blue-50 p-4">
                    <p className="text-xs font-bold text-blue-800">{t("storeZones.innerStart")}</p>
                    <p className="mt-1 text-xl font-black text-blue-900">{(innerRadiusM / 1000).toFixed(2)} {t("units.km")}</p>
                    <p className="mt-1 text-xs text-blue-700">{t("storeZones.previousEnd")}</p>
                  </div>
                  <label className="block text-sm font-bold">{t("storeZones.outerRadius")}
                    <input type="number" required min={Math.max(0.001, innerRadiusM / 1000 + 0.001)} max="100" step="0.001" value={outerRadiusKm} onChange={(event) => setOuterRadiusKm(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"/>
                  </label>
                </div>
                <ZoneCircleEditor
                  key={`${editingId || "new-circle"}-${canChangeCircleCenter ? "center-editable" : "center-locked"}`}
                  center={effectiveCircleCenter}
                  onChange={setCircleCenter}
                  innerRadiusM={innerRadiusM}
                  outerRadiusM={Math.max(1, Math.round((Number(outerRadiusKm) || 0) * 1000))}
                  allowCenterChange={canChangeCircleCenter}
                />
              </div>
            ) : (
              <ZoneBoundaryEditor key={`${editingId || "new-zone"}-${boundaryEditorVersion}`} initialValue={boundary} onChange={setBoundary} />
            )}

            <label className="flex items-center gap-3 text-sm font-bold">
              <input type="checkbox" checked={form.isActive} onChange={(event) => setForm((old) => ({ ...old, isActive: event.target.checked }))} className="h-4 w-4"/>
              {t("storeZones.activeCheckout")}
            </label>

            <div className="flex flex-wrap gap-2">
              <button disabled={saving || !validFee || !form.name.trim() || (zoneType === "circle" && (!effectiveCircleCenter || Number(outerRadiusKm) * 1000 <= innerRadiusM || Number(outerRadiusKm) > 100)) || (zoneType === "polygon" && (!boundary || boundary.coordinates?.[0]?.length < 4))} className="inline-flex items-center gap-2 rounded-xl bg-shakh-orange px-5 py-3 font-bold text-white disabled:opacity-50">
                <Save size={17}/>{saving ? t("storeZones.saving") : editingId ? t("storeZones.saveChanges") : t("storeZones.add")}
              </button>
              {editingId && <button type="button" onClick={resetForm} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-5 py-3 font-bold text-slate-700"><X size={17}/> {t("storeZones.cancel")}</button>}
            </div>
          </form>
        </section>

        <section className="mt-7">
          <h2 className="text-xl font-black">{t("storeZones.all")} ({zones.length})</h2>
          {loading ? <p className="mt-4 text-sm text-slate-500">{t("storeZones.loading")}</p> : zones.length === 0 ? (
            <p className="mt-4 rounded-2xl bg-white p-8 text-center text-slate-500">{t("storeZones.empty")}</p>
          ) : zones.map((zone) => (
            <article key={zone.id} className="mt-3 rounded-2xl bg-white p-5 shadow-soft">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-black">{zone.name}</h3>
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${zone.is_active ? "bg-green-50 text-green-700" : "bg-slate-100 text-slate-500"}`}>{zone.is_active ? t("storeZones.active") : t("storeZones.inactive")}</span>
                  </div>
                  {zone.description && <p className="mt-1 text-sm text-slate-500">{zone.description}</p>}
                  {zone.zone_type === "circle" ? (
                    <p className="mt-2 text-xs font-bold text-emerald-700">
                      {(() => {
                        const previous = circleZones.filter((item) => (item.circle_ring_order || 0) < (zone.circle_ring_order || 0));
                        const inner = previous.reduce((max, item) => Math.max(max, item.circle_outer_radius_m || 0), 0);
                        return `${t("storeZones.circleRange")} ${(inner / 1000).toFixed(2)} ${locale === "en" ? "to" : locale === "ar" ? "إلى" : "تا"} ${((zone.circle_outer_radius_m || 0) / 1000).toFixed(2)} ${t("units.km")} · ${t("storeZones.sharedCenter")}`;
                      })()}
                    </p>
                  ) : (
                    <p className={`mt-2 text-xs font-bold ${zone.boundary_geojson ? "text-emerald-700" : "text-amber-700"}`}>{zone.boundary_geojson ? t("storeZones.polygonSaved") : t("storeZones.polygonMissing")}</p>
                  )}
                </div>
                <div className="text-left">
                  <p className="text-xs text-slate-500">{t("storeZones.feeLabel")}</p>
                  <b className="text-xl">{zone.delivery_fee_iqd.toLocaleString("en-US")} {t("currency.iqd")}</b>
                </div>
              </div>
              <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                <b className="text-shakh-blue">{t("storeZones.captainLabel")} {merchantName || t("storeZones.store")}</b>
                <p className="mt-1 text-xs leading-5">{t("storeZones.captainHint")}</p>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button disabled={saving} onClick={() => editZone(zone)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 disabled:opacity-50">{t("storeZones.edit")}</button>
                <button disabled={saving} onClick={() => void toggleZone(zone)} className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-bold disabled:opacity-50">{zone.is_active ? t("storeZones.deactivate") : t("storeZones.activate")}</button>
                <button
                  disabled={saving || (zone.zone_type === "circle" && zones.some((item) =>
                    item.zone_type === "circle" &&
                    item.circle_ring_order !== null &&
                    zone.circle_ring_order !== null &&
                    item.circle_ring_order > zone.circle_ring_order
                  ))}
                  title={zone.zone_type === "circle" && zones.some((item) =>
                    item.zone_type === "circle" &&
                    item.circle_ring_order !== null &&
                    zone.circle_ring_order !== null &&
                    item.circle_ring_order > zone.circle_ring_order
                  ) ? t("storeZones.outermostHint") : t("storeZones.delete")}
                  onClick={() => void deleteZone(zone)}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-4 py-2 text-sm font-bold text-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 size={15}/> {t("storeZones.delete")}
                </button>
              </div>
              <p className="mt-2 text-[11px] leading-5 text-slate-400">{t("storeZones.historyWarning")}</p>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
