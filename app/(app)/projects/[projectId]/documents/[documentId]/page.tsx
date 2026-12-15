import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { HelpTip } from "@/components/help-tip";
import { DraftReview, ExtractionWatcher, RetryButton } from "@/components/projects/draft-review";
import { PageHeader } from "@/components/shell/page-header";
import { briefExtractionSchema } from "@/lib/ai/extract-brief";
import { draftFromExtraction } from "@/lib/documents/draft";
import { loadProject } from "@/lib/projects/load";
import { getDocument } from "@/lib/projects/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Review Imported Document" };

export default async function DocumentPage({ params }: { params: Promise<{ projectId: string; documentId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const { documentId } = await params;
  const doc = z.uuid().safeParse(documentId).success ? await getDocument(ctx.studio.id, project.id, documentId) : null;
  if (!doc) notFound();
  const extracted = doc.status === "draft" ? briefExtractionSchema.safeParse(doc.extracted) : null;
  const back = (
    <Link href={`/projects/${project.id}`} className="underline underline-offset-4">
      Go to the Project
    </Link>
  );

  return (
    <>
      <PageHeader title="Review Imported Document" intro={doc.filename} route="/projects/[projectId]/documents/[documentId]" />

      {doc.status === "extracting" ? (
        <div role="status" className="max-w-xl border border-border bg-card p-8">
          <ExtractionWatcher />
          <h2 className="text-3xl">Reading Your Document</h2>
          <p className="mt-3 text-muted-foreground">This usually takes under a minute. The page updates by itself, and you can leave and come back.</p>
          <div className="mt-6 h-1 w-full overflow-hidden bg-muted">
            <div className="h-full w-1/3 animate-pulse bg-foreground" />
          </div>
        </div>
      ) : null}

      {doc.status === "failed" || (doc.status === "draft" && !extracted?.success) ? (
        <div role="alert" className="max-w-xl border border-border bg-card p-8">
          <h2 className="text-3xl">This Document Could Not Be Read</h2>
          <p className="mt-3">{doc.error ?? "The draft came back in a form we could not use."}</p>
          <div className="mt-6 flex items-center gap-5">
            <RetryButton projectId={project.id} documentId={doc.id} />
            {back}
          </div>
        </div>
      ) : null}

      {doc.status === "accepted" ? (
        <div className="max-w-xl border border-border bg-card p-8">
          <h2 className="text-3xl">Already Applied</h2>
          <p className="mb-6 mt-3 text-muted-foreground">The details from this document have been applied to the project.</p>
          {back}
        </div>
      ) : null}

      {doc.status === "draft" && extracted?.success ? (
        <>
          <div className="mb-10 flex max-w-3xl items-start gap-2 border-l-2 border-brand bg-card p-5">
            <p>
              <span className="font-semibold">Check this draft before applying it.</span> It was read from your document by AI and can contain mistakes, especially in names, amounts and dates.
            </p>
            <HelpTip tip="import.draft" />
          </div>
          {extracted.data.openQuestions.length || extracted.data.budget.notes || extracted.data.timeline.notes ? (
            <section className="mb-10 max-w-3xl">
              <h2 className="text-2xl">Worth Asking the Client</h2>
              <ul className="mt-3 list-disc space-y-1 pl-5">
                {extracted.data.openQuestions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
                {extracted.data.budget.notes ? <li>Budget note: {extracted.data.budget.notes}</li> : null}
                {extracted.data.timeline.notes ? <li>Timing note: {extracted.data.timeline.notes}</li> : null}
              </ul>
            </section>
          ) : null}
          <DraftReview projectId={project.id} documentId={doc.id} initial={draftFromExtraction(extracted.data, project.name)} />
        </>
      ) : null}
    </>
  );
}
