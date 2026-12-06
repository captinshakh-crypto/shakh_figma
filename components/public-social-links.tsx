"use client";

import { useEffect, useState } from "react";
import { Facebook, Instagram, Music2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Links = { tiktok_url?: string; facebook_url?: string; instagram_url?: string };

export default function PublicSocialLinks() {
  const [links, setLinks] = useState<Links>({});
  useEffect(() => {
    let active = true;
    createClient().rpc("get_public_social_links").then(({ data }) => {
      if (active && data && typeof data === "object" && !Array.isArray(data)) setLinks(data as Links);
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  const items = [
    { key: "tiktok_url", label: "TikTok", Icon: Music2 },
    { key: "facebook_url", label: "Facebook", Icon: Facebook },
    { key: "instagram_url", label: "Instagram", Icon: Instagram },
  ] as const;
  const visible = items.filter(item => links[item.key]);
  if (!visible.length) return null;
  return <div dir="rtl" className="mx-auto mt-7 flex max-w-3xl flex-wrap justify-center gap-3" aria-label="تۆڕە کۆمەڵایەتییەکانی شاخ">
    {visible.map(({key,label,Icon}) => <a key={key} href={links[key]} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-blue-100 bg-white px-4 py-3 text-sm font-black text-[#0a2d50] shadow-sm transition hover:-translate-y-0.5 hover:border-orange-200 hover:text-[#d95e12]"><Icon size={18}/>{label}</a>)}
  </div>;
}
