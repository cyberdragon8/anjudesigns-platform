"use server";

import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { memberships, projectTasks, users } from "@/lib/db/schema";
import { getProject } from "@/lib/projects/queries";
import { getTask, matchOwner } from "@/lib/tasks/queries";
import { taskSchema } from "@/lib/validation/assistants";

const invalid = (error: z.ZodError) => ({ ok: false as const, fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[] | undefined> });
const fail = (formError: string) => ({ ok: false as const, formError });
const uuid = z.uuid();
const gone = fail("That task no longer exists.");

export async function addTask(projectId: string, input: unknown) {
  const parsed = taskSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const ctx = await requirePermission("projects.manage");
  if (!uuid.safeParse(projectId).success || !(await getProject(ctx.studio.id, projectId))) return fail("That project no longer exists.");
  const team = await db
    .select({ id: users.id, name: users.name })
    .from(memberships)
    .innerJoin(users, eq(memberships.userId, users.id))
    .where(and(eq(memberships.studioId, ctx.studio.id), inArray(memberships.role, ["studio_admin", "designer"])));
  const d = parsed.data;
  const [row] = await db
    .insert(projectTasks)
    .values({ studioId: ctx.studio.id, projectId, title: d.title, owner: d.owner || null, ownerUserId: matchOwner(d.owner, team), dueDate: d.dueDate || null, source: "manual", createdBy: ctx.user.id })
    .returning({ id: projectTasks.id });
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "task.added", targetType: "project", targetId: projectId, meta: { title: d.title } });
  return { ok: true as const, id: row.id };
}

export async function setTaskDone(taskId: string, done: boolean) {
  const ctx = await requirePermission("projects.manage");
  if (!uuid.safeParse(taskId).success) return gone;
  const task = await getTask(ctx.studio.id, taskId);
  if (!task) return gone;
  await db
    .update(projectTasks)
    .set({ done, doneAt: done ? new Date() : null })
    .where(and(eq(projectTasks.studioId, ctx.studio.id), eq(projectTasks.id, taskId)));
  if (done) await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "task.done", targetType: "project", targetId: task.projectId, meta: { title: task.title } });
  return { ok: true as const };
}

export async function deleteTask(taskId: string) {
  const ctx = await requirePermission("projects.manage");
  if (!uuid.safeParse(taskId).success) return gone;
  const task = await getTask(ctx.studio.id, taskId);
  if (!task) return gone;
  await db.delete(projectTasks).where(and(eq(projectTasks.studioId, ctx.studio.id), eq(projectTasks.id, taskId)));
  return { ok: true as const };
}
