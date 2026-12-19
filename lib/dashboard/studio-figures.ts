import "server-only";
import { and, count, countDistinct, eq, gte, isNotNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { auditLog, projects, renders, roomSlots, slotOptions } from "@/lib/db/schema";
import { notPractice, notPracticeProject } from "@/lib/learn/practice";
import { dayStart } from "@/lib/reports/data";
import { projectWork } from "./activity";

// The Studio section's extra figures, beside the ones in lib/studio/overview.ts: items chosen on running projects,
// renders made this month, and how much project work the team recorded in the last seven days. Every query is
// scoped to the studio.

const DAY = 24 * 60 * 60 * 1000;

export async function studioFigures(studioId: string, today: string, now: Date) {
  const monthStart = dayStart(`${today.slice(0, 7)}-01`);
  const weekAgo = new Date(now.getTime() - 7 * DAY);
  const [[chosen], [rendered], [team]] = await Promise.all([
    // Items with a chosen product, on projects still running.
    db
      .select({ n: countDistinct(roomSlots.id) })
      .from(roomSlots)
      .innerJoin(projects, and(eq(roomSlots.projectId, projects.id), eq(projects.studioId, studioId), ne(projects.stage, "complete"), notPractice()))
      .innerJoin(slotOptions, and(eq(slotOptions.slotId, roomSlots.id), eq(slotOptions.selected, true)))
      .where(eq(roomSlots.studioId, studioId)),
    db.select({ n: count() }).from(renders).where(and(eq(renders.studioId, studioId), eq(renders.status, "ready"), gte(renders.createdAt, monthStart), notPracticeProject(renders.projectId))),
    db
      .select({ updates: count(), people: countDistinct(auditLog.userId) })
      .from(auditLog)
      .where(and(eq(auditLog.studioId, studioId), isNotNull(auditLog.userId), gte(auditLog.createdAt, weekAgo), or(...projectWork.map((prefix) => sql`${auditLog.action} like ${`${prefix}%`}`)))),
  ]);
  return { selectionsChosen: chosen?.n ?? 0, rendersThisMonth: rendered?.n ?? 0, teamUpdates: team?.updates ?? 0, teamPeople: team?.people ?? 0 };
}
