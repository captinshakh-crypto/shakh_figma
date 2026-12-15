import type { Metadata } from "next";
import PrivacyPolicyContent from "@/components/privacy-policy-content";

export const metadata: Metadata = {
  title: "Privacy policy | Shakh Store",
  description: "How Shakh Store collects, uses, and protects account and location information.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return <PrivacyPolicyContent />;
}
