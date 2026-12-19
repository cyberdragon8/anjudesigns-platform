import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { getProject } from "./queries";

// The project layout and the page inside it both load the project on the same request, so it is read once.
export const findProject = cache((studioId: string, projectId: string) => getProject(studioId, projectId));

// Loads a project for the signed-in studio, or shows Not Found. Used by every project page.
export async function loadProject(params: Promise<{ projectId: string }>) {
  const ctx = await requirePermission("projects.manage");
  const { projectId } = await params;
  const found = z.uuid().safeParse(projectId).success ? await findProject(ctx.studio.id, projectId) : null;
  if (!found) notFound();
  return { ctx, project: found.project, client: found.client };
}
