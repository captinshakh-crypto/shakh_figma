import { ImageResponse } from "next/og";
import { shakhLogoDataUrl } from "@/components/shakh-delivery-art";

export const runtime = "edge";
export const alt = "Shakh Store - Online Marketplace and Delivery";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 54,
          padding: 64,
          boxSizing: "border-box",
          background: "linear-gradient(120deg, #ff9a0a 0%, #f04408 100%)",
          color: "#ffffff",
          fontFamily: "Arial",
        }}
      >
        <img src={shakhLogoDataUrl} width="340" height="340" />
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            textAlign: "left",
            maxWidth: 650,
          }}
        >
          <div style={{ display: "flex", fontSize: 76, fontWeight: 900, lineHeight: 1.15 }}>
            SHAKH STORE
          </div>
          <div style={{ display: "flex", marginTop: 24, fontSize: 34, fontWeight: 700, color: "#fff0d8" }}>
            Online Marketplace &amp; Delivery
          </div>
          <div style={{ display: "flex", marginTop: 28, fontSize: 24, fontWeight: 600, color: "#fff7eb" }}>
            Restaurants  |  Supermarkets  |  Grocery  |  Fresh Food
          </div>
          <div
            style={{
              display: "flex",
              alignSelf: "flex-start",
              marginTop: 38,
              borderRadius: 18,
              background: "rgba(255,255,255,.18)",
              padding: "16px 26px",
              fontSize: 22,
              fontWeight: 800,
            }}
          >
            DAIM-POST.ONLINE
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
