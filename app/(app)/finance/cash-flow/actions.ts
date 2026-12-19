"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { invoices, projectCashflowPlans, projects, receivableExpectations, studioCashflowSettings } from "@/lib/db/schema";
import { brisbaneToday } from "@/lib/finance/cashflow";
import { expectationSchema, openingBalanceSchema, parseBalance, projectPlanSchema } from "@/lib/validation/cashflow";

const invalid = (error: z.ZodError) => ({ ok: false as const, fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[] | undefined> });
const fail = (formError: string) => ({ ok: false as const, formError });
const uuid = z.uuid();

// The forecast shows what the studio pays suppliers, so changing it needs the right to see costs and to run projects.
async function scope() {
  const ctx = await requirePermission("projects.view_costs");
  return can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage") ? ctx : null;
}

// The bank balance the forecast starts from. It is the whole studio's, so only people who manage accounting set it.
export async function saveOpeningBalance(input: unknown) {
  const ctx = await requirePermission("studio.manage_accounting");
  const parsed = openingBalanceSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const cents = parsed.data.balance === "" ? null : parseBalance(parsed.data.balance);
  const date = parsed.data.date || null;
  if (date && date > brisbaneToday()) return { ok: false as const, fieldErrors: { date: ["The balance date cannot be in the future"] } };
  const values = { openingBalanceCents: cents, openingBalanceDate: date, updatedBy: ctx.user.id, updatedAt: new Date() };
  await db
    .insert(studioCashflowSettings)
    .values({ studioId: ctx.studio.id, ...values })
    .onConflictDoUpdate({ target: studioCashflowSettings.studioId, set: values });
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "finance.opening_balance_saved", targetType: "studio" });
  return { ok: true as const, cleared: cents == null };
}

// When an overdue invoice is expected to be paid, and how likely that is.
export async function saveExpectation(invoiceId: string, input: unknown) {
  const ctx = await scope();
  const parsed = expectationSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!ctx || !uuid.safeParse(invoiceId).success) return fail("That invoice no longer exists.");
  const [invoice] = await db.select({ id: invoices.id, dueDate: invoices.dueDate }).from(invoices).where(and(eq(invoices.studioId, ctx.studio.id), eq(invoices.id, invoiceId))).limit(1);
  if (!invoice) return fail("That invoice no longer exists.");
  const expectedDate = parsed.data.expectedDate || null;
  if (expectedDate && expectedDate < brisbaneToday()) return { ok: false as const, fieldErrors: { expectedDate: ["Choose today or a later day"] } };
  const values = { expectedDate, likelihood: parsed.data.likelihood, updatedBy: ctx.user.id, updatedAt: new Date() };
  await db
    .insert(receivableExpectations)
    .values({ studioId: ctx.studio.id, invoiceId, ...values })
    .onConflictDoUpdate({ target: receivableExpectations.invoiceId, set: values });
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "invoice.expectation_saved", targetType: "invoice", targetId: invoiceId, meta: { likelihood: parsed.data.likelihood, expectedDate } });
  return { ok: true as const };
}

// When a project expects to be paid for what it has not invoiced yet.
export async function saveProjectPlan(projectId: string, input: unknown) {
  const ctx = await scope();
  const parsed = projectPlanSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!ctx || !uuid.safeParse(projectId).success) return fail("That project no longer exists.");
  const [project] = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.studioId, ctx.studio.id), eq(projects.id, projectId))).limit(1);
  if (!project) return fail("That project no longer exists.");
  const values = { stillToInvoiceDate: parsed.data.stillToInvoiceDate || null, designFeeBalanceDate: parsed.data.designFeeBalanceDate || null, designFeeSettled: parsed.data.designFeeSettled, updatedBy: ctx.user.id, updatedAt: new Date() };
  await db
    .insert(projectCashflowPlans)
    .values({ projectId, studioId: ctx.studio.id, ...values })
    .onConflictDoUpdate({ target: projectCashflowPlans.projectId, set: values });
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "project.cash_flow_dates_saved", targetType: "project", targetId: projectId });
  return { ok: true as const };
}
