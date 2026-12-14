import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { getProject } from "./queries";

// Loads a project for the signed-in studio, or shows Not Found. Used by every project page.
export async function loadProject(params: Promise<{ projectId: string }>) {
  const ctx = await requirePermission("projects.manage");
  const { projectId } = await params;
  const found = z.uuid().safeParse(projectId).success ? await getProject(ctx.studio.id, projectId) : null;
  if (!found) notFound();
  return { ctx, project: found.project, client: found.client };
}
