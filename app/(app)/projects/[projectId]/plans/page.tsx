import type { Metadata } from "next";
import Link from "next/link";
import { NewPlan } from "@/components/plans/plan-forms";
import { PageHeader } from "@/components/shell/page-header";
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
      <Link href={`/projects/${project.id}`} className="text-sm underline underline-offset-4">
        {project.name}
      </Link>
      <div className="mt-6">
        <PageHeader title="Floor Plans" intro="Upload a plan to have it redrawn, check it, then see it in 3D." route="/projects/[projectId]/plans" />
      </div>
      {plans.length ? (
        <ul className="rise mb-14 divide-y divide-border border-y border-border">
          {plans.map((plan) => (
            <li key={plan.id} className="flex flex-wrap items-baseline justify-between gap-4 py-4">
              <span>
                <Link href={`/projects/${project.id}/plans/${plan.id}`} className="font-medium underline-offset-4 hover:underline">
                  {plan.name}
                </Link>
                <span className="text-sm text-muted-foreground">
                  , {statusText[plan.status]}, {plan.geometry.rooms.length === 1 ? "1 room" : `${plan.geometry.rooms.length} rooms`}, updated {formatTimestamp(plan.updatedAt)}
                </span>
              </span>
              {plan.geometry.walls.length && plan.status !== "extracting" ? (
                <Link href={`/projects/${project.id}/plans/${plan.id}/view`} className="text-sm underline underline-offset-4">
                  View in 3D
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <section>
        <h2 className="mb-6 text-2xl">Add a Floor Plan</h2>
        <NewPlan projectId={project.id} />
      </section>
    </>
  );
}
