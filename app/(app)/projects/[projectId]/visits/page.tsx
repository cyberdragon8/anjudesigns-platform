import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { Footprints } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { StartVisitButton } from "@/components/site-visits/visit-review";
import { EmptyState, Panel, PanelList, PanelRow, Pill } from "@/components/ui/panel";
import { formatTimestamp } from "@/lib/format";
import { loadProject } from "@/lib/projects/load";
import { listVisits } from "@/lib/site-visits/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Site Visits" };

const statusText = { capturing: "In Progress", processing: "Being Read", ready: "Draft Ready to Review", applied: "Applied to Project", failed: "Could Not Be Read" };
const tone = { capturing: "ink", processing: "neutral", ready: "brand", applied: "good", failed: "warn" } as const;

export default async function SiteVisitsPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const visits = await listVisits(ctx.studio.id, project.id);
  const base = `/projects/${project.id}`;

  return (
    <>
      <Breadcrumbs items={[{ label: "Projects", href: "/projects" }, { label: project.name, href: `/projects/${project.id}` }, { label: "Site Visits" }]} />
      <div>
        <PageHeader eyebrow={project.name} title="Site Visits" intro="At the client's home, capture photos, voice notes, notes and measurements on your phone or iPad. AI drafts the brief and rooms for you to check." route="/projects/[projectId]/visits">
          <StartVisitButton projectId={project.id} />
        </PageHeader>
      </div>

      {visits.length ? (
        <Panel title="Past Visits" flush>
          <PanelList label="Site visits">
            {visits.map(({ visit, itemCount }) => (
              <PanelRow key={visit.id}>
                <span className="min-w-0">
                  <Link href={`${base}/visit/${visit.id}`} className="inline-flex min-h-11 items-center font-medium underline-offset-4 hover:underline pointer-fine:min-h-0">
                    {visit.title}
                  </Link>
                  <span className="block text-sm text-muted-foreground">
                    Started {formatTimestamp(visit.startedAt)}, {itemCount} {itemCount === 1 ? "item" : "items"} captured
                  </span>
                  {visit.summary ? <span className="mt-1 block max-w-2xl text-sm leading-relaxed">{visit.summary}</span> : null}
                </span>
                <Pill tone={tone[visit.status]}>{statusText[visit.status]}</Pill>
              </PanelRow>
            ))}
          </PanelList>
        </Panel>
      ) : (
        <EmptyState icon={Footprints} title="No site visits yet">
          Start a visit when you are at the client&apos;s home. Everything you capture is stored privately with this project.
        </EmptyState>
      )}
    </>
  );
}
