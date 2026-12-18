import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import Link from "next/link";
import { NewPlan } from "@/components/plans/plan-forms";
import { PageHeader } from "@/components/shell/page-header";
import { Panel, PanelList, PanelRow } from "@/components/ui/panel";
import { formatTimestamp } from "@/lib/format";
import { listPlans } from "@/lib/plans/queries";
import { loadProject } from "@/lib/projects/load";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Floor Plans" };

const statusText = { extracting: "Being read", draft: "Needs checking", ready: "Checked and saved", failed: "Could not be read" };

export default async function PlansPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const plans = await listPlans(ctx.studio.id, project.id);
  return (
    <>
      <Breadcrumbs items={[{ label: "Projects", href: "/projects" }, { label: project.name, href: `/projects/${project.id}` }, { label: "Floor Plans" }]} />
      <div>
        <PageHeader title="Floor Plans" intro="Upload a plan to have it redrawn, check it, then see it in 3D." route="/projects/[projectId]/plans" />
      </div>
      {plans.length ? (
        <div className="rise mb-6 overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
          <PanelList>
            {plans.map((plan) => (
              <PanelRow key={plan.id} className="py-5">
                <span className="min-w-0">
                  <Link href={`/projects/${project.id}/plans/${plan.id}`} className="text-[17px] font-medium underline-offset-4 hover:underline">
                    {plan.name}
                  </Link>
                  <span className="text-sm text-muted-foreground">
                    , {statusText[plan.status]}, {plan.geometry.rooms.length === 1 ? "1 room" : `${plan.geometry.rooms.length} rooms`}, updated {formatTimestamp(plan.updatedAt)}
                  </span>
                </span>
                {plan.geometry.walls.length && plan.status !== "extracting" ? (
                  <Link href={`/projects/${project.id}/plans/${plan.id}/view`} className="inline-flex h-10 items-center rounded-full border border-input px-4 text-sm font-medium transition-colors hover:border-foreground hover:bg-foreground hover:text-background">
                    View in 3D
                  </Link>
                ) : null}
              </PanelRow>
            ))}
          </PanelList>
        </div>
      ) : null}
      <Panel title="Add a Floor Plan" className={plans.length ? undefined : "rise"}>
        <NewPlan projectId={project.id} />
      </Panel>
    </>
  );
}
