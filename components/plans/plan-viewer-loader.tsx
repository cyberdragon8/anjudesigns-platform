"use client";

import dynamic from "next/dynamic";
import type { PlanGeometry } from "@/lib/plans/geometry";
import type { FurnitureBlock } from "./plan-viewer";

// The 3D engine only runs in the browser, so it is loaded after the page.
const Viewer = dynamic(() => import("./plan-viewer"), {
  ssr: false,
  loading: () => (
    <div role="status" className="flex aspect-[16/9] w-full items-center justify-center border border-border bg-muted text-muted-foreground">
      Loading the 3D view
    </div>
  ),
});

export function PlanViewerLoader(props: { plan: PlanGeometry; furniture: FurnitureBlock[] }) {
  return <Viewer {...props} />;
}
