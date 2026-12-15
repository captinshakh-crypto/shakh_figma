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
  shakh: "200",
  captain: "800",
  isActive: true,
};

export default function ZonesPage() {
  const { t, direction, locale } = useShakhLanguage();
  const [zones, setZones] = useState<Zone[]>([]);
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
  const shakh = Number(form.shakh);
  const captain = Number(form.captain);
  const validAmounts = [fee, shakh, captain].every((value) =>
    Number.isSafeInteger(value) && value >= 0
  );
  const isSplitValid = validAmounts && shakh <= fee && captain === fee - shakh;
  const remaining = validAmounts ? fee - shakh - captain : Number.NaN;

  async function load() {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { window.location.href = "/login"; return; }

    const { data: profile } = await supabase.from("profiles")
      .select("role").eq("id", user.id).single();
    if (profile?.role !== "super_admin") { window.location.href = "/dashboard"; return; }

    const { data, error } = await supabase.from("service_zones")
      .select("id,name,description,delivery_fee_iqd,merchant_id,shakh_delivery_share_iqd,captain_delivery_share_iqd,is_active,boundary_geojson,zone_type,circle_center_latitude,circle_center_longitude,circle_outer_radius_m,circle_ring_order")
      .is("merchant_id", null)
      .order("name");
    if (error) throw error;
    setZones((data || []) as unknown as Zone[]);
    setLoading(false);
  }

  useEffect(() => {
    load().catch(() => { setMessage(t("adminZones.loadError")); setLoading(false); });
  }, [t]);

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
      shakh: String(zone.shakh_delivery_share_iqd),
      captain: String(zone.captain_delivery_share_iqd),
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
    if (!isSplitValid) {
      setMessage(t("adminZones.feeSplitInvalid"));
      return;
    }
    const parsedOuterRadiusKm = Number(outerRadiusKm);
    if (zoneType === "circle") {
      if (!effectiveCircleCenter) {
        setMessage(t("adminZones.centerRequired"));
        return;
      }
      if (!Number.isFinite(parsedOuterRadiusKm) || parsedOuterRadiusKm <= innerRadiusM / 1000 || parsedOuterRadiusKm > 100) {
        setMessage(t("adminZones.radiusInvalid"));
        return;
      }
    }
    setSaving(true);
    setMessage("");
    try {
      const supabase = createClient();
      const args = {
        p_name: form.name.trim(),
        p_description: form.description.trim(),
        p_delivery_fee_iqd: fee,
        p_shakh_share_iqd: shakh,
        p_captain_share_iqd: captain,
        p_is_active: form.isActive,
      };
      if (zoneType === "circle") {
        const circleArgs = {
          ...args,
          ...(editingId ? { p_zone_id: editingId } : {}),
          p_center_latitude: effectiveCircleCenter!.latitude,
          p_center_longitude: effectiveCircleCenter!.longitude,
          p_outer_radius_m: Math.round(parsedOuterRadiusKm * 1000),
        };
        const { data: savedZoneId, error } = await supabase.rpc("admin_save_service_zone_circle", circleArgs);
        if (error) throw error;
        if (!savedZoneId) throw new Error(t("adminZones.circleIdMissing"));
        setMessage(editingId ? t("adminZones.circleUpdated") : t("adminZones.circleCreated"));
      } else {
        const { data: savedZoneId, error } = editingId
          ? await supabase.rpc("admin_save_service_zone", { ...args, p_zone_id: editingId })
          : await supabase.rpc("admin_save_service_zone", args);
        if (error) throw error;
        const zoneId = editingId || savedZoneId;
        if (!zoneId) throw new Error(t("adminZones.zoneIdMissing"));
        const { error: boundaryError } = await supabase.rpc("admin_save_service_zone_boundary", {
          p_zone_id: zoneId,
          p_boundary_geojson: boundary,
        });
        if (boundaryError) throw boundaryError;
        setMessage(editingId ? t("adminZones.polygonUpdated") : t("adminZones.polygonCreated"));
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
    const { error } = await createClient().rpc("admin_save_service_zone", {
      p_zone_id: zone.id,
      p_name: zone.name,
      p_description: zone.description || "",
      p_delivery_fee_iqd: zone.delivery_fee_iqd,
      p_shakh_share_iqd: zone.shakh_delivery_share_iqd,
      p_captain_share_iqd: zone.captain_delivery_share_iqd,
      p_is_active: !zone.is_active,
    });
    setSaving(false);
    setMessage(error?.message || (zone.is_active ? t("adminZones.deactivated") : t("adminZones.activated")));
    if (!error) await load();
  }

async function deleteZone(zone: Zone) {
    const confirmed = window.confirm(
      `${t("adminZones.deleteConfirm")}${zone.name}${t("adminZones.deleteConfirm2")}`
    );
    if (!confirmed) return;

    setSaving(true);
    setMessage("");
    try {
      const { error } = await createClient().rpc("admin_delete_service_zone", {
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

      setMessage(t("adminZones.deleted"));
      await load().catch(() => {
        setMessage(t("adminZones.refreshAfterDeleteError"));
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message.toLowerCase() : "";
      if (reason.includes("existing orders") || reason.includes("order history")) {
        setMessage(t("adminZones.inUse"));
      } else if (reason.includes("merchant")) {
        setMessage(t("adminZones.merchantAttached"));
      } else if (reason.includes("outermost") || reason.includes("later circular")) {
        setMessage(t("adminZones.outermostOnly"));
      } else {
        setMessage(error instanceof Error ? error.message : t("adminZones.deleteError"));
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
    <main dir={direction} className="shakh-route-admin-zones min-h-screen px-4 py-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/dashboard/admin" className="font-bold text-shakh-blue">← {t("adminZones.back")}</Link>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-black">{t("adminZones.title")}</h1>
            <p className="mt-2 text-sm text-slate-500">{t("adminZones.subtitle")}</p>
          </div>
          <span className="rounded-full bg-blue-50 px-4 py-2 text-sm font-bold text-shakh-blue">{activeCount} {t("adminZones.activeCount")}</span>
        </div>

        {message && <p role="status" className="mt-5 rounded-xl bg-blue-50 p-4 text-sm text-blue-800">{message}</p>}

        <section className="mt-6 rounded-2xl bg-white p-6 shadow-soft">
          <div className="flex items-center gap-2">
            {editingId ? <Pencil className="text-shakh-orange"/> : <Plus className="text-shakh-orange"/>}
            <h2 className="text-xl font-black">{editingId ? t("adminZones.editTitle") : t("adminZones.addTitle")}</h2>
          </div>
          <form onSubmit={save} className="mt-5 space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-sm font-bold">{t("adminZones.name")}
                <input required maxLength={120} value={form.name} onChange={(event) => setForm((old) => ({ ...old, name: event.target.value }))} placeholder={t("adminZones.namePlaceholder")} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"/>
              </label>
              <label className="block text-sm font-bold">{t("adminZones.description")}
                <input maxLength={500} value={form.description} onChange={(event) => setForm((old) => ({ ...old, description: event.target.value }))} placeholder={t("adminZones.descriptionPlaceholder")} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"/>
              </label>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <label className="block text-sm font-bold">{t("adminZones.deliveryFee")}
                <input required type="number" min="0" step="1" value={form.fee} onChange={(event) => setForm((old) => ({ ...old, fee: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"/>
              </label>
              <label className="block text-sm font-bold">{t("adminZones.shakhShare")}
                <input required type="number" min="0" step="1" value={form.shakh} onChange={(event) => setForm((old) => ({ ...old, shakh: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"/>
              </label>
              <label className="block text-sm font-bold">{t("adminZones.captainShare")}
                <input required type="number" min="0" step="1" value={form.captain} onChange={(event) => setForm((old) => ({ ...old, captain: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"/>
              </label>
            </div>

            <div className={`rounded-xl p-4 text-sm ${isSplitValid ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-800"}`}>
              <b>{isSplitValid ? t("adminZones.splitValid") : t("adminZones.splitInvalid")}</b>
              <p className="mt-1">
                {t("adminZones.shakhShare")}: {validAmounts ? shakh.toLocaleString("en-US") : "—"} د.ع
                {" · "}
                {t("adminZones.captainShare")}: {validAmounts ? captain.toLocaleString("en-US") : "—"} د.ع
                {" · "}
                {t("adminZones.total")} {validAmounts ? (shakh + captain).toLocaleString("en-US") : "—"} د.ع
              </p>
              {!isSplitValid && <p className="mt-1">{t("adminZones.difference")} {Number.isFinite(remaining) ? remaining.toLocaleString("en-US") : "—"} د.ع؛ {t("adminZones.splitHelp")}</p>}
            </div>

            {!editingId && (
              <label className="block text-sm font-bold">{t("adminZones.zoneType")}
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
                    <p className="text-xs font-bold text-blue-800">{t("adminZones.innerStart")}</p>
                    <p className="mt-1 text-xl font-black text-blue-900">{(innerRadiusM / 1000).toFixed(2)} {t("units.km")}</p>
                    <p className="mt-1 text-xs text-blue-700">{t("adminZones.previousEnd")}</p>
                  </div>
                  <label className="block text-sm font-bold">{t("adminZones.outerRadius")}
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
              ئەم زۆنە چالاک بێت و لە Checkout پیشان بدرێت
            </label>

            <div className="flex flex-wrap gap-2">
              <button disabled={saving || !isSplitValid || !form.name.trim() || (zoneType === "circle" && (!effectiveCircleCenter || Number(outerRadiusKm) * 1000 <= innerRadiusM || Number(outerRadiusKm) > 100))} className="inline-flex items-center gap-2 rounded-xl bg-shakh-orange px-5 py-3 font-bold text-white disabled:opacity-50">
                <Save size={17}/>{saving ? t("adminZones.saving") : editingId ? t("adminZones.saveChanges") : t("adminZones.addZone")}
              </button>
              {editingId && <button type="button" onClick={resetForm} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-5 py-3 font-bold text-slate-700"><X size={17}/> {t("adminZones.cancel")}</button>}
            </div>
          </form>
        </section>

        <section className="mt-7">
          <h2 className="text-xl font-black">{t("adminZones.allZones")} ({zones.length})</h2>
          {loading ? <p className="mt-4 text-sm text-slate-500">{t("adminZones.loading")}</p> : zones.length === 0 ? (
            <p className="mt-4 rounded-2xl bg-white p-8 text-center text-slate-500">{t("adminZones.empty")}</p>
          ) : zones.map((zone) => (
            <article key={zone.id} className="mt-3 rounded-2xl bg-white p-5 shadow-soft">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-black">{zone.name}</h3>
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${zone.is_active ? "bg-green-50 text-green-700" : "bg-slate-100 text-slate-500"}`}>{zone.is_active ? t("adminZones.active") : t("adminZones.inactive")}</span>
                  </div>
                  {zone.description && <p className="mt-1 text-sm text-slate-500">{zone.description}</p>}
                  {zone.zone_type === "circle" ? (
                    <p className="mt-2 text-xs font-bold text-emerald-700">
                      {(() => {
                        const previous = circleZones.filter((item) => (item.circle_ring_order || 0) < (zone.circle_ring_order || 0));
                        const inner = previous.reduce((max, item) => Math.max(max, item.circle_outer_radius_m || 0), 0);
                        return `${t("adminZones.circleRange")} ${(inner / 1000).toFixed(2)} ${locale === "en" ? "to" : locale === "ar" ? "إلى" : "تا"} ${((zone.circle_outer_radius_m || 0) / 1000).toFixed(2)} ${t("units.km")} · ${t("adminZones.sharedCenter")}`;
                      })()}
                    </p>
                  ) : (
                    <p className={`mt-2 text-xs font-bold ${zone.boundary_geojson ? "text-emerald-700" : "text-amber-700"}`}>{zone.boundary_geojson ? t("adminZones.polygonSaved") : t("adminZones.polygonMissing")}</p>
                  )}
                </div>
                <div className="text-left">
                  <p className="text-xs text-slate-500">{t("adminZones.fee")}</p>
                  <b className="text-xl">{zone.delivery_fee_iqd.toLocaleString("en-US")} {t("currency.iqd")}</b>
                </div>
              </div>
              <div className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
                <div><p className="text-xs text-slate-500">{t("adminZones.shakhShare")}</p><b className="text-lg text-shakh-orange">{zone.shakh_delivery_share_iqd.toLocaleString("en-US")} د.ع</b></div>
                <div><p className="text-xs text-slate-500">{t("adminZones.captainShare")}</p><b className="text-lg text-shakh-blue">{zone.captain_delivery_share_iqd.toLocaleString("en-US")} د.ع</b></div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button disabled={saving} onClick={() => editZone(zone)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 disabled:opacity-50">{t("adminZones.edit")}</button>
                <button disabled={saving} onClick={() => void toggleZone(zone)} className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-bold disabled:opacity-50">{zone.is_active ? t("adminZones.deactivate") : t("adminZones.activate")}</button>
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
                  ) ? t("adminZones.deleteOutermostHint") : t("adminZones.deleteZone")}
                  onClick={() => void deleteZone(zone)}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-4 py-2 text-sm font-bold text-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 size={15}/> {t("adminZones.deleteZone")}
                </button>
              </div>
              <p className="mt-2 text-[11px] leading-5 text-slate-400">{t("adminZones.historyWarning")}</p>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
