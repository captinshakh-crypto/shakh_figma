"use client";

import { useEffect, useState } from "react";
import { Facebook, Instagram, Link2, Save, Music2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type SocialLinks = { tiktok_url: string; facebook_url: string; instagram_url: string };
const emptyLinks: SocialLinks = { tiktok_url: "", facebook_url: "", instagram_url: "" };

function validSocialUrl(value: string, host: string) {
  if (!value.trim()) return true;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && (url.hostname === host || url.hostname.endsWith("." + host));
  } catch { return false; }
}

export default function AdminSocialLinksSettings() {
  const [links, setLinks] = useState<SocialLinks>(emptyLinks);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { if (active) setLoading(false); return; }
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
      if (profile?.role !== "super_admin") { if (active) setLoading(false); return; }
      const { data, error } = await supabase.from("platform_settings").select("value").eq("key", "social_links").maybeSingle();
      if (!active) return;
      if (error) setMessage("نەتوانرا لینکەکانی تۆڕە کۆمەڵایەتییەکان بخوێندرێنەوە.");
      else if (data?.value && typeof data.value === "object" && !Array.isArray(data.value)) {
        const value = data.value as Record<string, unknown>;
        setLinks({
          tiktok_url: typeof value.tiktok_url === "string" ? value.tiktok_url : "",
          facebook_url: typeof value.facebook_url === "string" ? value.facebook_url : "",
          instagram_url: typeof value.instagram_url === "string" ? value.instagram_url : "",
        });
      }
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, []);

  async function save() {
    if (!validSocialUrl(links.tiktok_url, "tiktok.com") ||
        !validSocialUrl(links.facebook_url, "facebook.com") ||
        !validSocialUrl(links.instagram_url, "instagram.com")) {
      setMessage("تکایە لینکی دروستی HTTPS بۆ هەر تۆڕێک بنووسە.");
      return;
    }
    setSaving(true); setMessage("");
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setMessage("تکایە دووبارە بچۆرە ژوورەوە."); setSaving(false); return; }
    const value = {
      tiktok_url: links.tiktok_url.trim(),
      facebook_url: links.facebook_url.trim(),
      instagram_url: links.instagram_url.trim(),
    };
    const { error } = await supabase.from("platform_settings").upsert(
      { key: "social_links", value, updated_by: user.id },
      { onConflict: "key" }
    );
    setMessage(error ? "پاشەکەوتکردن سەرکەوتوو نەبوو: " + error.message : "لینکەکانی پشتگیری پاشەکەوت کران.");
    setSaving(false);
  }

  if (loading) return <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">بارکردنی ڕێکخستنەکان...</section>;

  return (
    <section dir="rtl" className="rounded-2xl border border-blue-100 bg-white p-5 shadow-soft sm:p-6">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-blue-50 text-shakh-blue"><Link2 size={21}/></span>
        <div><h2 className="text-lg font-black text-shakh-blue">لینکەکانی پشتگیری و تۆڕە کۆمەڵایەتییەکان</h2><p className="mt-1 text-xs text-slate-500">تەنها سوپەر ئەدمین دەتوانێت ئەم لینکانه‌ بگۆڕێت.</p></div>
      </div>
      <div className="mt-5 grid gap-3 md:grid-cols-3">
        <label className="grid gap-2 text-sm font-bold"><span className="flex items-center gap-2"><Music2 size={16}/> TikTok</span><input dir="ltr" type="url" value={links.tiktok_url} onChange={e=>setLinks(v=>({...v,tiktok_url:e.target.value}))} placeholder="https://www.tiktok.com/@..." className="w-full rounded-xl border border-slate-200 p-3 text-left text-sm font-normal outline-none focus:border-shakh-orange"/></label>
        <label className="grid gap-2 text-sm font-bold"><span className="flex items-center gap-2"><Facebook size={16}/> Facebook</span><input dir="ltr" type="url" value={links.facebook_url} onChange={e=>setLinks(v=>({...v,facebook_url:e.target.value}))} placeholder="https://www.facebook.com/..." className="w-full rounded-xl border border-slate-200 p-3 text-left text-sm font-normal outline-none focus:border-shakh-orange"/></label>
        <label className="grid gap-2 text-sm font-bold"><span className="flex items-center gap-2"><Instagram size={16}/> Instagram</span><input dir="ltr" type="url" value={links.instagram_url} onChange={e=>setLinks(v=>({...v,instagram_url:e.target.value}))} placeholder="https://www.instagram.com/..." className="w-full rounded-xl border border-slate-200 p-3 text-left text-sm font-normal outline-none focus:border-shakh-orange"/></label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" onClick={()=>void save()} disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-shakh-orange px-5 py-3 text-sm font-black text-white disabled:opacity-50"><Save size={16}/>{saving?"پاشەکەوت دەکرێت...":"پاشەکەوتکردنی لینکەکان"}</button>
        {message && <p role="status" className="text-sm text-slate-600">{message}</p>}
      </div>
    </section>
  );
}
