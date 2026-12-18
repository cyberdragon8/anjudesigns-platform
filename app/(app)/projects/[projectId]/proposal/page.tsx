import type { Metadata } from "next";
import Link from "next/link";
import { ProposalEditor, ProposalStart } from "@/components/projects/proposal-forms";
import { DocumentView } from "@/components/signatures/document-view";
import { SignaturePanel } from "@/components/signatures/signature-panel";
import { PageHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { formatTimestamp } from "@/lib/format";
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

  return (
    <>
      <Link href={`/projects/${project.id}`} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
        {project.name}
      </Link>
      <div className="mt-6">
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
    </>
  );
}
