import Link from "next/link";

type Props = { size?: "sm" | "md" | "lg"; className?: string; onDark?: boolean };

export default function ShakhBrand({ size = "md", className = "", onDark = false }: Props) {
  const dimensions = size === "lg"
    ? { mark: "h-12 w-12", title: "text-xl", latin: "text-[11px]" }
    : { mark: "h-10 w-10", title: "text-lg", latin: "text-[10px]" };
  const primaryText = onDark ? "text-white" : "text-[#102f49]";
  const latinText = onDark ? "text-[#ffb36f]" : "text-[#f47721]";

  return (
    <Link href="/" aria-label="شاخ ستۆر – SHAKH STORE"
      className={"inline-flex min-w-0 items-center justify-center gap-2 " + className} dir="rtl">
      <span aria-hidden="true"
        className={"grid shrink-0 place-items-center overflow-hidden rounded-[.82rem] bg-white shadow-sm ring-1 ring-orange-200 " + dimensions.mark}>
        <img src="/icon.svg?v=20261202-shakh-3d" alt="" className="h-full w-full object-cover"/>
      </span>
      <span className="min-w-0 text-center leading-none">
        <span lang="ckb-IQ" dir="rtl" className={"block whitespace-nowrap font-black tracking-tight " + primaryText + " " + dimensions.title}>شاخ ستۆر</span>
        <span lang="en" dir="ltr" className={"mt-1 block whitespace-nowrap font-extrabold tracking-[0.18em] " + latinText + " " + dimensions.latin}>SHAKH STORE</span>
      </span>
    </Link>
  );
}
