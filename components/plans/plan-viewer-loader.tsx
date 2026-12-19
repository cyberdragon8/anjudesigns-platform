"use client";

import dynamic from "next/dynamic";
import type { PlanGeometry } from "@/lib/plans/geometry";
import type { Piece } from "@/lib/plans/layout";
import type { SceneFinish } from "@/lib/plans/scene";
import type { FurnitureBlock } from "./plan-viewer";

// The 3D engine only runs in the browser, so it is loaded after the page.
const Viewer = dynamic(() => import("./plan-viewer"), {
  ssr: false,
  loading: () => (
    <div role="status" className="flex aspect-[16/9] w-full animate-pulse items-center motion-reduce:animate-none justify-center rounded-2xl bg-muted text-muted-foreground ring-1 ring-foreground/[0.06]">
      Loading the 3D view
    </div>
  ),
});

export function PlanViewerLoader(props: { plan: PlanGeometry; furniture: FurnitureBlock[]; pieces?: Piece[]; finishes?: SceneFinish[] }) {
  return <Viewer {...props} />;
}
