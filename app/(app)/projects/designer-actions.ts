"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { projects } from "@/lib/db/schema";
import { listDesigners } from "@/lib/projects/designers";

const input = z.object({ projectId: z.uuid(), userId: z.string().min(1).max(100).nullable() });

/** Puts a designer in charge of a project, or clears it. Only people in this studio's team can be chosen. */
export async function setProjectDesigner(projectId: string, userId: string | null) {
  const ctx = await requirePermission("projects.manage");
  const parsed = input.safeParse({ projectId, userId });
  if (!parsed.success) return { ok: false as const, formError: "Choose a designer from the list." };
  const designers = await listDesigners(ctx.studio.id);
  const chosen = parsed.data.userId ? designers.find((d) => d.id === parsed.data.userId) : null;
  if (parsed.data.userId && !chosen) return { ok: false as const, formError: "That person is not on your team." };
  const updated = await db
    .update(projects)
    .set({ assignedTo: chosen?.id ?? null, updatedAt: new Date() })
    .where(and(eq(projects.studioId, ctx.studio.id), eq(projects.id, parsed.data.projectId)))
    .returning({ id: projects.id });
  if (!updated.length) return { ok: false as const, formError: "That project no longer exists." };
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "project.designer_assigned", targetType: "project", targetId: parsed.data.projectId, meta: { designer: chosen?.name ?? null } });
  revalidatePath(`/projects/${parsed.data.projectId}`, "layout");
  return { ok: true as const, name: chosen?.name ?? null };
}
