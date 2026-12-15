import type { Metadata } from "next";
import SupportPageContent from "@/components/support-page-content";

export const metadata: Metadata = {
  title: "پشتگیری و پەیوەندی",
  description: "پەیوەندی بە تیمی پشتگیری شاخ ستۆر لە ڕێگەی تەلەفۆن و واتسئاپ.",
  alternates: { canonical: "/support" },
};

export default function SupportPage() {
  return <SupportPageContent />;
}
