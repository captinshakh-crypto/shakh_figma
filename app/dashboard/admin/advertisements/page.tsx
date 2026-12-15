"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, CalendarClock, Check, Edit3, ImagePlus, Megaphone, Pause, Play, Plus, Save, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Tables } from "@/lib/supabase/database.types";
import AdvertisementStudioControls from "@/components/advertisement-studio-controls";
import { useShakhLanguage } from "@/lib/i18n";

type HeroAd = Tables<"hero_advertisements">;
type AdForm = {
  title: string;
  subtitle: string;
  image_alt: string;
  cta_label: string;
  cta_url: string;
  sort_order: string;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
};

const emptyForm: AdForm = {
  title: "",
  subtitle: "",
  image_alt: "",
  cta_label: "بینینی زیاتر",
  cta_url: "/shop",
  sort_order: "0",
  starts_at: "",
  ends_at: "",
  is_active: false,
};

function toLocalDateTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function fromLocalDateTime(value: string) {
  return value ? new Date(value).toISOString() : null;
}

function normalizeTarget(value: string): string | null {
  const target = value.trim();
  if (!target) return null;

  if (/^https?:\/\//i.test(target)) {
    try {
      const parsed = new URL(target);
      if (!["https:", "http:"].includes(parsed.protocol) || !parsed.hostname) return null;
      return parsed.toString();
    } catch {
      return null;
    }
  }

  if (!target.startsWith("/") || target.startsWith("//") || target.includes("://")) return null;
  try {
    const parsed = new URL(target, "https://shakh.invalid");
    const route = parsed.pathname.toLowerCase().replace(/\/+$/, "") || "/";
    const allowedRoutes = new Set(["/", "/shop", "/cart", "/support", "/login"]);
    if (!allowedRoutes.has(route)) return null;
    return route + parsed.search + parsed.hash;
  } catch {
    return null;
  }
}

function displayDate(value: string | null, locale: string, t: (key: string) => string) {
  if (!value) return t("adminAds.notSpecified");
  return new Date(value).toLocaleString(locale === "ckb" ? "ckb-IQ" : locale === "ar" ? "ar-IQ" : "en-US", { dateStyle: "medium", timeStyle: "short" });
}

