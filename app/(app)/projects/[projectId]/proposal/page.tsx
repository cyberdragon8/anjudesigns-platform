import type { Metadata } from "next";
import Link from "next/link";
import { ProposalEditor, ProposalStart } from "@/components/projects/proposal-forms";
import { PageHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { formatTimestamp } from "@/lib/format";
import { loadProject } from "@/lib/projects/load";
import { getLatestProposal } from "@/lib/projects/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Proposal" };

export default async function ProposalPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const proposal = await getLatestProposal(ctx.studio.id, project.id);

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
            {/* The key resets the editor when a new version is written. */}
            <ProposalEditor key={proposal.id} projectId={project.id} proposalId={proposal.id} initial={proposal.content} />
          </Panel>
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
