import type { Metadata } from "next";
import Link from "next/link";
import { ImportPanel } from "@/components/projects/import-panel";
import { SectionHeader } from "@/components/shell/page-header";
import { Panel, PanelList, PanelRow, Pill } from "@/components/ui/panel";
import { formatFileSize, formatTimestamp } from "@/lib/format";
import { documentStatusText, documentStatusTone } from "@/lib/projects/document-status";
import { loadProject } from "@/lib/projects/load";
import { listDocuments } from "@/lib/projects/queries";
import { documentKinds } from "@/lib/validation/projects";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Documents" };

export default async function ProjectDocumentsPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const documents = await listDocuments(ctx.studio.id, project.id);
  const base = `/projects/${project.id}`;

  return (
    <>
      <SectionHeader title="Documents" intro="Proposals, specifications and briefs read into this project. Each one becomes a draft for you to check before anything is applied." route="/projects/[projectId]/documents" />

      {documents.length ? (
        <Panel className="rise mb-6" title="Read Into This Project" description={`${documents.length} ${documents.length === 1 ? "document" : "documents"}, newest first.`} flush>
          <PanelList label="Documents">
            {documents.map((doc) => (
              <PanelRow key={doc.id}>
                <span className="min-w-0">
                  <Link href={`${base}/documents/${doc.id}`} className="inline-flex min-h-11 items-center font-medium break-all underline-offset-4 hover:underline pointer-fine:min-h-0">
                    {doc.filename}
                  </Link>
                  <span className="block text-sm text-muted-foreground">
                    {documentKinds.find((k) => k.value === doc.kind)?.label ?? doc.kind}
                    {doc.sizeBytes && doc.filename !== "Pasted Text" ? `, ${formatFileSize(doc.sizeBytes)}` : ""}, {formatTimestamp(doc.createdAt)}
                  </span>
                </span>
                <Pill tone={documentStatusTone[doc.status]}>{documentStatusText[doc.status]}</Pill>
              </PanelRow>
            ))}
          </PanelList>
        </Panel>
      ) : null}

      <Panel className="rise" title="Import a Proposal or Specification" description="Upload a PDF, Word or text file, or paste the text. AI reads it into a draft of the brief, budget and rooms for you to check.">
        <ImportPanel projectId={project.id} />
      </Panel>
    </>
  );
}
