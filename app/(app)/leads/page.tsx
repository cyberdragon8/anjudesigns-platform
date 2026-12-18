import { Handshake, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { LeadBoard } from "@/components/leads/lead-board";
import { AutoRefresh } from "@/components/shell/auto-refresh";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState, Stat, StatGrid } from "@/components/ui/panel";
import { requirePermission } from "@/lib/auth/session";
import { toLeadCard } from "@/lib/leads/cards";
import { pipelineTotals } from "@/lib/leads/pipeline";
import { listLeads } from "@/lib/leads/queries";
import { formatMoney } from "@/lib/pricing/money";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Leads" };

const primaryLink = "inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/85 pointer-coarse:h-11";

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const [ctx, { view }] = await Promise.all([requirePermission("projects.manage"), searchParams]);
  const rows = await listLeads(ctx.studio.id);
  const cards = rows.map(toLeadCard);
  const totals = pipelineTotals(cards.map((c) => ({ status: c.status, budgetCents: c.budgetCents, feeCents: c.feeCents })));
  const out = cards.filter((c) => c.proposal && ["sent", "viewed", "expired"].includes(c.proposal.state)).length;
  const monthAgo = new Date().getTime() - 30 * 24 * 60 * 60 * 1000;
  const signedRecently = cards.filter((c) => c.status === "signed" && Date.parse(c.updatedAt) >= monthAgo).length;

  return (
    <>
      <PageHeader title="Leads" intro="Enquiries before they become projects. Write the proposal, send it to sign, and a signed lead becomes a client and a project by itself." route="/leads">
        <Link href="/leads/new" className={primaryLink}>
          <Plus aria-hidden className="size-4" />
          New Lead
        </Link>
      </PageHeader>

      {cards.length ? (
        <>
          <StatGrid className="rise -mt-4 mb-8 lg:grid-cols-4">
            <Stat label="Open Leads" value={totals.open} sub={`${totals.byStatus.new.count} new, ${totals.byStatus.proposal_drafted.count} drafting`} />
            <Stat label="Proposals Out" value={out} sub="Sent and waiting on a signature" />
            <Stat label="Pipeline Value" value={formatMoney(totals.openFeeCents)} sub="Design fees proposed to open leads, before GST" />
            <Stat label="Signed in 30 Days" value={signedRecently} sub={totals.openBudgetCents ? `${formatMoney(totals.openBudgetCents)} in open client budgets` : "Signed leads become projects"} />
          </StatGrid>
          {out ? <AutoRefresh seconds={45} /> : null}
          <div className="rise" style={{ animationDelay: "60ms" }}>
            <LeadBoard rows={cards} view={view === "list" ? "list" : "board"} />
          </div>
        </>
      ) : (
        <EmptyState
          icon={Handshake}
          title="No Leads Yet"
          action={
            <Link href="/leads/new" className={primaryLink}>
              <Plus aria-hidden className="size-4" />
              New Lead
            </Link>
          }
        >
          Add an enquiry as a lead, or paste the enquiry email and let AI fill in the details. From the lead you write the interior design agreement and send it to sign.
        </EmptyState>
      )}
    </>
  );
}
