import "server-only";
import { and, count, eq, gte, inArray, isNotNull, lt, max, min, ne, or, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { cache } from "react";
import { db } from "@/lib/db";
import {
  auditLog,
  bills,
  clients,
  emailMessages,
  memberships,
  presentationDecisions,
  presentationEvents,
  presentations,
  presentationSections,
  priceSnapshots,
  pricingRules,
  products,
  productVariants,
  projects,
  roomSlots,
  signInEvents,
  slotOptions,
  supplierRequestLines,
  supplierRequests,
  suppliers,
  users,
} from "@/lib/db/schema";
import type { DateRange } from "@/lib/finance/periods";
import { brisbaneDate } from "@/lib/finance/periods";
import { getFinanceSettings, loadStudioFinance } from "@/lib/finance/queries";
import { priceSelection, type PricedItem, type StageChange } from "./figures";
import { addDays } from "./periods";
import { notPractice, notPracticeProject } from "@/lib/learn/practice";

// The records Reports and the dashboard read. Every query filters on the studio. Each loader runs once per request,
// so the hub, a report and its CSV share one read. Trade cost and margin only leave here through pages and routes
// that check "projects.view_costs".

// Brisbane has no daylight saving, so a calendar day there always starts at 00:00 +10:00.
export const dayStart = (date: string) => new Date(`${date}T00:00:00+10:00`);
export const rangeStart = (range: DateRange) => dayStart(range.from);
export const rangeEnd = (range: DateRange) => dayStart(addDays(range.to, 1));
// A timestamp column as its Brisbane calendar day, YYYY-MM-DD.
export const localDay = (column: PgColumn | SQL) => sql<string>`to_char(${column} at time zone 'Australia/Brisbane', 'YYYY-MM-DD')`;
const within = (column: PgColumn, range: DateRange) => and(gte(column, rangeStart(range)), lt(column, rangeEnd(range)));

export const financeData = cache(async (studioId: string) => {
  const [settings, data] = await Promise.all([getFinanceSettings(studioId), loadStudioFinance(studioId)]);
  return { settings, ...data };
});

export type ProjectRow = Awaited<ReturnType<typeof studioProjects>>[number];

export const studioProjects = cache(async (studioId: string) => {
  const [rows, changes] = await Promise.all([
    db
      .select({
        id: projects.id,
        name: projects.name,
        stage: projects.stage,
        clientId: projects.clientId,
        clientName: clients.name,
        budgetCents: projects.budgetCents,
        gstInclusive: projects.gstInclusive,
        targetMarginBps: projects.targetMarginBps,
        startDate: projects.startDate,
        targetDate: projects.targetDate,
        createdBy: projects.createdBy,
        assignedTo: projects.assignedTo,
        createdAt: projects.createdAt,
        updatedAt: projects.updatedAt,
      })
      .from(projects)
      .leftJoin(clients, eq(projects.clientId, clients.id))
      .where(and(eq(projects.studioId, studioId), notPractice())),
    stageChanges(studioId),
  ]);
  return rows.map((p) => {
    const history = changes.get(p.id) ?? [];
    // When it was finished: the last move to Complete, or its last update if the move was not recorded.
    const lastComplete = [...history].reverse().find((c) => c.to === "complete");
    const completedAt = p.stage === "complete" ? (lastComplete?.at ?? p.updatedAt) : null;
    return { ...p, createdOn: brisbaneDate(p.createdAt), completedAt, completedOn: completedAt ? brisbaneDate(completedAt) : null, history };
  });
});

// Every recorded stage change, by project, oldest first: set by hand, or moved on by something that happened.
export const stageChanges = cache(async (studioId: string) => {
  const rows = await db
    .select({ projectId: auditLog.targetId, action: auditLog.action, meta: auditLog.meta, at: auditLog.createdAt })
    .from(auditLog)
    .where(and(eq(auditLog.studioId, studioId), eq(auditLog.targetType, "project"), inArray(auditLog.action, ["project.stage_changed", "project.stage_auto"])))
    .orderBy(auditLog.createdAt);
  const byProject = new Map<string, StageChange[]>();
  for (const row of rows) {
    if (!row.projectId) continue;
    const meta = row.meta ?? {};
    const to = typeof (row.action === "project.stage_auto" ? meta.to : meta.stage) === "string" ? String(row.action === "project.stage_auto" ? meta.to : meta.stage) : null;
    if (!to) continue;
    const from = row.action === "project.stage_auto" && typeof meta.from === "string" ? meta.from : null;
    byProject.set(row.projectId, [...(byProject.get(row.projectId) ?? []), { at: row.at, to, from }]);
  }
  return byProject;
});

// Every selected product on every project, priced the way each project's schedule prices it.
export const selectedItems = cache(async (studioId: string): Promise<PricedItem[]> => {
  const [rows, rules] = await Promise.all([
    db
      .select({
        slotId: roomSlots.id,
        projectId: roomSlots.projectId,
        quantity: roomSlots.quantity,
        sellOverrideCents: roomSlots.sellOverrideCents,
        chosenAt: slotOptions.createdAt,
        variantId: productVariants.id,
        productId: products.id,
        productName: products.name,
        brand: products.brand,
        category: products.category,
        supplierId: suppliers.id,
        supplierName: suppliers.name,
        supplierDiscountBps: suppliers.defaultDiscountBps,
        retailCents: productVariants.retailCents,
        tradeCents: productVariants.tradeCents,
        sellPolicy: projects.sellPolicy,
        sellAdjustBps: projects.sellAdjustBps,
      })
      .from(slotOptions)
      .innerJoin(roomSlots, eq(slotOptions.slotId, roomSlots.id))
      .innerJoin(projects, eq(roomSlots.projectId, projects.id))
      .innerJoin(productVariants, eq(slotOptions.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id))
      .innerJoin(suppliers, eq(products.supplierId, suppliers.id))
      .where(and(eq(slotOptions.studioId, studioId), eq(slotOptions.selected, true), eq(projects.studioId, studioId), notPractice())),
    db.select({ supplierId: pricingRules.supplierId, matchType: pricingRules.matchType, matchValue: pricingRules.matchValue, discountBps: pricingRules.discountBps }).from(pricingRules).where(eq(pricingRules.studioId, studioId)),
  ]);
  return rows.map((row) => priceSelection(row, rules));
});

// Presentations with when they were shared, client opens and decisions, and which items each one asks about.
export const presentationData = cache(async (studioId: string) => {
  const [list, opens, decisions, sections, selected] = await Promise.all([
    db
      .select({ id: presentations.id, projectId: presentations.projectId, title: presentations.title, status: presentations.status, publishedAt: presentations.publishedAt, createdBy: presentations.createdBy })
      .from(presentations)
      .where(and(eq(presentations.studioId, studioId), notPracticeProject(presentations.projectId))),
    db.select({ presentationId: presentationEvents.presentationId, at: presentationEvents.createdAt }).from(presentationEvents).where(and(eq(presentationEvents.studioId, studioId), eq(presentationEvents.kind, "opened"))),
    db
      .select({ presentationId: presentationDecisions.presentationId, sectionId: presentationDecisions.sectionId, slotId: presentationDecisions.slotId, decision: presentationDecisions.decision, createdAt: presentationDecisions.createdAt })
      .from(presentationDecisions)
      .where(eq(presentationDecisions.studioId, studioId)),
    db
      .select({ id: presentationSections.id, presentationId: presentationSections.presentationId, roomId: presentationSections.roomId })
      .from(presentationSections)
      .where(and(eq(presentationSections.studioId, studioId), eq(presentationSections.kind, "items"))),
    db
      .select({ slotId: roomSlots.id, roomId: roomSlots.roomId, projectId: roomSlots.projectId })
      .from(roomSlots)
      .innerJoin(slotOptions, and(eq(slotOptions.slotId, roomSlots.id), eq(slotOptions.selected, true)))
      .where(and(eq(roomSlots.studioId, studioId), notPracticeProject(roomSlots.projectId))),
  ]);
  const published = new Set(list.filter((p) => p.status === "published").map((p) => p.id));
  // The items a client is asked to approve: each selected item in a room shown in a published presentation.
  const items = sections
    .filter((s) => published.has(s.presentationId) && s.roomId)
    .flatMap((s) => selected.filter((slot) => slot.roomId === s.roomId).map((slot) => ({ presentationId: s.presentationId, sectionId: s.id, slotId: slot.slotId, projectId: slot.projectId })));
  return { presentations: list, opens, decisions, items };
});

// Supplier requests with their lines, the supplier's lead time, and when the supplier first replied.
export const orderData = cache(async (studioId: string) => {
  const [requests, lines, replies] = await Promise.all([
    db
      .select({
        id: supplierRequests.id,
        projectId: supplierRequests.projectId,
        supplierId: supplierRequests.supplierId,
        supplierName: suppliers.name,
        leadTimeDays: suppliers.leadTimeDays,
        kind: supplierRequests.kind,
        status: supplierRequests.status,
        poNumber: supplierRequests.poNumber,
        sentAt: supplierRequests.sentAt,
      })
      .from(supplierRequests)
      .innerJoin(suppliers, eq(supplierRequests.supplierId, suppliers.id))
      .where(and(eq(supplierRequests.studioId, studioId), ne(supplierRequests.status, "draft"), notPracticeProject(supplierRequests.projectId))),
    db
      .select({ requestId: supplierRequestLines.requestId, status: supplierRequestLines.status, quantity: supplierRequestLines.quantity, unitCostCents: supplierRequestLines.unitCostCents })
      .from(supplierRequestLines)
      .where(eq(supplierRequestLines.studioId, studioId)),
    db
      .select({ requestId: emailMessages.requestId, at: min(emailMessages.createdAt) })
      .from(emailMessages)
      .where(and(eq(emailMessages.studioId, studioId), eq(emailMessages.direction, "in")))
      .groupBy(emailMessages.requestId),
  ]);
  const firstReply = new Map(replies.flatMap((r) => (r.at ? [[r.requestId, r.at] as const] : [])));
  return requests.map((r) => ({ ...r, lines: lines.filter((l) => l.requestId === r.id), firstReplyAt: firstReply.get(r.id) ?? null }));
});

// Supplier bills by supplier, for spend. Drafts and voided bills are left out by the report, like Finance.
export const supplierBills = cache(async (studioId: string) =>
  db.select({ supplierId: bills.supplierId, status: bills.status, issueDate: bills.issueDate, totalCents: bills.totalCents }).from(bills).where(and(eq(bills.studioId, studioId), notPracticeProject(bills.projectId))),
);

// Price records for these products, so changes in a period can be found.
export async function snapshotsFor(studioId: string, variantIds: string[]) {
  if (!variantIds.length) return [];
  return db
    .select({ variantId: priceSnapshots.variantId, retailCents: priceSnapshots.retailCents, tradeCents: priceSnapshots.tradeCents, capturedAt: priceSnapshots.capturedAt, capturedOn: localDay(priceSnapshots.capturedAt) })
    .from(priceSnapshots)
    .where(and(eq(priceSnapshots.studioId, studioId), inArray(priceSnapshots.variantId, variantIds)));
}

// The studio team (not clients), with when each person last did something.
export const teamMembers = cache(async (studioId: string) => {
  const [people, lastAction, lastSignIn] = await Promise.all([
    db
      .select({ userId: users.id, name: users.name, email: users.email, role: memberships.role })
      .from(memberships)
      .innerJoin(users, eq(memberships.userId, users.id))
      .where(and(eq(memberships.studioId, studioId), ne(memberships.role, "client"))),
    db.select({ userId: auditLog.userId, at: max(auditLog.createdAt) }).from(auditLog).where(and(eq(auditLog.studioId, studioId), isNotNull(auditLog.userId))).groupBy(auditLog.userId),
    db.select({ userId: signInEvents.userId, at: max(signInEvents.at) }).from(signInEvents).where(and(eq(signInEvents.studioId, studioId), eq(signInEvents.success, true))).groupBy(signInEvents.userId),
  ]);
  const latest = (userId: string) => {
    const dates = [lastAction.find((a) => a.userId === userId)?.at, lastSignIn.find((s) => s.userId === userId)?.at].filter((d): d is Date => d instanceof Date);
    return dates.length ? new Date(Math.max(...dates.map((d) => d.getTime()))) : null;
  };
  return people.map((p) => ({ ...p, lastActiveAt: latest(p.userId) }));
});

// Audit entries of some kinds in a range, with who did them, the day, and the project they belong to when known.
export async function auditIn(studioId: string, range: DateRange, actions: string[]) {
  if (!actions.length) return [];
  const rows = await db
    .select({ userId: auditLog.userId, action: auditLog.action, targetType: auditLog.targetType, targetId: auditLog.targetId, meta: auditLog.meta, on: localDay(auditLog.createdAt) })
    .from(auditLog)
    .where(and(eq(auditLog.studioId, studioId), within(auditLog.createdAt, range), inArray(auditLog.action, actions)));
  return rows.map((r) => ({ ...r, projectId: r.targetType === "project" ? r.targetId : typeof r.meta?.projectId === "string" ? r.meta.projectId : null }));
}

// The projects each person worked on in a range: anything they did that is recorded against a project.
export async function projectsWorkedOn(studioId: string, range: DateRange) {
  const rows = await db
    .selectDistinct({ userId: auditLog.userId, projectId: sql<string | null>`case when ${auditLog.targetType} = 'project' then ${auditLog.targetId} else ${auditLog.meta}->>'projectId' end` })
    .from(auditLog)
    .where(and(eq(auditLog.studioId, studioId), isNotNull(auditLog.userId), within(auditLog.createdAt, range), or(eq(auditLog.targetType, "project"), sql`${auditLog.meta} ? 'projectId'`)));
  return rows.filter((r): r is { userId: string; projectId: string } => Boolean(r.userId && r.projectId));
}

// The Brisbane day of each row in a table that has a timestamp, for counting by month. Optional extra conditions.
export async function daysOf(table: PgTable, column: PgColumn, studioColumn: PgColumn, studioId: string, range: DateRange, extra?: SQL, by?: PgColumn) {
  const rows = await db
    .select({ on: localDay(column), by: by ? sql<string | null>`${by}` : sql<null>`null` })
    .from(table)
    .where(and(eq(studioColumn, studioId), within(column, range), extra));
  return rows as { on: string; by: string | null }[];
}

// Counts rows in a table by a column's value, within a range.
export async function countBy(table: PgTable, column: PgColumn, by: PgColumn, studioColumn: PgColumn, studioId: string, range: DateRange, extra?: SQL) {
  const rows = await db
    .select({ by: sql<string | null>`${by}`, n: count() })
    .from(table)
    .where(and(eq(studioColumn, studioId), within(column, range), extra))
    .groupBy(by);
  return new Map(rows.flatMap((r) => (r.by ? [[r.by, r.n] as const] : [])));
}
