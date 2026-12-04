import { ImageResponse } from "next/og";
import { shakhLogoDataUrl } from "@/components/shakh-delivery-art";

export const runtime = "edge";
export const alt = "شاخ ستۆر، بازاڕی ئۆنلاین و گەیاندن";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{
        width: "1200px", height: "630px", display: "flex", position: "relative",
        overflow: "hidden", alignItems: "center", justifyContent: "center",
        gap: 54, padding: 64, boxSizing: "border-box",
        background: "linear-gradient(120deg, #ff9a0a 0%, #f04408 100%)",
        color: "#ffffff", fontFamily: "Arial, Tahoma, sans-serif",
      }}>
        <img src={shakhLogoDataUrl} width="360" height="360" />
        <div dir="rtl" lang="ckb-IQ" style={{ display: "flex", flexDirection: "column", textAlign: "right" }}>
          <div style={{ display: "flex", fontSize: 76, fontWeight: 900, lineHeight: 1.25 }}>شاخ ستۆر</div>
          <div style={{ display: "flex", marginTop: 22, fontSize: 34, fontWeight: 800, color: "#fff0d8" }}>بازاڕی ئۆنلاین و گەیاندن</div>
          <div style={{ display: "flex", marginTop: 26, fontSize: 23, fontWeight: 700, color: "#fff7eb" }}>چێشتخانە  |  سوپەرمارکێت  |  گۆشت و سپیاتی  |  بەقالی</div>
          <div style={{ display: "flex", marginTop: 38, borderRadius: 18, background: "rgba(255,255,255,.18)", padding: "16px 26px", fontSize: 22, fontWeight: 900 }}>DAIM-POST.ONLINE</div>
        </div>
      </div>
    ),
    { ...size }
  );
}
