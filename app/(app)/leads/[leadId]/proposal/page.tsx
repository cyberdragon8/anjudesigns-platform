import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ProposalWorkspace } from "@/components/proposals/proposal-workspace";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { routeHelp } from "@/content/help/registry";
import { requirePermission } from "@/lib/auth/session";
import { getFinanceSettings } from "@/lib/finance/queries";
import { leadStatusOf } from "@/lib/leads/queries";
import { isWorkspaceStep, leadInputOf, proposalReadiness } from "@/lib/leads/workspace";
import { findLead, recordTitle } from "@/lib/metadata/records";
import { getProposalSettings, listAgreements } from "@/lib/proposals/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export async function generateMetadata({ params }: { params: Promise<{ leadId: string }> }): Promise<Metadata> {
  return recordTitle("projects.manage", (await params).leadId, findLead, (lead) => `Proposal for ${lead.clientName}`, "Proposal");
}

// The proposal builder for a lead. A draft already started opens at its own address, the proposal page, which shows
// the same workspace. Otherwise the workspace starts a new proposal, or a new version after a decline.
export default async function LeadProposalPage({ params, searchParams }: { params: Promise<{ leadId: string }>; searchParams: Promise<{ step?: string }> }) {
  const ctx = await requirePermission("projects.manage");
  const [{ leadId }, query] = await Promise.all([params, searchParams]);
  const lead = z.uuid().safeParse(leadId).success ? await findLead(ctx.studio.id, leadId) : null;
  if (!lead) notFound();
  const step = isWorkspaceStep(query.step) ? query.step : null;
  const [latest] = await listAgreements(ctx.studio.id, { leadIds: [lead.id] });
  if (latest && (latest.status === "draft" || latest.status === "sent")) redirect(`/proposals/${latest.id}${step ? `?step=${step}` : ""}`);
  if (leadStatusOf(lead) === "signed") redirect(`/leads/${lead.id}`);

  const [settings, finance] = await Promise.all([getProposalSettings(ctx.studio.id), getFinanceSettings(ctx.studio.id)]);
  return (
    <>
      <Breadcrumbs items={[{ label: "Leads", href: "/leads" }, { label: lead.clientName, href: `/leads/${lead.id}` }, { label: "Proposal" }]} />
      <ProposalWorkspace
        title={lead.clientName}
        meta={latest ? "A new version" : "New proposal"}
        helpHref={`/help/${routeHelp["/leads/[leadId]/proposal"]}`}
        lead={{ id: lead.id, values: leadInputOf(lead) }}
        agreement={null}
        settings={settings}
        finance={{
          gstRegistered: finance.gstRegistered,
          depositBps: finance.depositPercentBps,
        }}
        readiness={proposalReadiness(settings)}
        initialStep={step ?? "proposal"}
      />
    </>
  );
}
