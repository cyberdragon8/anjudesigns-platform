import { and, desc, eq, inArray, notInArray } from "drizzle-orm";
import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { PayByCard } from "@/components/payments/pay-by-card";
import { PageHeader } from "@/components/shell/page-header";
import { Panel, Pill } from "@/components/ui/panel";
import { requireContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { invoices, presentations, projectMembers, projects } from "@/lib/db/schema";
import { formatDate, formatTimestamp } from "@/lib/format";
import { canPayByCard } from "@/lib/payments/amounts";
import { cardPaymentsEnabled } from "@/lib/payments/stripe";
import { formatMoney } from "@/lib/pricing/money";
import { requestState, requestStateLabels, requestStateTones } from "@/lib/signatures/document";
import { requestsForClient } from "@/lib/signatures/queries";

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
  const cards = cardPaymentsEnabled();
  const toSign = (await requestsForClient(ctx.studio.id, mine.map((m) => m.projectId))).map((r) => ({ ...r, state: requestState(r) })).filter((r) => r.state === "sent" || r.state === "signed");

  return (
    <>
      <PageHeader title="Your Presentations" intro={`From ${ctx.studio.name}. Open one to look through it, leave comments and approve or ask for changes.`} route="/portal" />
      {rows.length ? (
        <ul className="rise grid gap-5 md:grid-cols-2">
          {rows.map((p, i) => (
            <li key={p.id}>
              <Link href={`/present/view/${p.id}`} className={`card-link group relative flex h-full min-h-60 flex-col justify-between gap-10 overflow-hidden rounded-3xl p-7 shadow-[var(--shadow-soft)] sm:p-9 ${i === 0 ? "bg-foreground text-background" : "bg-card ring-1 ring-foreground/[0.06]"}`}>
                {i === 0 ? <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(110%_80%_at_0%_100%,rgb(176_72_43/0.5),transparent_60%)]" /> : null}
                <span className="relative flex items-start justify-between gap-4">
                  <span className={`text-xs font-semibold uppercase tracking-[0.2em] ${i === 0 ? "text-background/75" : "text-brand"}`}>{p.projectName}</span>
                  <span aria-hidden className={`flex size-11 shrink-0 items-center justify-center rounded-full transition-colors ${i === 0 ? "bg-background/10 text-background group-hover:bg-background group-hover:text-foreground" : "bg-background text-brand group-hover:bg-foreground group-hover:text-background"}`}>
                    <ArrowUpRight className="size-5" strokeWidth={1.6} />
                  </span>
                </span>
                <span className="relative">
                  <span className="block break-words font-heading text-[2.25rem] leading-[1.05] sm:text-5xl">{p.title}</span>
                  <span className={`mt-3 block text-sm ${i === 0 ? "text-background/75" : "text-muted-foreground"}`}>{p.publishedAt ? `Shared ${formatTimestamp(p.publishedAt)}` : ""}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="rise rounded-2xl border border-dashed border-foreground/15 bg-card/60 px-6 py-10 sm:px-8">
          <p className="max-w-xl text-[17px] leading-relaxed text-muted-foreground">Nothing has been shared with you yet. You will get an email when your designer shares a presentation.</p>
        </div>
      )}

      {toSign.length ? (
        <section className="rise mt-14" aria-label="Documents to sign">
          <Panel as="div" title="Documents to Sign" description="Read each one and sign it with your name. Signed documents stay here for your records." flush>
            <ul className="divide-y divide-border/70">
              {toSign.map((r) => (
                <li key={r.id}>
                  <Link href={`/portal/signatures/${r.id}`} className="flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-5 transition-colors hover:bg-muted/40 sm:px-8">
                    <span>
                      <span className="font-medium">{r.title}</span>
                      <span className="mt-1 block text-sm text-muted-foreground">
                        {r.projectName}, {r.state === "signed" && r.respondedAt ? `signed ${formatTimestamp(r.respondedAt)}` : `open until ${formatTimestamp(r.expiresAt)}`}
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      <Pill tone={requestStateTones[r.state]}>{r.state === "sent" ? "Waiting for You" : requestStateLabels[r.state]}</Pill>
                      <span className="text-sm font-medium underline underline-offset-4">{r.state === "sent" ? "Read and Sign" : "View"}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </section>
      ) : null}

      {issued.length ? (
        <section className="rise mt-14" aria-label="Your invoices">
          <Panel as="div" title="Your Invoices" description="Amounts include GST." flush>
            <ul className="divide-y divide-border/70">
              {issued.map((invoice) => {
                const owing = invoice.totalCents - invoice.paidCents;
                return (
                  <li key={invoice.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-6 py-5 sm:px-8">
                    <span>
                      <span className="font-medium">
                        {invoice.title}
                        {invoice.number ? `, ${invoice.number}` : ""}
                      </span>
                      <span className="mt-1 block text-sm text-muted-foreground">{invoice.status === "paid" ? "Paid, thank you" : invoice.status === "part_paid" ? `${formatMoney(invoice.paidCents)} paid, ${formatMoney(owing)} due ${formatDate(invoice.dueDate)}` : `Due ${formatDate(invoice.dueDate)}`}</span>
                    </span>
                    <span className="flex flex-wrap items-center justify-end gap-x-5 gap-y-2">
                      <span className="font-heading text-[1.75rem] leading-none">{formatMoney(invoice.totalCents)}</span>
                      {cards && canPayByCard({ status: invoice.status, xeroStatus: invoice.xeroStatus, totalCents: invoice.totalCents, amountPaidCents: invoice.paidCents }) ? (
                        <>
                          {invoice.onlineUrl ? (
                            <a href={invoice.onlineUrl} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center px-2 text-sm underline underline-offset-4">
                              View Invoice
                            </a>
                          ) : null}
                          <PayByCard invoiceId={invoice.id} label={`${invoice.title}${invoice.number ? `, ${invoice.number}` : ""}`} />
                        </>
                      ) : invoice.status !== "paid" && invoice.onlineUrl ? (
                        <a href={invoice.onlineUrl} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center rounded-full bg-foreground px-5 text-sm font-medium text-background transition-opacity hover:opacity-90">
                          View and Pay
                        </a>
                      ) : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </section>
      ) : null}
    </>
  );
}
