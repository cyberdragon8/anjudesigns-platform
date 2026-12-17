import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Deck } from "@/components/presentations/deck";
import { db } from "@/lib/db";
import { projects, studioBranding, studios } from "@/lib/db/schema";
import { getViewer } from "@/lib/presentations/access";
import { loadSections } from "@/lib/presentations/content";

export const instant = false;
export const metadata: Metadata = { title: "Presentation", robots: { index: false, follow: false }, referrer: "no-referrer", appleWebApp: { capable: true, title: "Studio Anju", statusBarStyle: "default" } };

function Unavailable() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-6 py-16">
      <div className="w-full max-w-lg">
        <p className="mb-10 font-heading text-2xl">Studio Anju</p>
        <h1 className="text-4xl">This Presentation Is Not Available</h1>
        <p className="mt-4 text-lg leading-relaxed">It may have been withdrawn, or your access may have ended. If you were sent a link, open it on the device you first used. Otherwise sign in, or ask your designer for a new link.</p>
        <a href="/sign-in" className="mt-8 inline-block underline underline-offset-4">
          Sign In
        </a>
      </div>
    </main>
  );
}

async function View({ params }: { params: Promise<{ presentationId: string }> }) {
  const { presentationId } = await params;
  const access = await getViewer(presentationId);
  if (!access) return <Unavailable />;
  const { presentation, viewer } = access;
  const [[project], [studio], [branding], sections] = await Promise.all([
    db.select({ name: projects.name }).from(projects).where(eq(projects.id, presentation.projectId)).limit(1),
    db.select({ name: studios.name }).from(studios).where(eq(studios.id, presentation.studioId)).limit(1),
    db.select({ logoUrl: studioBranding.logoUrl }).from(studioBranding).where(eq(studioBranding.studioId, presentation.studioId)).limit(1),
    loadSections(presentation.studioId, presentation.projectId, presentation.id),
  ]);
  return (
    <Deck
      presentationId={presentation.id}
      title={presentation.title}
      intro={presentation.intro}
      studioName={studio.name}
      logoUrl={branding?.logoUrl ?? null}
      projectName={project.name}
      viewerName={viewer.name}
      canDecide={viewer.kind !== "studio"}
      preview={viewer.kind === "studio"}
      sections={sections}
    />
  );
}

export default function PresentationViewPage({ params }: { params: Promise<{ presentationId: string }> }) {
  return (
    <Suspense fallback={<div className="flex min-h-dvh items-center justify-center font-heading text-2xl text-muted-foreground">Studio Anju</div>}>
      <View params={params} />
    </Suspense>
  );
}
