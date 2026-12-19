import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { invoices, memberships, presentations, projectFeeSettings, projects, revisionRounds, studioTimeSettings, timeEntries, users } from "@/lib/db/schema";
import { brisbaneDate } from "@/lib/finance/periods";
import { DEFAULT_HOURLY_RATE_CENTS, DEFAULT_REVISION_ROUNDS, revisionSummary, type RevisionSummary } from "./burn";

// Every query takes the studio id and filters on it. Time is for the studio only: nothing here is read for a client.

export type StudioTimeSettings = { hourlyRateCents: number; revisionRoundsIncluded: number; saved: boolean };

export async function getStudioTimeSettings(studioId: string): Promise<StudioTimeSettings> {
  const [row] = await db.select().from(studioTimeSettings).where(eq(studioTimeSettings.studioId, studioId)).limit(1);
  if (!row) return { hourlyRateCents: DEFAULT_HOURLY_RATE_CENTS, revisionRoundsIncluded: DEFAULT_REVISION_ROUNDS, saved: false };
  return { hourlyRateCents: row.hourlyRateCents, revisionRoundsIncluded: row.revisionRoundsIncluded, saved: true };
}

export type FeeSettings = { designFeeCents: number | null; hoursAllowedMinutes: number | null; hourlyRateCents: number; revisionRoundsIncluded: number; saved: boolean };

// What a project's design fee covers. Until it is saved for the project, the studio's defaults apply.
export async function getFeeSettings(studioId: string, projectId: string): Promise<FeeSettings> {
  const [row] = await db.select().from(projectFeeSettings).where(and(eq(projectFeeSettings.studioId, studioId), eq(projectFeeSettings.projectId, projectId))).limit(1);
  if (row) return { designFeeCents: row.designFeeCents, hoursAllowedMinutes: row.hoursAllowedMinutes, hourlyRateCents: row.hourlyRateCents, revisionRoundsIncluded: row.revisionRoundsIncluded, saved: true };
  const studio = await getStudioTimeSettings(studioId);
  return { designFeeCents: null, hoursAllowedMinutes: null, hourlyRateCents: studio.hourlyRateCents, revisionRoundsIncluded: studio.revisionRoundsIncluded, saved: false };
}

// The people time can be logged for: everyone in the studio who is not a client.
export function studioPeople(studioId: string) {
  return db
    .select({ id: users.id, name: users.name })
    .from(memberships)
    .innerJoin(users, eq(memberships.userId, users.id))
    .where(and(eq(memberships.studioId, studioId), ne(memberships.role, "client")))
    .orderBy(asc(users.name));
}

const entryColumns = {
  id: timeEntries.id,
  projectId: timeEntries.projectId,
  userId: timeEntries.userId,
  userName: users.name,
  entryDate: timeEntries.entryDate,
  minutes: timeEntries.minutes,
  category: timeEntries.category,
  note: timeEntries.note,
  billable: timeEntries.billable,
  invoiceId: timeEntries.invoiceId,
  invoiceStatus: invoices.status,
  timerStartedAt: timeEntries.timerStartedAt,
};

// Every finished entry on a project, newest first. Running timers are not time yet, so they are left out.
export function projectEntries(studioId: string, projectId: string) {
  return db
    .select(entryColumns)
    .from(timeEntries)
    .innerJoin(users, eq(timeEntries.userId, users.id))
    .leftJoin(invoices, eq(timeEntries.invoiceId, invoices.id))
    .where(and(eq(timeEntries.studioId, studioId), eq(timeEntries.projectId, projectId), isNull(timeEntries.timerStartedAt)))
    .orderBy(desc(timeEntries.entryDate), desc(timeEntries.createdAt))
    .limit(2000);
}

// One person's finished entries between two dates, across every project.
export function personEntries(studioId: string, userId: string, from: string, to: string) {
  return db
    .select({ ...entryColumns, projectName: projects.name })
    .from(timeEntries)
    .innerJoin(users, eq(timeEntries.userId, users.id))
    .innerJoin(projects, eq(timeEntries.projectId, projects.id))
    .leftJoin(invoices, eq(timeEntries.invoiceId, invoices.id))
    .where(and(eq(timeEntries.studioId, studioId), eq(timeEntries.userId, userId), isNull(timeEntries.timerStartedAt), gte(timeEntries.entryDate, from), lte(timeEntries.entryDate, to)))
    .orderBy(desc(timeEntries.entryDate), desc(timeEntries.createdAt))
    .limit(500);
}

export type RunningTimer = { id: string; projectId: string; projectName: string; category: string; note: string | null; billable: boolean; startedAt: Date };

// The timer a person has running, if any. It is kept here, not in the browser, so it carries on across pages and devices.
export async function runningTimer(studioId: string, userId: string): Promise<RunningTimer | null> {
  const [row] = await db
    .select({ id: timeEntries.id, projectId: timeEntries.projectId, projectName: projects.name, category: timeEntries.category, note: timeEntries.note, billable: timeEntries.billable, startedAt: timeEntries.timerStartedAt })
    .from(timeEntries)
    .innerJoin(projects, eq(timeEntries.projectId, projects.id))
    .where(and(eq(timeEntries.studioId, studioId), eq(timeEntries.userId, userId), isNotNull(timeEntries.timerStartedAt)))
    .limit(1);
  return row?.startedAt ? { ...row, startedAt: row.startedAt } : null;
}

// Out of scope time that is finished and not on an invoice yet.
export function unbilledEntries(studioId: string, projectId: string) {
  return db
    .select({ id: timeEntries.id, minutes: timeEntries.minutes, category: timeEntries.category })
    .from(timeEntries)
    .where(and(eq(timeEntries.studioId, studioId), eq(timeEntries.projectId, projectId), eq(timeEntries.billable, true), isNull(timeEntries.invoiceId), isNull(timeEntries.timerStartedAt)));
}

export type ManualRound = { id: string; roundDate: string; note: string };

// Revision rounds on a project: presentations published after the first, and rounds recorded by hand.
export async function projectRevisions(studioId: string, projectId: string, included: number): Promise<RevisionSummary> {
  const [published, manual] = await Promise.all([
    db
      .select({ id: presentations.id, title: presentations.title, publishedAt: presentations.publishedAt })
      .from(presentations)
      .where(and(eq(presentations.studioId, studioId), eq(presentations.projectId, projectId), eq(presentations.status, "published"), isNotNull(presentations.publishedAt))),
    db.select({ id: revisionRounds.id, roundDate: revisionRounds.roundDate, note: revisionRounds.note }).from(revisionRounds).where(and(eq(revisionRounds.studioId, studioId), eq(revisionRounds.projectId, projectId))),
  ]);
  return revisionSummary({ presentations: published.map((p) => ({ id: p.id, title: p.title, publishedOn: brisbaneDate(p.publishedAt!) })), manual, included });
}

// Projects a person can log time against, most recently worked on first. Finished projects are left out.
export function timeProjects(studioId: string) {
  return db
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(and(eq(projects.studioId, studioId), ne(projects.stage, "complete")))
    .orderBy(desc(projects.updatedAt))
    .limit(200);
}

// Entries by id, for checking who owns them before a change.
export function entriesById(studioId: string, ids: string[]) {
  if (!ids.length) return Promise.resolve([]);
  return db.select().from(timeEntries).where(and(eq(timeEntries.studioId, studioId), inArray(timeEntries.id, ids)));
}
