import "server-only";
import { and, count, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { auditLog, documents, floorPlans, inspirationItems, invoices, leads, pinterestBoards, projectMembers, projectSetups, rooms, users } from "@/lib/db/schema";
import { ENQUIRY_ACTION } from "@/lib/leads/enquiry";
import { leadStatusOf } from "@/lib/leads/queries";
import type { LeadStatus } from "@/lib/leads/pipeline";
import { readEnquiryNote, readSetupData, type ChecklistFacts, type EnquiryAnswers, type LeadFacts, type SetupData } from "./wizard";

// Every query takes the studio id and filters on it.

export type SetupRow = typeof projectSetups.$inferSelect;

export async function getSetup(studioId: string, id: string): Promise<SetupRow | null> {
  const [row] = await db.select().from(projectSetups).where(and(eq(projectSetups.studioId, studioId), eq(projectSetups.id, id))).limit(1);
  return row ?? null;
}

/** The newest unfinished setup for a lead, so opening the wizard for it again carries on where it was left. */
export async function openSetupForLead(studioId: string, leadId: string): Promise<SetupRow | null> {
  const [row] = await db
    .select()
    .from(projectSetups)
    .where(and(eq(projectSetups.studioId, studioId), eq(projectSetups.leadId, leadId), isNull(projectSetups.completedProjectId)))
    .orderBy(desc(projectSetups.updatedAt))
    .limit(1);
  return row ?? null;
}

export type DraftSummary = { id: string; step: string; data: SetupData; updatedAt: Date; createdBy: string | null; leadId: string | null };

/** Setups that were started and not finished, newest first, for "Continue a Setup". */
export async function listOpenSetups(studioId: string): Promise<DraftSummary[]> {
  const rows = await db
    .select({ id: projectSetups.id, step: projectSetups.step, data: projectSetups.data, updatedAt: projectSetups.updatedAt, leadId: projectSetups.leadId, createdBy: users.name })
    .from(projectSetups)
    .leftJoin(users, eq(projectSetups.createdBy, users.id))
    .where(and(eq(projectSetups.studioId, studioId), isNull(projectSetups.completedProjectId)))
    .orderBy(desc(projectSetups.updatedAt))
    .limit(30);
  return rows.map((r) => ({ ...r, data: readSetupData(r.data) }));
}

export type WizardLead = LeadFacts & { status: LeadStatus; origin: "website" | "manual"; source: string; createdAt: string; answers: EnquiryAnswers };

/**
 * Leads that can still become a project, newest first: website enquiries and leads added by hand that are not
 * lost and not yet a project. A signed lead waiting to be set up is included too.
 */
export async function openLeadsForWizard(studioId: string): Promise<WizardLead[]> {
  const rows = await db
    .select()
    .from(leads)
    .where(and(eq(leads.studioId, studioId), ne(leads.status, "lost"), isNull(leads.projectId)))
    .orderBy(desc(leads.createdAt))
    .limit(200);
  if (!rows.length) return [];
  const enquiries = await db
    .select({ targetId: auditLog.targetId, meta: auditLog.meta })
    .from(auditLog)
    .where(and(eq(auditLog.studioId, studioId), eq(auditLog.action, ENQUIRY_ACTION), eq(auditLog.targetType, "lead"), inArray(auditLog.targetId, rows.map((r) => r.id))));
  const meta = new Map(enquiries.map((e) => [e.targetId, (e.meta ?? {}) as Record<string, unknown>]));
  return rows.map((lead) => ({
    id: lead.id,
    clientName: lead.clientName,
    contactName: lead.contactName,
    email: lead.email,
    phone: lead.phone,
    siteAddress: lead.siteAddress,
    proposalType: lead.proposalType,
    rooms: lead.rooms,
    budgetCents: lead.budgetCents,
    notes: lead.notes,
    status: leadStatusOf(lead),
    // Website enquiries are recorded as they arrive. Anything else was added by someone in the studio.
    origin: meta.has(lead.id) ? "website" : "manual",
    source: lead.source,
    createdAt: lead.createdAt.toISOString(),
    answers: readEnquiryNote(lead.notes, meta.get(lead.id) ?? null),
  }));
}

export const CHECKLIST_DISMISSED = "project.setup_checklist_dismissed";

/** What the setup checklist needs to know about a project, read from what is already there. */
export async function checklistFacts(studioId: string, project: { id: string; brief: string | null }): Promise<ChecklistFacts & { dismissed: boolean }> {
  const projectId = project.id;
  const n = (rows: { n: number }[]) => Number(rows[0]?.n ?? 0);
  const [roomRows, planRows, planDocs, inspirationRows, boardRows, memberRows, depositRows, dismissed] = await Promise.all([
    db.select({ lengthMm: rooms.lengthMm, widthMm: rooms.widthMm }).from(rooms).where(and(eq(rooms.studioId, studioId), eq(rooms.projectId, projectId))),
    db.select({ n: count() }).from(floorPlans).where(and(eq(floorPlans.studioId, studioId), eq(floorPlans.projectId, projectId))),
    db.select({ n: count() }).from(documents).where(and(eq(documents.studioId, studioId), eq(documents.projectId, projectId), eq(documents.kind, "plan"))),
    db.select({ n: count() }).from(inspirationItems).where(and(eq(inspirationItems.studioId, studioId), eq(inspirationItems.projectId, projectId))),
    db.select({ n: count() }).from(pinterestBoards).where(and(eq(pinterestBoards.studioId, studioId), eq(pinterestBoards.projectId, projectId))),
    db.select({ n: count() }).from(projectMembers).where(and(eq(projectMembers.studioId, studioId), eq(projectMembers.projectId, projectId))),
    db.select({ n: count() }).from(invoices).where(and(eq(invoices.studioId, studioId), eq(invoices.projectId, projectId), eq(invoices.kind, "deposit"))),
    db
      .select({ id: auditLog.id })
      .from(auditLog)
      .where(and(eq(auditLog.studioId, studioId), eq(auditLog.action, CHECKLIST_DISMISSED), eq(auditLog.targetType, "project"), eq(auditLog.targetId, projectId)))
      .limit(1),
  ]);
  return {
    briefWritten: Boolean(project.brief?.trim()),
    roomCount: roomRows.length,
    roomsMeasured: roomRows.filter((r) => r.lengthMm && r.widthMm).length,
    plans: n(planRows) + n(planDocs),
    inspiration: n(inspirationRows) + n(boardRows),
    portalMembers: n(memberRows),
    depositInvoices: n(depositRows),
    dismissed: dismissed.length > 0,
  };
}
