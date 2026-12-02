type Props = { size?: number; className?: string };

// The full-size supplied brand artwork is served from this site's versioned SVG icon.
const shakhLogoUrl = "https://www.daim-post.online/icon.svg?v=20261202-shakh-3d";

export function ShakhDeliveryArt({ size = 512, className = "" }: Props) {
  return (
    <div
      className={className}
      style={{
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        borderRadius: size * 0.18,
        backgroundColor: "#f47721",
      }}
    >
      <img src={shakhLogoUrl} width={size} height={size} alt="شاخ ستۆر"
        style={{ width: size, height: size, objectFit: "contain" }} />
    </div>
  );
}
