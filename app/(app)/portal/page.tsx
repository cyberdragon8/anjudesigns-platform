import { and, desc, eq, inArray, notInArray } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { requireContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { invoices, presentations, projectMembers, projects } from "@/lib/db/schema";
import { formatDate, formatTimestamp } from "@/lib/format";
import { formatMoney } from "@/lib/pricing/money";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Your Presentations" };

// What an invited client sees after signing in: the published presentations for their projects, and nothing else.
export default async function PortalPage() {
  const ctx = await requireContext();
  const mine = await db.select({ projectId: projectMembers.projectId }).from(projectMembers).where(and(eq(projectMembers.studioId, ctx.studio.id), eq(projectMembers.userId, ctx.user.id)));
  const rows = mine.length
    ? await db
        .select({ id: presentations.id, title: presentations.title, publishedAt: presentations.publishedAt, projectName: projects.name })
        .from(presentations)
        .innerJoin(projects, eq(presentations.projectId, projects.id))
        .where(and(eq(presentations.studioId, ctx.studio.id), eq(presentations.status, "published"), inArray(presentations.projectId, mine.map((m) => m.projectId))))
        .orderBy(desc(presentations.publishedAt))
    : [];
  // Invoices the studio has issued for the client's projects. Drafts, including drafts in Xero, are not shown.
  const owed = mine.length
    ? await db
        .select({ id: invoices.id, title: invoices.title, number: invoices.xeroNumber, status: invoices.status, xeroStatus: invoices.xeroStatus, totalCents: invoices.totalCents, paidCents: invoices.amountPaidCents, dueDate: invoices.dueDate, onlineUrl: invoices.onlineUrl })
        .from(invoices)
        .where(and(eq(invoices.studioId, ctx.studio.id), inArray(invoices.projectId, mine.map((m) => m.projectId)), notInArray(invoices.status, ["draft", "voided"])))
        .orderBy(desc(invoices.createdAt))
    : [];
  const issued = owed.filter((i) => i.xeroStatus !== "DRAFT" && i.xeroStatus !== "SUBMITTED");

  return (
    <>
      <PageHeader title="Your Presentations" intro={`From ${ctx.studio.name}. Open one to look through it, leave comments and approve or ask for changes.`} route="/portal" />
      {rows.length ? (
        <ul className="rise divide-y divide-border border-y border-border">
          {rows.map((p) => (
            <li key={p.id}>
              <Link href={`/present/view/${p.id}`} className="group flex flex-wrap items-baseline justify-between gap-4 py-5">
                <span>
                  <span className="font-heading text-2xl group-hover:underline group-hover:underline-offset-4">{p.title}</span>
                  <span className="block text-sm text-muted-foreground">{p.projectName}</span>
                </span>
                <span className="text-sm text-muted-foreground">{p.publishedAt ? `Shared ${formatTimestamp(p.publishedAt)}` : ""}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">Nothing has been shared with you yet. You will get an email when your designer shares a presentation.</p>
      )}

      {issued.length ? (
        <section className="rise mt-16" aria-label="Your invoices">
          <h2 className="mb-4 text-2xl">Your Invoices</h2>
          <ul className="divide-y divide-border border-y border-border">
            {issued.map((invoice) => {
              const owing = invoice.totalCents - invoice.paidCents;
              return (
                <li key={invoice.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 py-5">
                  <span>
                    <span className="font-medium">
                      {invoice.title}
                      {invoice.number ? `, ${invoice.number}` : ""}
                    </span>
                    <span className="block text-sm text-muted-foreground">{invoice.status === "paid" ? "Paid, thank you" : invoice.status === "part_paid" ? `${formatMoney(invoice.paidCents)} paid, ${formatMoney(owing)} due ${formatDate(invoice.dueDate)}` : `Due ${formatDate(invoice.dueDate)}`}</span>
                  </span>
                  <span className="flex items-baseline gap-6">
                    <span className="font-heading text-2xl">{formatMoney(invoice.totalCents)}</span>
                    {invoice.status !== "paid" && invoice.onlineUrl ? (
                      <a href={invoice.onlineUrl} target="_blank" rel="noreferrer" className="text-sm underline underline-offset-4">
                        View and Pay
                      </a>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-sm text-muted-foreground">Amounts include GST.</p>
        </section>
      ) : null}
    </>
  );
}
