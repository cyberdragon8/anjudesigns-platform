import type { Metadata } from "next";
import Link from "next/link";
import { PlanViewerLoader } from "@/components/plans/plan-viewer-loader";
import type { FurnitureBlock } from "@/components/plans/plan-viewer";
import { CaptureView } from "@/components/renders/capture-view";
import { PageHeader } from "@/components/shell/page-header";
import { loadPlan } from "@/lib/plans/load";
import { loadSchedule } from "@/lib/selection/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "3D View" };

export default async function PlanViewPage({ params }: { params: Promise<{ projectId: string; planId: string }> }) {
  const { ctx, project, plan } = await loadPlan(params);
  const schedule = await loadSchedule(ctx.studio.id, project.id);
  const base = `/projects/${project.id}/plans/${plan.id}`;

  // Selected products go into the plan room linked to their project room, when their size is known.
  const furniture: FurnitureBlock[] = [];
  const unsized: string[] = [];
  const unlinked = new Set<string>();
  for (const room of schedule.rooms) {
    const planRoom = plan.geometry.rooms.find((r) => r.roomId === room.id);
    for (const slot of room.slots) {
      const chosen = slot.options.find((o) => o.selected);
      if (!chosen) continue;
      if (!planRoom) {
        unlinked.add(room.name);
        continue;
      }
      if (!chosen.widthMm || !chosen.depthMm) {
        unsized.push(chosen.productName);
        continue;
      }
      for (let i = 0; i < Math.min(slot.quantity, 12); i++) furniture.push({ planRoomId: planRoom.id, name: slot.name, widthMm: chosen.widthMm, depthMm: chosen.depthMm, heightMm: chosen.heightMm ?? 750 });
    }
  }

  return (
    <>
      <Link href={base} className="text-sm underline underline-offset-4">
        {plan.name}
      </Link>
      <div className="mt-6">
        <PageHeader title="3D View" intro={`${plan.name}, ${project.name}`} route="/projects/[projectId]/plans/[planId]/view" />
      </div>
      {plan.geometry.walls.length === 0 ? (
        <p>
          This plan has no walls yet.{" "}
          <Link href={base} className="underline underline-offset-4">
            Draw or check the plan
          </Link>{" "}
          first.
        </p>
      ) : (
        <>
          {plan.status !== "ready" ? (
            <p className="mb-6 max-w-3xl border-l-2 border-brand bg-card p-4 text-sm">
              This plan has not been checked and saved yet, so the model may not match the real space.{" "}
              <Link href={base} className="font-medium underline underline-offset-4">
                Check the Plan
              </Link>
            </p>
          ) : null}
          <CaptureView projectId={project.id} rooms={schedule.rooms.map((r) => ({ id: r.id, name: r.name }))}>
            <PlanViewerLoader plan={plan.geometry} furniture={furniture} />
          </CaptureView>
          <div className="mt-6 grid max-w-3xl gap-2 text-sm text-muted-foreground">
            <p>
              {furniture.length === 0 ? "No furniture is shown yet." : furniture.length === 1 ? "1 selected piece is shown as a plain block at its true size." : `${furniture.length} selected pieces are shown as plain blocks at their true size.`} Blocks are placed in rows to show how much room they take up. They are not a furniture layout.
            </p>
            {unsized.length ? <p>Left out because their size is not recorded in the catalogue: {[...new Set(unsized)].join(", ")}.</p> : null}
            {unlinked.size ? <p>Selections for these rooms are not shown because no space on this plan is linked to them: {[...unlinked].join(", ")}. Select a room on the plan and choose its project room.</p> : null}
          </div>
        </>
      )}
    </>
  );
}
