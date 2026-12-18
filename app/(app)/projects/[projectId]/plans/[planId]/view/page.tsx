import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import Link from "next/link";
import { PlanViewerLoader } from "@/components/plans/plan-viewer-loader";
import { CaptureView } from "@/components/renders/capture-view";
import { PageHeader } from "@/components/shell/page-header";
import { loadPlan } from "@/lib/plans/load";
import { furnitureForPlan } from "@/lib/plans/furniture";
import { layoutForPlan } from "@/lib/plans/placements";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "3D View" };

export default async function PlanViewPage({ params }: { params: Promise<{ projectId: string; planId: string }> }) {
  const { ctx, project, plan } = await loadPlan(params);
  const [{ items: furniture, unsized, unlinked, rooms }, { pieces }] = await Promise.all([furnitureForPlan(ctx.studio.id, project.id, plan.geometry), layoutForPlan(ctx.studio.id, project.id, plan.id, plan.geometry)]);
  const standIns = pieces.filter((p) => !p.size.sized).length;
  const base = `/projects/${project.id}/plans/${plan.id}`;

  return (
    <>
      <Breadcrumbs items={[{ label: "Projects", href: "/projects" }, { label: project.name, href: `/projects/${project.id}` }, { label: plan.name, href: base }, { label: "3D View" }]} />
      <div>
        <PageHeader title="3D View" intro={`${plan.name}, ${project.name}`} route="/projects/[projectId]/plans/[planId]/view" />
      </div>
      {plan.geometry.walls.length === 0 ? (
        <p className="max-w-2xl rounded-2xl border border-dashed border-foreground/15 bg-background/60 px-6 py-8 sm:px-8">
          This plan has no walls yet.{" "}
          <Link href={base} className="underline underline-offset-4">
            Draw or check the plan
          </Link>{" "}
          first.
        </p>
      ) : (
        <>
          {plan.status !== "ready" ? (
            <p className="mb-6 max-w-3xl rounded-2xl bg-brand/10 px-5 py-4 text-sm leading-relaxed">
              This plan has not been checked and saved yet, so the model may not match the real space.{" "}
              <Link href={base} className="font-medium underline underline-offset-4">
                Check the Plan
              </Link>
            </p>
          ) : null}
          <CaptureView projectId={project.id} rooms={rooms}>
            <PlanViewerLoader plan={plan.geometry} furniture={furniture} pieces={pieces} />
          </CaptureView>
          <div className="mt-6 grid max-w-3xl gap-2 text-sm leading-relaxed text-muted-foreground">
            {pieces.length ? (
              <p>
                {pieces.length === 1 ? "1 placed piece is shown as a block at its true size, where you put it on the plan." : `${pieces.length} placed pieces are shown as blocks at their true size, where you put them on the plan.`}{" "}
                {standIns ? `${standIns === 1 ? "1 has" : `${standIns} have`} no size on file, so a stand in size is used and the block is see through.` : ""}
              </p>
            ) : (
              <p>
                {furniture.length === 0 ? "No furniture is shown yet." : furniture.length === 1 ? "1 selected piece is shown as a plain block at its true size." : `${furniture.length} selected pieces are shown as plain blocks at their true size.`}{" "}
                {furniture.length === 0 ? "" : "They are set out in rows until you place them. Open the plan and choose Place Furniture to put each one where it will go."}
              </p>
            )}
            {!pieces.length && unsized.length ? <p>Left out because their size is not recorded in the catalogue: {unsized.join(", ")}.</p> : null}
            {!pieces.length && unlinked.length ? <p>Selections for these rooms are not shown because no space on this plan is linked to them: {unlinked.join(", ")}. Select a room on the plan and choose its project room.</p> : null}
          </div>
        </>
      )}
    </>
  );
}
