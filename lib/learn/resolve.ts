import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import type { LessonStep } from "@/content/learn/types";
import { db } from "@/lib/db";
import { agreements, leads, presentations, projects, renders, rooms } from "@/lib/db/schema";
import { practiceColumn } from "./practice";
import { fillRoute, routeParams } from "./routes";

// Show Me opens a lesson's real page. Pages that belong to a record need one to open, so this picks a sensible
// record in the person's own studio: the Practice Home first, then the most recently worked on project.

async function practiceOrLatestProject(studioId: string): Promise<string | null> {
  const [row] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.studioId, studioId))
    .orderBy(...(practiceColumn() ? [desc(projects.isPractice)] : []), desc(projects.updatedAt))
    .limit(1);
  return row?.id ?? null;
}

/** The address to open for a step, or the nearest page that needs no record when there is nothing to open. */
export async function resolveStepHref(studioId: string, step: LessonStep, preferProjectId?: string | null): Promise<{ href: string; exact: boolean }> {
  const names = routeParams(step.route);
  if (!names.length) return { href: step.route, exact: true };
  const values: Record<string, string | null> = {};
  if (names.includes("projectId")) {
    let projectId: string | null = null;
    if (preferProjectId) {
      const [own] = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.studioId, studioId), eq(projects.id, preferProjectId))).limit(1);
      projectId = own?.id ?? null;
    }
    values.projectId = projectId ?? (await practiceOrLatestProject(studioId));
  }
  const projectId = values.projectId;
  if (names.includes("roomId") && projectId) {
    const [room] = await db.select({ id: rooms.id }).from(rooms).where(and(eq(rooms.studioId, studioId), eq(rooms.projectId, projectId))).orderBy(asc(rooms.createdAt)).limit(1);
    values.roomId = room?.id ?? null;
  }
  if (names.includes("presentationId") && projectId) {
    const [p] = await db.select({ id: presentations.id }).from(presentations).where(and(eq(presentations.studioId, studioId), eq(presentations.projectId, projectId))).orderBy(desc(presentations.updatedAt)).limit(1);
    values.presentationId = p?.id ?? null;
  }
  if (names.includes("renderId") && projectId) {
    const [r] = await db.select({ id: renders.id }).from(renders).where(and(eq(renders.studioId, studioId), eq(renders.projectId, projectId))).orderBy(desc(renders.createdAt)).limit(1);
    values.renderId = r?.id ?? null;
  }
  if (names.includes("leadId")) {
    const [l] = await db.select({ id: leads.id }).from(leads).where(eq(leads.studioId, studioId)).orderBy(desc(leads.updatedAt)).limit(1);
    values.leadId = l?.id ?? null;
  }
  if (names.includes("agreementId")) {
    const [a] = await db.select({ id: agreements.id }).from(agreements).where(eq(agreements.studioId, studioId)).orderBy(desc(agreements.updatedAt)).limit(1);
    values.agreementId = a?.id ?? null;
  }
  const filled = fillRoute(step.route, values);
  if (filled) return { href: filled, exact: true };
  // Nothing to open yet: fall back to the list the record would be in.
  const fallback = step.route.startsWith("/projects/") ? (projectId ? `/projects/${projectId}` : "/projects") : step.route.startsWith("/leads/") ? "/leads" : step.route.startsWith("/proposals/") ? "/leads" : "/dashboard";
  return { href: fallback, exact: false };
}
