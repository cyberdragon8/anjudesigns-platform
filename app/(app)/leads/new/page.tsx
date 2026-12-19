import type { Metadata } from "next";
import { ProposalWorkspace } from "@/components/proposals/proposal-workspace";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { routeHelp } from "@/content/help/registry";
import { requirePermission } from "@/lib/auth/session";
import { getFinanceSettings } from "@/lib/finance/queries";
import { isWorkspaceStep, proposalReadiness } from "@/lib/leads/workspace";
import { getProposalSettings } from "@/lib/proposals/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "New Lead" };

// The New Lead and Proposal workspace for someone new: their details, the project, the proposal and sending it,
// with the agreement shown as the client will read it.
export default async function NewLeadPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const [ctx, query] = await Promise.all([requirePermission("projects.manage"), searchParams]);
  const [settings, finance] = await Promise.all([getProposalSettings(ctx.studio.id), getFinanceSettings(ctx.studio.id)]);
  return (
    <>
      <Breadcrumbs items={[{ label: "Leads", href: "/leads" }, { label: "New Lead" }]} />
      <ProposalWorkspace
        title="New Lead"
        helpHref={`/help/${routeHelp["/leads/new"]}`}
        lead={null}
        agreement={null}
        settings={settings}
        finance={{
          gstRegistered: finance.gstRegistered,
          depositBps: finance.depositPercentBps,
        }}
        readiness={proposalReadiness(settings)}
        initialStep={isWorkspaceStep(query.step) ? query.step : "client"}
      />
    </>
  );
}
