"use client";

import { useMemo } from "react";
import { PlanScene } from "@/components/plans/plan-scene";
import type { PlanGeometry } from "@/lib/plans/geometry";
import type { Piece } from "@/lib/plans/layout";
import { buildSceneModel, type SceneFinish } from "@/lib/plans/scene";

// The 3D model a panorama is captured from: the shared plan scene, seen from inside, so with ceilings, in midday
// light. Only furniture placed on the plan is drawn (as blocks the image model replaces with the real products).
// Furniture not yet placed is left out, so the model is free to arrange it rather than copy rows of boxes.

export type TourSceneProps = { plan: PlanGeometry; pieces: Piece[]; finishes: SceneFinish[] };

export function TourScene({ plan, pieces, finishes }: TourSceneProps) {
  const model = useMemo(() => buildSceneModel(plan, pieces, finishes), [plan, pieces, finishes]);
  return <PlanScene model={model} showCeiling timeOfDay="midday" />;
}
