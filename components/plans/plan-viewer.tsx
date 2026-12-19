"use client";

import type { SceneFinish } from "@/lib/plans/scene";
import { Walkthrough, type WalkLevel } from "./walkthrough";

// The studio's 3D view of a home: every level, with labels and capture for a render.
export default function PlanViewer({ levels, initialLevelId, finishes = [] }: { levels: WalkLevel[]; initialLevelId?: string; finishes?: SceneFinish[] }) {
  return <Walkthrough levels={levels} initialLevelId={initialLevelId} finishes={finishes} capture labels />;
}