export default function AdminHeroAdvertisementsPage() {
  const { t, direction, locale } = useShakhLanguage();
  const [ads, setAds] = useState<HeroAd[]>([]);
  const [form, setForm] = useState<AdForm>(() => ({ ...emptyForm, cta_label: t("adminAds.more") }));
  const [editing, setEditing] = useState<HeroAd | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!selectedFile) {
      setFilePreview(null);
      return;
    }
    const preview = URL.createObjectURL(selectedFile);
    setFilePreview(preview);
    return () => URL.revokeObjectURL(preview);
  }, [selectedFile]);

  async function loadAds(client = createClient()) {
    const { data, error: queryError } = await client
      .from("hero_advertisements")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });
    if (queryError) throw queryError;
    setAds((data || []) as HeroAd[]);
  }

  useEffect(() => {
    let mounted = true;
    async function initialize() {
      try {
        const client = createClient();
        const { data: { user } } = await client.auth.getUser();
        if (!user) {
          window.location.assign("/login");
          return;
        }
        const { data: profile, error: profileError } = await client
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();
        if (profileError) throw profileError;
        if (profile?.role !== "super_admin") {
          window.location.assign("/dashboard");
          return;
        }
        if (!mounted) return;
        setAuthorized(true);
        await loadAds(client);
      } catch (e) {
        if (mounted) setError(e instanceof Error ? e.message : t("adminAds.loadError"));
      } finally {
        if (mounted) setLoading(false);
      }
    }
    void initialize();
    return () => { mounted = false; };
  }, [t]);

  function resetForm() {
    setEditing(null);
    setForm({ ...emptyForm, cta_label: t("adminAds.more") });
    setSelectedFile(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  function startEditing(ad: HeroAd) {
    setEditing(ad);
    setForm({
      title: ad.title,
      subtitle: ad.subtitle || "",
      image_alt: ad.image_alt || "",
      cta_label: ad.cta_label,
      cta_url: ad.cta_url,
      sort_order: String(ad.sort_order),
      starts_at: toLocalDateTime(ad.starts_at),
      ends_at: toLocalDateTime(ad.ends_at),
      is_active: ad.is_active,
    });
    setSelectedFile(null);
    if (fileInput.current) fileInput.current.value = "";
    setError("");
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveAdvertisement(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.title.trim()) {
      setError(t("adminAds.titleRequired"));
      return;
    }
    if (!editing?.image_path && !selectedFile) {
      setError(t("adminAds.imageRequired"));
      return;
    }
    if (selectedFile) {
      const supported = ["image/jpeg", "image/png", "image/webp"].includes(selectedFile.type);
      if (!supported) {
        setError(t("adminAds.imageFormat"));
        return;
      }
      if (selectedFile.size > 8 * 1024 * 1024) {
        setError(t("adminAds.imageTooLarge"));
        return;
      }
    }
    const normalizedTarget = normalizeTarget(form.cta_url);
    if (!normalizedTarget) {
      setError(t("adminAds.linkInvalid"));
      return;
    }
    const startsAt = fromLocalDateTime(form.starts_at);
    const endsAt = fromLocalDateTime(form.ends_at);
    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
      setError(t("adminAds.datesInvalid"));
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    const client = createClient();
    let uploadedPath: string | null = null;
    try {
      const { data: { user } } = await client.auth.getUser();
      if (!user) throw new Error(t("adminAds.sessionExpired"));

      let imagePath = editing?.image_path || "";
      if (selectedFile) {
        const extension = selectedFile.type === "image/jpeg" ? "jpg" : selectedFile.type.split("/")[1];
        uploadedPath = "hero-ads/" + crypto.randomUUID() + "." + extension;
        const { error: uploadError } = await client.storage
          .from("hero-ad-images")
          .upload(uploadedPath, selectedFile, {
            cacheControl: "3600",
            contentType: selectedFile.type,
            upsert: false,
          });
        if (uploadError) throw uploadError;
        imagePath = uploadedPath;
      }

      const payload = {
        title: form.title.trim(),
        subtitle: form.subtitle.trim() || null,
        image_alt: form.image_alt.trim() || form.title.trim(),
        image_path: imagePath,
        cta_label: form.cta_label.trim() || t("adminAds.more"),
        cta_url: normalizedTarget,
        sort_order: Math.max(0, Math.floor(Number(form.sort_order) || 0)),
        starts_at: startsAt,
        ends_at: endsAt,
        is_active: form.is_active,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      };

      if (editing) {
        const { error: updateError } = await client
          .from("hero_advertisements")
          .update(payload)
          .eq("id", editing.id);
        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await client
          .from("hero_advertisements")
          .insert({ ...payload, created_by: user.id });
        if (insertError) throw insertError;
      }

      if (uploadedPath && editing?.image_path) {
        const { error: removeOldError } = await client.storage
          .from("hero-ad-images")
          .remove([editing.image_path]);
        if (removeOldError) setNotice(t("adminAds.imageCleanupWarning"));
      }
      await loadAds(client);
      setNotice(editing ? t("adminAds.updated") : t("adminAds.created"));
      resetForm();
    } catch (e) {
      if (uploadedPath) {
        await client.storage.from("hero-ad-images").remove([uploadedPath]);
      }
      setError(e instanceof Error ? e.message : t("adminAds.saveError"));
    } finally {
      setSaving(false);
    }
  }

  async function toggleAdvertisement(ad: HeroAd) {
    setBusyId(ad.id);
    setError("");
    setNotice("");
    try {
      const client = createClient();
      const { data: { user } } = await client.auth.getUser();
      if (!user) throw new Error(t("adminAds.loginAgain"));
      const { error: updateError } = await client
        .from("hero_advertisements")
        .update({ is_active: !ad.is_active, updated_by: user.id, updated_at: new Date().toISOString() })
        .eq("id", ad.id);
      if (updateError) throw updateError;
      await loadAds(client);
      setNotice(ad.is_active ? t("adminAds.deactivated") : t("adminAds.activated"));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("adminAds.toggleError"));
    } finally {
      setBusyId(null);
    }
  }

  async function deleteAdvertisement(ad: HeroAd) {
    if (!window.confirm(`${t("adminAds.deleteConfirm")}${ad.title}${t("adminAds.deleteConfirmEnd")}`)) return;
    setBusyId(ad.id);
    setError("");
    setNotice("");
    try {
      const client = createClient();
      const { error: deleteError } = await client.from("hero_advertisements").delete().eq("id", ad.id);
      if (deleteError) throw deleteError;
      const { error: imageError } = await client.storage.from("hero-ad-images").remove([ad.image_path]);
      await loadAds(client);
      if (imageError) setNotice(t("adminAds.imageDeleteWarning"));
      else setNotice(t("adminAds.deleted"));
      if (editing?.id === ad.id) resetForm();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("adminAds.deleteError"));
    } finally {
      setBusyId(null);
    }
  }

  function imageUrl(path: string) {
    return createClient().storage.from("hero-ad-images").getPublicUrl(path).data.publicUrl;
  }

  if (loading) return <main dir={direction} className="shakh-route-admin-advertisements min-h-screen px-4 py-10"><div className="mx-auto max-w-6xl rounded-2xl bg-white p-8 text-center text-slate-500">{t("adminAds.loading")}</div></main>;
  if (!authorized) return <main dir={direction} className="min-h-screen px-4 py-10"><div className="mx-auto max-w-6xl rounded-2xl bg-white p-8 text-center text-slate-500">{error || t("adminAds.checkingPermission")}</div></main>;

  return (
    <main dir={direction} className="min-h-screen px-4 py-7 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl">
        <Link href="/dashboard/admin" className="inline-flex items-center gap-2 font-bold text-shakh-blue"><ArrowRight size={17}/> {t("adminAds.back")}</Link>
        <header className="mt-5 flex flex-wrap items-end justify-between gap-4">
          <div dir={direction} className="text-right">
            <span className="inline-flex items-center gap-2 rounded-full bg-orange-50 px-3 py-1.5 text-xs font-black text-orange-700"><Megaphone size={14}/> {t("adminAds.manage")}</span>
            <h1 className="mt-3 text-2xl font-black text-[#0a2d50] sm:text-3xl">{t("adminAds.title")}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-500">{t("adminAds.subtitle")}</p>
          </div>
          <div className="rounded-xl border border-blue-100 bg-white px-4 py-3 text-sm font-bold text-[#0a2d50] shadow-sm">
            <span className="text-[#1769aa]">{ads.filter((ad) => ad.is_active).length}</span> {t("adminAds.activeCount")}
            <span className="mx-2 text-slate-300">|</span>
            <span className="text-slate-500">{ads.length}</span> {t("adminAds.totalCount")}
          </div>
        </header>

        <AdvertisementStudioControls />

        {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800">{error}</p>}
        {notice && <p role="status" className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-semibold text-green-800">{notice}</p>}

        <section className="mt-6 overflow-hidden rounded-3xl border border-blue-100 bg-white shadow-soft">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-[#f7fafe] px-5 py-4" dir={direction}>
            <div><h2 className="font-black text-[#0a2d50]">{editing ? t("adminAds.edit") : t("adminAds.add")}</h2><p className="mt-1 text-xs text-slate-500">{t("adminAds.formHint")}</p></div>
            {editing ? <button type="button" onClick={resetForm} className="inline-flex items-center gap-1 rounded-lg border bg-white px-3 py-2 text-xs font-bold text-slate-600"><X size={14}/> {t("adminAds.cancel")}</button> : <span className="grid h-10 w-10 place-items-center rounded-xl bg-orange-100 text-[#f47721]"><Plus size={20}/></span>}
          </div>
          <form onSubmit={saveAdvertisement} className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_320px]" dir={direction}>
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <label className="shakh-required-label text-sm font-bold text-[#173954] sm:col-span-2">{t("adminAds.adTitle")} *
                <input required maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={t("adminAds.adTitlePlaceholder")} className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900"/>
              </label>
              <label className="text-sm font-bold text-[#173954] sm:col-span-2">{t("adminAds.subtitleLabel")}
                <textarea rows={2} maxLength={300} value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} placeholder={t("adminAds.subtitlePlaceholder")} className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900"/>
              </label>
              <label className="text-sm font-bold text-[#173954]">{t("adminAds.buttonText")}
                <input maxLength={40} value={form.cta_label} onChange={(e) => setForm({ ...form, cta_label: e.target.value })} className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900"/>
              </label>
              <label className="shakh-required-label text-sm font-bold text-[#173954]">{t("adminAds.buttonLink")} *
                <input required value={form.cta_url} onChange={(e) => setForm({ ...form, cta_url: e.target.value })} placeholder={t("adminAds.buttonLinkPlaceholder")} className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 text-left text-sm text-slate-900" dir="ltr"/>
              </label>
              <label className="text-sm font-bold text-[#173954]">{t("adminAds.order")}
                <input type="number" min="0" step="1" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: e.target.value })} className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900"/>
              </label>
              <label className="text-sm font-bold text-[#173954]">{t("adminAds.imageAlt")}
                <input maxLength={160} value={form.image_alt} onChange={(e) => setForm({ ...form, image_alt: e.target.value })} placeholder={t("adminAds.imageAltPlaceholder")} className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900"/>
              </label>
              <label className="text-sm font-bold text-[#173954]">{t("adminAds.startDate")}
                <span className="mt-2 block"><input type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900" dir="ltr"/></span>
              </label>
              <label className="text-sm font-bold text-[#173954]">{t("adminAds.endDate")}
                <span className="mt-2 block"><input type="datetime-local" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900" dir="ltr"/></span>
              </label>
              <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-bold text-[#173954] sm:col-span-2">
                <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="h-5 w-5 accent-orange-500"/>
                {t("adminAds.activeCheckbox")}
              </label>
            </div>

            <div className="min-w-0">
              <label className="shakh-required-label block text-sm font-bold text-[#173954]">{t("adminAds.bannerImage")} * <span className="font-normal text-slate-400">({t("adminAds.fileLimits")})</span></label>
              <div className="mt-2 overflow-hidden rounded-2xl border border-dashed border-blue-200 bg-[#f5f9fd]">
                {filePreview || editing?.image_path ? (
                  <img src={filePreview || imageUrl(editing!.image_path)} alt={t("adminAds.preview")} className="aspect-[16/10] w-full object-cover"/>
                ) : (
                  <div className="grid aspect-[16/10] place-items-center text-center text-slate-400"><div><ImagePlus size={34} className="mx-auto"/><p className="mt-2 text-xs">{t("adminAds.chooseImage")}</p></div></div>
                )}
              </div>
              <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setSelectedFile(e.target.files?.[0] || null)} className="mt-3 block w-full text-xs text-slate-600 file:ml-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:font-bold file:text-blue-800"/>
              {editing && <p className="mt-2 text-[11px] text-slate-400">{t("adminAds.keepImage")}</p>}
              <button type="submit" disabled={saving} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#f47721] px-5 py-3.5 text-sm font-black text-white shadow-md transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60">
                {saving ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/35 border-t-white"/> پاشەکەوتکردن...</> : <><Save size={17}/> {editing ? t("adminAds.saveChanges") : t("adminAds.addAd")}</>}
              </button>
            </div>
          </form>
        </section>

        <section className="mt-7" dir={direction}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-black text-[#0a2d50]">{t("adminAds.list")}</h2><p className="mt-1 text-xs text-slate-500">{t("adminAds.orderHint")}</p></div><span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-black text-blue-800">{ads.length} {t("adminAds.adCount")}</span></div>
          {ads.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500"><Megaphone size={30} className="mx-auto text-slate-300"/><p className="mt-3 font-bold">{t("adminAds.empty")}</p><p className="mt-1 text-xs">{t("adminAds.emptyHint")}</p></div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {ads.map((ad) => (
                <article key={ad.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="relative"><img src={imageUrl(ad.image_path)} alt={ad.image_alt || ad.title} className="aspect-[16/9] w-full object-cover"/><span className={"absolute right-3 top-3 rounded-full px-3 py-1 text-[10px] font-black " + (ad.is_active ? "bg-green-100 text-green-800" : "bg-slate-900/75 text-white")}>{ad.is_active ? t("adminAds.active") : t("adminAds.inactive")}</span><span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-[10px] font-black text-slate-700">#{ad.sort_order}</span></div>
                  <div className="p-4"><h3 className="font-black text-[#0a2d50]">{ad.title}</h3>{ad.subtitle && <p className="mt-1 line-clamp-2 text-xs leading-6 text-slate-500">{ad.subtitle}</p>}<p className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold text-slate-500"><CalendarClock size={13}/> {displayDate(ad.starts_at, locale, t)} – {displayDate(ad.ends_at, locale, t)}</p><p className="mt-1 truncate text-[11px] text-blue-700" dir="ltr">{ad.cta_url}</p></div>
                  <div className="flex flex-wrap gap-2 border-t border-slate-100 p-3">
                    <button type="button" disabled={busyId === ad.id} onClick={() => startEditing(ad)} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-blue-50 px-3 py-2 text-xs font-black text-blue-800 disabled:opacity-50"><Edit3 size={14}/> {t("adminAds.editButton")}</button>
                    <button type="button" disabled={busyId === ad.id} onClick={() => void toggleAdvertisement(ad)} className={"inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-3 py-2 text-xs font-black disabled:opacity-50 " + (ad.is_active ? "bg-amber-50 text-amber-800" : "bg-green-50 text-green-800")}>{ad.is_active ? <><Pause size={14}/> {t("adminAds.deactivate")}</> : <><Play size={14}/> {t("adminAds.activate")}</>}</button>
                    <button type="button" disabled={busyId === ad.id} onClick={() => void deleteAdvertisement(ad)} className="inline-flex items-center justify-center gap-1 rounded-lg bg-red-50 px-3 py-2 text-xs font-black text-red-700 disabled:opacity-50"><Trash2 size={14}/> {t("adminAds.delete")}</button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
