import type { Metadata } from "next";
import Link from "next/link";
import { MailWorkspace, type MailParams } from "@/components/mail/mail-workspace";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/session";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Mail" };

export default async function MailPage({ searchParams }: { searchParams: Promise<MailParams> }) {
  const ctx = await requirePermission("projects.manage");
  const params = await searchParams;
  return (
    <>
      <PageHeader title="Mail" intro="Every email with clients, suppliers and trades, filed by project and kept out of your own inbox." route="/mail">
        <Link href="/mail/contacts" className="inline-flex h-11 items-center rounded-full px-4 ring-1 ring-foreground/10 transition-colors hover:bg-card pointer-fine:h-10">
          Trade Contacts
        </Link>
        <Link href="/settings/email" className="inline-flex h-11 items-center rounded-full px-4 ring-1 ring-foreground/10 transition-colors hover:bg-card pointer-fine:h-10">
          Email Settings
        </Link>
      </PageHeader>
      <MailWorkspace ctx={ctx} basePath="/mail" params={params} />
    </>
  );
}
