import "server-only";
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { auditLog, bills, documents, floorPlans, invoices, presentations, projects, proposals, rooms, supplierRequests, suppliers, users } from "@/lib/db/schema";
import { describeActivity, type ActivityItem } from "@/lib/projects/activity-text";

// The studio's latest project activity for the dashboard, in the same words as each project's own timeline, with
// the project's name in front. Built from the audit log. Only work on projects shows: team, security, settings
// and sign in records stay on their own pages.

export const projectWork = ["project.", "room.", "document.", "site_visit.", "inspiration.", "schemes.", "schedule.", "render.", "presentation.", "proposal.", "order.", "invoice.", "bill.", "bills.", "signature.", "plan.", "project_finish."];

export type StudioActivity = ActivityItem & { projectId: string; projectName: string };

export async function studioActivity(studioId: string, opts: { limit: number; canSeeCosts: boolean }): Promise<StudioActivity[]> {
  const rows = await db
    .select({ id: auditLog.id, action: auditLog.action, targetType: auditLog.targetType, targetId: auditLog.targetId, meta: auditLog.meta, createdAt: auditLog.createdAt, actor: users.name })
    .from(auditLog)
    .leftJoin(users, eq(auditLog.userId, users.id))
    .where(and(eq(auditLog.studioId, studioId), or(...projectWork.map((prefix) => sql`${auditLog.action} like ${`${prefix}%`}`))))
    .orderBy(desc(auditLog.createdAt))
    .limit(opts.limit * 5);

  // Entries name their project directly, in their details, or through the thing they are about.
  const direct = (r: (typeof rows)[number]) => (r.targetType === "project" ? r.targetId : typeof r.meta?.projectId === "string" ? r.meta.projectId : null);
  const unresolved = rows.filter((r) => !direct(r) && r.targetId).map((r) => r.targetId as string);
  const owners = new Map<string, string>();
  const labels: Record<string, string> = {};
  const uuids = unresolved.filter((id) => /^[0-9a-f-]{36}$/.test(id));
  if (uuids.length) {
    const found = await Promise.all([
      db.select({ id: presentations.id, projectId: presentations.projectId, label: presentations.title }).from(presentations).where(and(eq(presentations.studioId, studioId), inArray(presentations.id, uuids))),
      db.select({ id: documents.id, projectId: documents.projectId, label: documents.filename }).from(documents).where(and(eq(documents.studioId, studioId), inArray(documents.id, uuids))),
      db.select({ id: proposals.id, projectId: proposals.projectId, label: sql<string | null>`null` }).from(proposals).where(and(eq(proposals.studioId, studioId), inArray(proposals.id, uuids))),
      db
        .select({ id: supplierRequests.id, projectId: supplierRequests.projectId, label: suppliers.name })
        .from(supplierRequests)
        .innerJoin(suppliers, eq(supplierRequests.supplierId, suppliers.id))
        .where(and(eq(supplierRequests.studioId, studioId), inArray(supplierRequests.id, uuids))),
      db.select({ id: invoices.id, projectId: invoices.projectId, label: sql<string | null>`null` }).from(invoices).where(and(eq(invoices.studioId, studioId), inArray(invoices.id, uuids))),
      db.select({ id: bills.id, projectId: bills.projectId, label: sql<string | null>`null` }).from(bills).where(and(eq(bills.studioId, studioId), inArray(bills.id, uuids))),
      db.select({ id: floorPlans.id, projectId: floorPlans.projectId, label: floorPlans.name }).from(floorPlans).where(and(eq(floorPlans.studioId, studioId), inArray(floorPlans.id, uuids))),
    ]);
    for (const row of found.flat()) {
      owners.set(row.id, row.projectId);
      if (row.label && row.label !== "Pasted Text") labels[row.id] = row.label;
    }
  }

  const picked = rows.flatMap((r) => {
    const projectId = direct(r) ?? (r.targetId ? owners.get(r.targetId) : undefined);
    return projectId ? [{ row: r, projectId }] : [];
  });
  const ids = [...new Set(picked.map((p) => p.projectId))];
  if (!ids.length) return [];
  const [projectRows, roomRows] = await Promise.all([
    db.select({ id: projects.id, name: projects.name }).from(projects).where(and(eq(projects.studioId, studioId), inArray(projects.id, ids))),
    db.select({ id: rooms.id, name: rooms.name, projectId: rooms.projectId }).from(rooms).where(and(eq(rooms.studioId, studioId), inArray(rooms.projectId, ids))),
  ]);
  const names = new Map(projectRows.map((p) => [p.id, p.name]));

  return picked
    .filter((p) => names.has(p.projectId))
    .slice(0, opts.limit)
    .map(({ row, projectId }) => ({
      ...describeActivity(row, { projectId, rooms: roomRows.filter((r) => r.projectId === projectId), labels, canSeeCosts: opts.canSeeCosts }),
      projectId,
      projectName: names.get(projectId) as string,
    }));
}
