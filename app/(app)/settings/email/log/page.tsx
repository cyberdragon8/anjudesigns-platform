import { asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { EmailLog } from "@/components/mail/email-log";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { SectionHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { readLogParams } from "@/lib/email/log-view";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Email Log" };

// The whole studio's log. For people who can manage the studio: it shows who was written to and what was said.
export default async function EmailLogPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requirePermission("studio.manage_branding");
  const [raw, list] = await Promise.all([searchParams, db.select({ id: projects.id, name: projects.name }).from(projects).where(eq(projects.studioId, ctx.studio.id)).orderBy(asc(projects.name)).limit(500)]);
  return (
    <>
      <Breadcrumbs items={[{ label: "Email", href: "/settings/email" }, { label: "Email Log" }]} />
      <SectionHeader title="Email Log" intro="Every email and text the platform sent or held back, and whether it arrived." route="/settings/email/log" back={{ href: "/settings/email", label: "Email Settings" }} />
      <EmailLog studioId={ctx.studio.id} basePath="/settings/email/log" params={readLogParams(raw)} projects={list} />
    </>
  );
}
