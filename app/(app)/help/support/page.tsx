import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page-header";
import { requireContext } from "@/lib/auth/session";
import { SupportForm } from "./support-form";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Contact Support" };

export default async function SupportPage() {
  const ctx = await requireContext();
  return (
    <>
      <PageHeader title="Contact Support" intro="Tell us what you need and we will reply by email." route="/help/support" />
      <SupportForm email={ctx.user.email} />
    </>
  );
}
