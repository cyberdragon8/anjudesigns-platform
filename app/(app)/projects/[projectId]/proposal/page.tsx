import type { Metadata } from "next";
import Link from "next/link";
import { ProposalEditor, ProposalStart } from "@/components/projects/proposal-forms";
import { PageHeader } from "@/components/shell/page-header";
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
      <Link href={`/projects/${project.id}`} className="text-sm underline underline-offset-4">
        {project.name}
      </Link>
      <div className="mt-6">
        <PageHeader title="Proposal" intro={proposal ? `Last saved ${formatTimestamp(proposal.updatedAt)}` : "Write a client proposal from the details in this project."} route="/projects/[projectId]/proposal" />
      </div>
      {proposal ? (
        <>
          <p className="mb-8 max-w-3xl border-l-2 border-brand bg-card p-5">
            <span className="font-semibold">Read this through before you send it.</span> The draft was written by AI from your project details, and you are responsible for what it promises.
          </p>
          {/* The key resets the editor when a new version is written. */}
          <ProposalEditor key={proposal.id} projectId={project.id} proposalId={proposal.id} initial={proposal.content} />
          <details className="mt-14 border-t border-border pt-8">
            <summary className="cursor-pointer font-medium underline underline-offset-4">Write a New Version</summary>
            <p className="mb-6 mt-4 max-w-2xl text-muted-foreground">This writes a fresh draft from the current project details. The page then shows the new version.</p>
            <ProposalStart projectId={project.id} isNewVersion />
          </details>
        </>
      ) : (
        <ProposalStart projectId={project.id} isNewVersion={false} />
      )}
    </>
  );
}
