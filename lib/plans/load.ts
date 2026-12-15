import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { loadProject } from "@/lib/projects/load";
import { getPlan } from "./queries";

export async function loadPlan(params: Promise<{ projectId: string; planId: string }>) {
  const scope = await loadProject(params);
  const { planId } = await params;
  const plan = z.uuid().safeParse(planId).success ? await getPlan(scope.ctx.studio.id, planId) : null;
  if (!plan || plan.projectId !== scope.project.id) notFound();
  return { ...scope, plan };
}
