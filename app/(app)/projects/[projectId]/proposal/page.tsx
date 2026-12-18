import type { Metadata } from "next";
import Link from "next/link";
import { StartProposal } from "@/components/leads/lead-actions";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { ProposalEditor, ProposalStart } from "@/components/projects/proposal-forms";
import { DocumentView } from "@/components/signatures/document-view";
import { SignaturePanel } from "@/components/signatures/signature-panel";
import { PageHeader } from "@/components/shell/page-header";
import { Panel, PanelList, PanelRow, Pill } from "@/components/ui/panel";
import { formatTimestamp } from "@/lib/format";
import { proposalState, proposalStateDetail, proposalStateLabels, proposalStateTones } from "@/lib/leads/pipeline";
import { formatMoney } from "@/lib/pricing/money";
import { latestRequestByAgreement, listAgreements, requestsForAgreements } from "@/lib/proposals/queries";
import { proposalTypeLabels } from "@/lib/proposals/types";
import { loadProject } from "@/lib/projects/load";
import { getLatestProposal } from "@/lib/projects/queries";
import { signatureLocked } from "@/lib/signatures/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Proposal" };

export default async function ProposalPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const proposal = await getLatestProposal(ctx.studio.id, project.id);
  // Out for signature or signed: shown read only, exactly as the client was sent it.
  const locked = proposal ? await signatureLocked(ctx.studio.id, "proposal", proposal.id) : false;
  // Interior design agreements for this project, including the one a lead signed to start it.
  const agreementRows = await listAgreements(ctx.studio.id, { projectIds: [project.id] });
  const agreementRequests = latestRequestByAgreement(await requestsForAgreements(ctx.studio.id, agreementRows.map((a) => a.id)));
  const now = new Date();
  const agreementsOut = agreementRows.map((a) => {
    const request = agreementRequests.get(a.id) ?? null;
    const state = proposalState(a.status, request, now);
    return { agreement: a, state, detail: proposalStateDetail(state, request) };
  });
  const agreementOpen = agreementsOut.some((r) => ["draft", "sent", "viewed", "expired"].includes(r.state));
  const agreementsPanel = (
    <Panel
      className="rise mt-6"
      title="Interior Design Agreement"
      description="The formal agreement with the design fee, scope and terms, from your Proposal Settings. The client signs it online, and signing can raise the deposit invoice."
      flush={agreementsOut.length > 0}
    >
      {agreementsOut.length ? (
        <PanelList label="Agreements">
          {agreementsOut.map(({ agreement, state, detail }) => (
            <PanelRow key={agreement.id} className="items-start">
              <span className="min-w-0">
                <Link href={`/proposals/${agreement.id}`} className="font-medium underline-offset-4 hover:underline">
                  {proposalTypeLabels[agreement.type]}, Version {agreement.version}
                </Link>
                <span className="mt-0.5 block text-sm text-muted-foreground">{detail}</span>
              </span>
              <span className="flex flex-wrap items-center gap-3">
                {agreement.content.fee.exGstCents ? <span className="text-sm text-muted-foreground">{formatMoney(agreement.content.fee.exGstCents)} + GST</span> : null}
                <Pill tone={proposalStateTones[state]}>{proposalStateLabels[state]}</Pill>
              </span>
            </PanelRow>
          ))}
        </PanelList>
      ) : null}
      {agreementOpen ? null : (
        <div className={agreementsOut.length ? "rounded-b-2xl border-t border-border/70 bg-background/40 px-6 py-6 sm:px-8" : ""}>
          <StartProposal target={{ projectId: project.id }} defaultType={agreementRows[0]?.type ?? null} label="Write an Agreement" />
        </div>
      )}
    </Panel>
  );

  return (
    <>
      <Breadcrumbs items={[{ label: "Projects", href: "/projects" }, { label: project.name, href: `/projects/${project.id}` }, { label: "Proposal" }]} />
      <div>
        <PageHeader title="Proposal" intro={proposal ? `Last saved ${formatTimestamp(proposal.updatedAt)}` : "Write a client proposal from the details in this project."} route="/projects/[projectId]/proposal" />
      </div>
      {proposal ? (
        <>
          <p className="rise -mt-4 mb-6 max-w-3xl rounded-2xl bg-brand/[0.06] px-5 py-4 leading-relaxed ring-1 ring-brand/20 sm:px-6">
            <span className="font-semibold">Read this through before you send it.</span> The draft was written by AI from your project details, and you are responsible for what it promises.
          </p>
          <Panel className="rise">
            {locked ? (
              <>
                <DocumentView document={{ kind: "proposal", title: proposal.content.title, sections: proposal.content.sections }} />
                <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-border/70 pt-6">
                  <a href={`/api/projects/${project.id}/proposals/${proposal.id}/pdf`} className="inline-flex h-10 items-center rounded-full border border-input bg-background px-5 text-sm font-medium transition-colors hover:bg-muted pointer-coarse:h-11">
                    Download PDF
                  </a>
                  <p className="text-sm text-muted-foreground">Locked while it is out for signature or signed.</p>
                </div>
              </>
            ) : (
              // The key resets the editor when a new version is written.
              <ProposalEditor key={proposal.id} projectId={project.id} proposalId={proposal.id} initial={proposal.content} />
            )}
          </Panel>
          <div className="mt-6">
            <SignaturePanel studioId={ctx.studio.id} projectId={project.id} kind="proposal" targetId={proposal.id} />
          </div>
          <details className="group mt-6 rounded-2xl bg-card px-6 py-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:px-8 sm:py-6">
            <summary className="cursor-pointer font-heading text-[1.5rem] leading-tight underline-offset-4 hover:underline">Write a New Version</summary>
            <p className="mb-6 mt-3 max-w-2xl text-muted-foreground">This writes a fresh draft from the current project details. The page then shows the new version.</p>
            <ProposalStart projectId={project.id} isNewVersion />
          </details>
        </>
      ) : (
        <Panel className="rise -mt-4">
          <ProposalStart projectId={project.id} isNewVersion={false} />
        </Panel>
      )}
      {agreementsPanel}
    </>
  );
}
