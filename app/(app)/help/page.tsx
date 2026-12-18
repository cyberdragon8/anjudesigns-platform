import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { articlesFor } from "@/content/help/registry";
import { requireContext } from "@/lib/auth/session";
import { HelpSearch } from "./help-search";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Help Centre" };

export default async function HelpPage() {
  const ctx = await requireContext();
  return (
    <>
      <PageHeader title="Help Centre" intro="Guides for every part of Studio Anju. Look for the question mark beside any field for a quick tip." route="/help-index">
        <Link href="/help/support" className="inline-flex h-10 items-center rounded-full bg-primary px-5 font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/85">
          Contact Support
        </Link>
      </PageHeader>
      <HelpSearch articles={articlesFor(ctx.role)} />
    </>
  );
}
