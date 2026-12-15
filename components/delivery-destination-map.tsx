"use client";

import { ExternalLink, MapPin, Navigation } from "lucide-react";
import { useShakhLanguage } from "@/lib/i18n";

type Props = {
  latitude: number;
  longitude: number;
  address?: string | null;
};

export default function DeliveryDestinationMap({ latitude, longitude, address }: Props) {
  const { t, direction } = useShakhLanguage();
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 || latitude > 90 ||
    longitude < -180 || longitude > 180
  ) return null;

  const mapLatitude = Math.max(-85, Math.min(85, latitude));
  const longitudePadding = 0.008 / Math.max(Math.cos((mapLatitude * Math.PI) / 180), 0.25);
  const latitudePadding = 0.005;
  const bbox = [
    longitude - longitudePadding,
    mapLatitude - latitudePadding,
    longitude + longitudePadding,
    mapLatitude + latitudePadding,
  ].map((value) => value.toFixed(6)).join(",");
  const embedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${mapLatitude.toFixed(6)},${longitude.toFixed(6)}`;
  const mapUrl = `https://www.openstreetmap.org/?mlat=${latitude.toFixed(6)}&mlon=${longitude.toFixed(6)}#map=17/${mapLatitude.toFixed(6)}/${longitude.toFixed(6)}`;
  const wazeUrl = `https://waze.com/ul?ll=${latitude.toFixed(6)},${longitude.toFixed(6)}&navigate=yes`;

  return (
    <section dir={direction} className="overflow-hidden rounded-2xl border border-orange-100 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-orange-100 bg-orange-50/70 p-3">
        <div className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-orange-100 text-shakh-orange"><MapPin size={18}/></span>
          <div>
            <h3 className="text-sm font-black text-slate-900">{t("deliveryMap.title")}</h3>
            <p className="text-[11px] text-slate-500">{t("deliveryMap.savedAtOrder")}</p>
          </div>
        </div>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">{t("deliveryMap.recorded")}</span>
      </div>
      {address && <p className="px-4 pt-3 text-xs leading-6 text-slate-600">{address}</p>}
      <iframe
        title={t("deliveryMap.mapTitle")}
        src={embedUrl}
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        className="mt-3 h-56 w-full border-0 sm:h-64"
      />
      <div className="flex flex-wrap gap-2 p-3">
        <a href={wazeUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-shakh-orange px-3 py-2 text-xs font-bold text-white">
          <Navigation size={15}/> {t("deliveryMap.waze")} <ExternalLink size={12}/>
        </a>
        <a href={mapUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-shakh-blue px-3 py-2 text-xs font-bold text-white">
          <MapPin size={15}/> {t("deliveryMap.openMap")} <ExternalLink size={12}/>
        </a>
      </div>
      <p className="border-t border-slate-100 px-3 py-2 text-[10px] text-slate-400">© OpenStreetMap contributors</p>
    </section>
  );
}
