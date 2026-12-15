import type { Metadata } from "next";
import Link from "next/link";
import { PlanEditor } from "@/components/plans/plan-editor";
import { DeletePlan, PlanRetry, PlanVersions, PlanWatcher } from "@/components/plans/plan-forms";
import { PageHeader } from "@/components/shell/page-header";
import { formatTimestamp } from "@/lib/format";
import { furnitureForPlan } from "@/lib/plans/furniture";
import { loadPlan } from "@/lib/plans/load";
import { listPlanVersions } from "@/lib/plans/queries";
import { listRooms } from "@/lib/projects/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Floor Plan" };

export default async function PlanPage({ params }: { params: Promise<{ projectId: string; planId: string }> }) {
  const { ctx, project, plan } = await loadPlan(params);
  const [rooms, furniture, versions] = await Promise.all([listRooms(ctx.studio.id, project.id), furnitureForPlan(ctx.studio.id, project.id, plan.geometry), listPlanVersions(ctx.studio.id, plan.id, 12)]);
  const time = new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit", timeZone: "Australia/Brisbane" });
  const base = `/projects/${project.id}/plans`;

  return (
    <>
      <Link href={base} className="text-sm underline underline-offset-4">
        Floor Plans
      </Link>
      <div className="mt-6">
        <PageHeader title={plan.name} intro={plan.status === "ready" ? "Checked and saved." : plan.status === "draft" ? "Check this plan against the original, fix anything that is wrong, then save." : undefined} route="/projects/[projectId]/plans/[planId]">
          {plan.sourcePathname ? (
            <a href={`/api/plans/${plan.id}/source`} target="_blank" rel="noreferrer" className="underline underline-offset-4">
              Open the Original
            </a>
          ) : null}
          {plan.status !== "extracting" && plan.geometry.walls.length ? (
            <Link href={`${base}/${plan.id}/view`} className="bg-primary px-4 py-2 text-primary-foreground">
              View in 3D
            </Link>
          ) : null}
        </PageHeader>
      </div>

      {plan.status === "extracting" ? (
        <div role="status" className="max-w-xl border border-border bg-card p-8">
          <PlanWatcher />
          <h2 className="text-3xl">Reading Your Plan</h2>
          <p className="mt-3 text-muted-foreground">This usually takes under a minute. The page updates by itself, and you can leave and come back.</p>
          <div className="mt-6 h-1 w-full overflow-hidden bg-muted">
            <div className="h-full w-1/3 animate-pulse bg-foreground" />
          </div>
        </div>
      ) : null}

      {plan.status === "failed" ? (
        <div role="alert" className="mb-10 max-w-xl border border-border bg-card p-8">
          <h2 className="text-3xl">This Plan Could Not Be Read</h2>
          <p className="mt-3">{plan.error ?? "Something went wrong reading the plan."}</p>
          <p className="mt-2 text-muted-foreground">You can try again, or draw the walls yourself below.</p>
          <div className="mt-6">
            <PlanRetry projectId={project.id} planId={plan.id} />
          </div>
        </div>
      ) : null}

      {plan.status !== "extracting" ? (
        <>
          {plan.status === "draft" && plan.sourcePathname ? (
            <p className="mb-8 max-w-3xl border-l-2 border-brand bg-card p-5">
              <span className="font-semibold">This plan was redrawn by AI and is a starting point, not a survey.</span> Rooms are drawn as rectangles and positions are approximate. Open the original alongside and correct walls, doors, windows and sizes before relying on it.
            </p>
          ) : null}
          {/* The key resets the editor after a new read of the plan. */}
          <PlanEditor
            key={`${plan.id}-${plan.status}-${plan.updatedAt.getTime()}`}
            projectId={project.id}
            planId={plan.id}
            initialName={plan.name}
            initialGeometry={plan.geometry}
            projectRooms={rooms.map((r) => ({ id: r.id, name: r.name }))}
            scaleConfirmed={plan.scaleConfirmed !== "no"}
            sourceImageUrl={plan.sourcePathname && plan.sourceContentType?.startsWith("image/") ? `/api/plans/${plan.id}/source` : null}
            furnitureItems={furniture.items}
          />
          {versions.length > 1 ? (
            <section className="mt-14 max-w-2xl">
              <h2 className="mb-2 text-2xl">Earlier Versions</h2>
              <p className="mb-4 text-muted-foreground">Every save is kept. Restoring one makes it the current plan, and the plan as it is now stays in this list.</p>
              <PlanVersions projectId={project.id} planId={plan.id} versions={versions.slice(1).map((v) => ({ id: v.id, label: `${formatTimestamp(v.createdAt)} at ${time.format(v.createdAt)}` }))} />
            </section>
          ) : null}
          <div className="mt-14 border-t border-border pt-6">
            <DeletePlan projectId={project.id} planId={plan.id} />
          </div>
        </>
      ) : null}
    </>
  );
}
