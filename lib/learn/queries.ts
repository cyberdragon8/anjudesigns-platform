import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { getStep } from "@/content/learn/modules";
import { db } from "@/lib/db";
import { learnProgress, memberships, users } from "@/lib/db/schema";
import { isMissingTable } from "./db-errors";
import type { ProgressRecord } from "./progress";

export { isMissingTable };

// Reading and saving Learn progress. Every query is scoped to the studio.

export async function progressFor(studioId: string, userId: string): Promise<ProgressRecord[]> {
  try {
    return await db
      .select({ stepId: learnProgress.stepId, completedVersion: learnProgress.completedVersion, completedAt: learnProgress.completedAt })
      .from(learnProgress)
      .where(and(eq(learnProgress.studioId, studioId), eq(learnProgress.userId, userId)));
  } catch (error) {
    if (isMissingTable(error)) return [];
    throw error;
  }
}

/** Marks a step finished at its current version. Finishing it again refreshes the version and the time. */
export async function recordStep(studioId: string, userId: string, stepId: string): Promise<boolean> {
  const step = getStep(stepId);
  if (!step) return false;
  await db
    .insert(learnProgress)
    .values({ studioId, userId, stepId, completedVersion: step.version })
    .onConflictDoUpdate({ target: [learnProgress.userId, learnProgress.stepId], set: { completedVersion: step.version, completedAt: sql`now()`, studioId } });
  return true;
}

/** Everyone in the studio team (not clients) with their finished steps, for the Team page. */
export async function teamProgress(studioId: string) {
  const people = await db
    .select({ id: users.id, name: users.name, role: memberships.role })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.studioId, studioId), sql`${memberships.role} <> 'client'`))
    .orderBy(users.name);
  let rows: (ProgressRecord & { userId: string })[] = [];
  try {
    rows = await db
      .select({ userId: learnProgress.userId, stepId: learnProgress.stepId, completedVersion: learnProgress.completedVersion, completedAt: learnProgress.completedAt })
      .from(learnProgress)
      .where(eq(learnProgress.studioId, studioId));
  } catch (error) {
    if (!isMissingTable(error)) throw error;
  }
  return people.map((p) => ({ ...p, records: rows.filter((r) => r.userId === p.id) }));
}
