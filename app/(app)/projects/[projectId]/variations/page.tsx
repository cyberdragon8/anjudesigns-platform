import { FileDiff } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SectionHeader } from "@/components/shell/page-header";
import { EmptyState, Panel, PanelList, Pill, Stat, StatGrid } from "@/components/ui/panel";
import { formatTimestamp } from "@/lib/format";
import { formatMoney } from "@/lib/pricing/money";
import { loadProject } from "@/lib/projects/load";
import { listVariations } from "@/lib/variations/queries";
import { asStatus, billingState, signedMoney, statusLabels, statusTones, variationsSummary } from "@/lib/variations/totals";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Variations" };

const raise = "inline-flex h-9 items-center rounded-full bg-foreground px-4 text-sm font-medium text-background transition-opacity hover:opacity-90 pointer-coarse:h-11";

export default async function VariationsPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const list = await listVariations(ctx.studio.id, project.id);
  const summary = variationsSummary(list);
  const base = `/projects/${project.id}/variations`;

  return (
    <>
      <SectionHeader title="Variations" intro="Changes to what the client approved. The client approves each one before the schedule changes." route="/projects/[projectId]/variations">
        <Link href={`${base}/new`} className={raise}>
          Raise a Variation
        </Link>
      </SectionHeader>

      <section className="rise" aria-label="Variations summary">
        <StatGrid className="lg:grid-cols-3">
          <Stat
            label="Approved Variations"
            value={signedMoney(summary.approvedCents)}
            sub={summary.approvedCount ? `${summary.approvedCount === 1 ? "1 variation" : `${summary.approvedCount} variations`}, ${signedMoney(summary.approvedExGstCents)} before GST` : "None approved yet"}
          />
          <Stat label="Waiting on the Client" value={summary.waitingCount ? signedMoney(summary.waitingCents) : "None"} sub={summary.waitingCount ? (summary.waitingCount === 1 ? "1 variation sent" : `${summary.waitingCount} variations sent`) : "Nothing is out for approval"} />
          <Stat label="Approved, Not Yet Billed" value={String(summary.unbilledCount)} sub={summary.unbilledCount ? "Open each one to add it to an invoice" : summary.draftCount ? `${summary.draftCount === 1 ? "1 draft" : `${summary.draftCount} drafts`} not sent yet` : "Nothing to bill"} tone={summary.unbilledCount ? "warn" : undefined} />
        </StatGrid>
      </section>

      <section className="rise mt-4" aria-label="Variations">
        {list.length ? (
          <Panel as="div" title="All Variations" description="Newest first. The running total above counts approved variations only." flush>
            <PanelList label="Variations">
              {list.map((v) => {
                const status = asStatus(v.status);
                const billing = billingState(v);
                return (
                  <li key={v.id}>
                    <Link href={`${base}/${v.id}`} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-3 transition-colors hover:bg-muted/40">
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                          <span className="text-[15px] font-medium">
                            Variation {v.number}: {v.title}
                          </span>
                          <Pill tone={statusTones[status]}>{statusLabels[status]}</Pill>
                          {status === "approved" && billing === "invoiced" ? <Pill tone="good">Invoiced</Pill> : null}
                          {status === "approved" && billing === "next_invoice" ? <Pill tone="brand">On the Next Invoice</Pill> : null}
                          {status === "approved" && !v.appliedAt ? <Pill tone="warn">Schedule Not Updated</Pill> : null}
                        </span>
                        <span className="mt-0.5 block text-[13px] text-muted-foreground">
                          {status === "approved" || status === "declined" || status === "cancelled" ? `${statusLabels[status]} ${formatTimestamp(v.decidedAt ?? v.updatedAt)}` : status === "sent" ? `Sent ${formatTimestamp(v.sentAt ?? v.updatedAt)}` : `Raised ${formatTimestamp(v.createdAt)}`}
                        </span>
                      </span>
                      <span className="text-right">
                        <span className="block text-[15px] font-medium tabular-nums">{signedMoney(v.totalCents)}</span>
                        {v.gstRegistered ? <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground">{formatMoney(Math.abs(v.subtotalExGstCents))} before GST</span> : null}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </PanelList>
          </Panel>
        ) : (
          <EmptyState
            icon={FileDiff}
            title="No Variations Yet"
            action={
              <Link href={`${base}/new`} className={raise}>
                Raise a Variation
              </Link>
            }
          >
When an approved item changes or the scope grows, raise a variation so the client sees the change and its price first.
          </EmptyState>
        )}
      </section>
    </>
  );
}
