"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { catalogueMarginChanged } from "@/lib/catalogue/cached";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { invoices, reminderHolds, studioMarginSettings, studioReminderSettings } from "@/lib/db/schema";
import { runReminders, sendNow, skipNext } from "@/lib/finance/reminder-queries";
import { appOrigin } from "@/lib/presentations/notify";
import { allowRequest } from "@/lib/security/rate-limit";
import { marginSettingsSchema, reminderHoldSchema, reminderSettingsSchema, splitEmails } from "@/lib/validation/cashflow";

const invalid = (error: z.ZodError) => ({ ok: false as const, fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[] | undefined> });
const fail = (formError: string) => ({ ok: false as const, formError });
const gone = fail("That invoice no longer exists.");
const uuid = z.uuid();

// Reminders are about invoices, which sit beside what the studio pays suppliers, so both permissions are needed.
async function scope() {
  const ctx = await requirePermission("projects.view_costs");
  return can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage") ? ctx : null;
}

async function invoiceIn(studioId: string, invoiceId: string) {
  if (!uuid.safeParse(invoiceId).success) return null;
  const [invoice] = await db.select({ id: invoices.id, projectId: invoices.projectId, clientId: invoices.clientId }).from(invoices).where(and(eq(invoices.studioId, studioId), eq(invoices.id, invoiceId))).limit(1);
  return invoice ?? null;
}

// The schedule, the wording, who is copied and the bank details. Only people who manage accounting change these.
export async function saveReminderSettings(input: unknown) {
  const ctx = await requirePermission("studio.manage_accounting");
  const parsed = reminderSettingsSchema.safeParse(input);
  if (!parsed.success) {
    // Errors inside the steps are named by their place in the list, so the form can show each beside its field.
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) (fieldErrors[issue.path.join(".")] ??= []).push(issue.message);
    return { ok: false as const, fieldErrors };
  }
  const v = parsed.data;
  const values = { enabled: v.enabled, steps: v.steps, copyTo: splitEmails(v.copyTo), bankDetails: v.bankDetails || null, updatedBy: ctx.user.id, updatedAt: new Date() };
  await db
    .insert(studioReminderSettings)
    .values({ studioId: ctx.studio.id, ...values })
    .onConflictDoUpdate({ target: studioReminderSettings.studioId, set: values });
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "finance.reminder_settings_saved", targetType: "studio", meta: { enabled: v.enabled } });
  return { ok: true as const };
}

// Sends the next reminder for one invoice now. The quiet rules are the person's call here, so they are not applied.
export async function sendReminderNow(invoiceId: string) {
  const ctx = await scope();
  const invoice = ctx ? await invoiceIn(ctx.studio.id, invoiceId) : null;
  if (!ctx || !invoice) return gone;
  if (!(await allowRequest(`reminder:${ctx.user.id}`, 30, 60))) return fail("That is a lot of reminders in a short time. Wait a minute and try again.");
  const outcome = await sendNow({ id: ctx.studio.id, name: ctx.studio.name }, invoiceId, ctx.user.id, await appOrigin());
  return outcome.ok ? { ok: true as const, sequence: outcome.sequence } : fail(outcome.reason);
}

export async function skipReminderOnce(invoiceId: string) {
  const ctx = await scope();
  const invoice = ctx ? await invoiceIn(ctx.studio.id, invoiceId) : null;
  if (!ctx || !invoice) return gone;
  const outcome = await skipNext(ctx.studio.id, invoiceId, ctx.user.id);
  if (!outcome.ok) return fail(outcome.reason);
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "invoice.reminder_skipped", targetType: "invoice", targetId: invoiceId, meta: { projectId: invoice.projectId, step: outcome.step } });
  return { ok: true as const, step: outcome.step };
}

// Pauses reminders for one invoice or for every invoice of its client, or marks the invoice as disputed.
export async function pauseReminders(invoiceId: string, input: unknown) {
  const ctx = await scope();
  const parsed = reminderHoldSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const invoice = ctx ? await invoiceIn(ctx.studio.id, invoiceId) : null;
  if (!ctx || !invoice) return gone;
  const { scope: where, kind, reason } = parsed.data;
  if (where === "client") {
    const values = { kind: "paused", reason: reason || null, createdBy: ctx.user.id, createdAt: new Date() };
    await db.insert(reminderHolds).values({ studioId: ctx.studio.id, clientId: invoice.clientId, ...values }).onConflictDoUpdate({ target: [reminderHolds.studioId, reminderHolds.clientId], set: values });
  } else {
    const values = { kind, reason: reason || null, createdBy: ctx.user.id, createdAt: new Date() };
    await db.insert(reminderHolds).values({ studioId: ctx.studio.id, invoiceId, ...values }).onConflictDoUpdate({ target: [reminderHolds.studioId, reminderHolds.invoiceId], set: values });
  }
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: kind === "disputed" && where === "invoice" ? "invoice.marked_disputed" : "invoice.reminders_paused", targetType: "invoice", targetId: invoiceId, meta: { projectId: invoice.projectId, scope: where } });
  return { ok: true as const };
}

export async function resumeReminders(invoiceId: string, where: unknown) {
  const ctx = await scope();
  const parsed = z.enum(["invoice", "client"]).safeParse(where);
  const invoice = ctx ? await invoiceIn(ctx.studio.id, invoiceId) : null;
  if (!ctx || !invoice || !parsed.success) return gone;
  await db.delete(reminderHolds).where(and(eq(reminderHolds.studioId, ctx.studio.id), parsed.data === "client" ? eq(reminderHolds.clientId, invoice.clientId) : eq(reminderHolds.invoiceId, invoiceId)));
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "invoice.reminders_resumed", targetType: "invoice", targetId: invoiceId, meta: { projectId: invoice.projectId, scope: parsed.data } });
  return { ok: true as const };
}

// Show Me What Would Be Sent Today: the same run as the daily job, with nothing sent.
export async function previewReminders() {
  const ctx = await scope();
  if (!ctx) return fail("You do not have access to reminders.");
  const result = await runReminders({ id: ctx.studio.id, name: ctx.studio.name }, { preview: true, origin: await appOrigin() });
  return {
    ok: true as const,
    enabled: result.enabled,
    waiting: result.waiting,
    due: result.due.map((d) => ({ invoiceId: d.invoiceId, invoice: d.invoice, client: d.client, project: d.project, step: d.step, to: d.to, subject: d.email.subject, text: d.email.text })),
  };
}

// The studio's margin guardrails: when to warn, and when to stop anyone but a studio admin.
export async function saveMarginSettings(input: unknown) {
  const ctx = await requirePermission("studio.manage_pricing_policy");
  const parsed = marginSettingsSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const bps = (text: string) => (text === "" ? null : Math.round(Number(text) * 100));
  const values = { warnBelowBps: bps(parsed.data.warnBelow), blockBelowBps: bps(parsed.data.blockBelow), updatedBy: ctx.user.id, updatedAt: new Date() };
  await db
    .insert(studioMarginSettings)
    .values({ studioId: ctx.studio.id, ...values })
    .onConflictDoUpdate({ target: studioMarginSettings.studioId, set: values });
  catalogueMarginChanged(ctx.studio.id);
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "finance.margin_guardrails_saved", targetType: "studio", meta: { warnBelowBps: values.warnBelowBps, blockBelowBps: values.blockBelowBps } });
  return { ok: true as const };
}
