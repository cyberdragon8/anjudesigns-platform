import "server-only";
import { z } from "zod";
import { requirePermission, type StudioContext } from "@/lib/auth/session";
import { audit } from "@/lib/db/audit";
import { getProject } from "@/lib/projects/queries";
import { getSlot } from "./queries";

// What every schedule action checks first: the person may run projects, and the project and item are in their studio.

const uuid = z.uuid();
export const ids = (...values: string[]) => values.every((v) => uuid.safeParse(v).success);

export const fail = (formError: string) => ({ ok: false as const, formError });
export const invalid = (error: z.ZodError) => ({ ok: false as const, fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[] | undefined> });
export const missing = fail("That project, room or item no longer exists.");

export const log = (ctx: StudioContext, action: string, projectId: string, meta?: Record<string, unknown>) => audit({ studioId: ctx.studio.id, userId: ctx.user.id, action, targetType: "project", targetId: projectId, meta });

export async function projectScope(projectId: string) {
  const ctx = await requirePermission("projects.manage");
  const found = ids(projectId) ? await getProject(ctx.studio.id, projectId) : null;
  return found ? { ctx, project: found.project } : null;
}

export async function slotScope(projectId: string, slotId: string) {
  const s = await projectScope(projectId);
  const found = s && ids(slotId) ? await getSlot(s.ctx.studio.id, projectId, slotId) : null;
  return s && found ? { ...s, slot: found.slot, room: found.room } : null;
}
