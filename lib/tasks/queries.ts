import "server-only";
import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { projectTasks } from "@/lib/db/schema";

// A project's tasks. Every query takes the studio id first and filters on it.

/** Open tasks first, soonest due first with undated ones last, then finished tasks newest first. */
export function listTasks(studioId: string, projectId: string) {
  return db
    .select()
    .from(projectTasks)
    .where(and(eq(projectTasks.studioId, studioId), eq(projectTasks.projectId, projectId)))
    .orderBy(asc(projectTasks.done), sql`${projectTasks.dueDate} asc nulls last`, desc(projectTasks.doneAt), asc(projectTasks.createdAt));
}

export async function getTask(studioId: string, taskId: string) {
  const rows = await db
    .select()
    .from(projectTasks)
    .where(and(eq(projectTasks.studioId, studioId), eq(projectTasks.id, taskId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function countOpenTasks(studioId: string, projectId: string) {
  const [row] = await db
    .select({ n: count() })
    .from(projectTasks)
    .where(and(eq(projectTasks.studioId, studioId), eq(projectTasks.projectId, projectId), eq(projectTasks.done, false)));
  return Number(row?.n ?? 0);
}

/** Matches an owner written as text to a team member by full name or first name, when exactly one fits. */
export function matchOwner(owner: string, team: { id: string; name: string }[]): string | null {
  const wanted = owner.trim().toLowerCase();
  if (!wanted) return null;
  const full = team.filter((t) => t.name.trim().toLowerCase() === wanted);
  if (full.length === 1) return full[0].id;
  const first = team.filter((t) => t.name.trim().toLowerCase().split(/\s+/)[0] === wanted);
  return first.length === 1 ? first[0].id : null;
}
