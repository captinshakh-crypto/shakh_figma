import type { Metadata } from "next";
import DeleteAccountPageContent from "@/components/delete-account-page-content";

export const metadata: Metadata = {
  title: "Account deletion | Shakh Store",
  description: "Request deletion of your Shakh Store account and associated personal information.",
  alternates: { canonical: "/delete-account" },
  robots: { index: true, follow: true },
};

export default function DeleteAccountPage() {
  return <DeleteAccountPageContent />;
}
