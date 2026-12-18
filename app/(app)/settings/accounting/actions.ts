"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { studioFinanceSettings, xeroConnections } from "@/lib/db/schema";
import { getConnection, removeConnection } from "@/lib/xero/client";
import { loadXeroChoices, logSync, pushQueuedCardPayments, refreshOpen, xeroProblem } from "@/lib/xero/sync";
import { cardAccountSchema, financeSettingsSchema, mappingSchema } from "@/lib/validation/accounting";

const fail = (formError: string) => ({ ok: false as const, formError });

// Saves which Xero accounts and tax rates the studio's invoices and bills use. Each choice must be one
// that the studio's own Xero organisation offers.
export async function saveMapping(input: unknown) {
  const ctx = await requirePermission("studio.manage_accounting");
  const parsed = mappingSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined> };
  const connection = await getConnection(ctx.studio.id);
  if (!connection || connection.status !== "connected") return fail("Connect Xero first.");

  let choices;
  try {
    choices = await loadXeroChoices(ctx.studio.id);
  } catch (error) {
    return fail(xeroProblem(error));
  }
  const v = parsed.data;
  const offered = (list: { value: string }[], value: string) => !value || list.some((o) => o.value === value);
  const fieldErrors: Record<string, string[]> = {};
  if (!offered(choices.revenueAccounts, v.salesAccountCode)) fieldErrors.salesAccountCode = ["That account is not in your Xero organisation. Choose another."];
  if (!offered(choices.costAccounts, v.purchasesAccountCode)) fieldErrors.purchasesAccountCode = ["That account is not in your Xero organisation. Choose another."];
  if (!offered(choices.salesTaxes, v.salesTaxType)) fieldErrors.salesTaxType = ["That tax rate is not in your Xero organisation. Choose another."];
  if (!offered(choices.purchaseTaxes, v.purchasesTaxType)) fieldErrors.purchasesTaxType = ["That tax rate is not in your Xero organisation. Choose another."];
  if (!offered(choices.bankAccounts, v.bankAccountId)) fieldErrors.bankAccountId = ["That bank account is not in your Xero organisation. Choose another."];
  if (!offered(choices.trackingCategories, v.trackingCategoryName)) fieldErrors.trackingCategoryName = ["That tracking category is not in your Xero organisation. Choose another."];
  if (!offered(choices.brandingThemes, v.brandingThemeId)) fieldErrors.brandingThemeId = ["That invoice design is not in your Xero organisation. Choose another."];
  if (Object.keys(fieldErrors).length) return { ok: false as const, fieldErrors };

  await db
    .update(xeroConnections)
    .set({ salesAccountCode: v.salesAccountCode, salesTaxType: v.salesTaxType, purchasesAccountCode: v.purchasesAccountCode, purchasesTaxType: v.purchasesTaxType, bankAccountId: v.bankAccountId || null, trackingCategoryName: v.trackingCategoryName || null, brandingThemeId: v.brandingThemeId || null, approveInvoices: v.approveInvoices, updatedAt: new Date() })
    .where(eq(xeroConnections.studioId, ctx.studio.id));
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "xero.mapping_saved", targetType: "xero_connection" });
  return { ok: true as const };
}

// Removes the link to Xero. Invoices and bills already sent stay in Xero and stay listed here.
export async function disconnectXero() {
  const ctx = await requirePermission("studio.manage_accounting");
  const connection = await getConnection(ctx.studio.id);
  if (!connection) return { ok: true as const };
  await removeConnection(connection);
  await db.delete(xeroConnections).where(eq(xeroConnections.studioId, ctx.studio.id));
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "xero.disconnected", targetType: "xero_connection", targetId: connection.tenantId });
  await logSync(ctx.studio.id, { action: "connection", ok: true, message: `Disconnected from ${connection.tenantName}.` });
  return { ok: true as const };
}

export async function checkXeroNow() {
  const ctx = await requirePermission("studio.manage_accounting");
  try {
    const result = await refreshOpen(ctx.studio.id);
    return { ok: true as const, ...result };
  } catch (error) {
    return fail(xeroProblem(error));
  }
}

// Saves the Xero account card payments are recorded against, then sends any card payments that were waiting for it.
export async function saveCardAccount(input: unknown) {
  const ctx = await requirePermission("studio.manage_accounting");
  const parsed = cardAccountSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined> };
  const connection = await getConnection(ctx.studio.id);
  if (!connection || connection.status !== "connected") return fail("Connect Xero first.");
  let choices;
  try {
    choices = await loadXeroChoices(ctx.studio.id);
  } catch (error) {
    return fail(xeroProblem(error));
  }
  const value = parsed.data.cardAccountId;
  if (value && !choices.paymentAccounts.some((o) => o.value === value)) return { ok: false as const, fieldErrors: { cardAccountId: ["That account is not in your Xero organisation, or does not accept payments. Choose another."] } };
  await db.update(xeroConnections).set({ cardAccountId: value || null, updatedAt: new Date() }).where(eq(xeroConnections.studioId, ctx.studio.id));
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "xero.card_account_saved", targetType: "xero_connection" });
  const sent = value ? await pushQueuedCardPayments(ctx.studio.id).catch(() => 0) : 0;
  return { ok: true as const, sent };
}

// Saves how the studio runs its books: GST registration, BAS period, and the defaults for new invoices.
export async function saveFinanceSettings(input: unknown) {
  const ctx = await requirePermission("studio.manage_accounting");
  const parsed = financeSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined> };
  const v = parsed.data;
  const values = {
    gstRegistered: v.gstRegistered,
    basPeriod: v.basPeriod,
    paymentTermsDays: Number(v.paymentTermsDays),
    depositPercentBps: Math.round(Number(v.depositPercent) * 100),
    financialYearStartMonth: Number(v.financialYearStartMonth),
    updatedBy: ctx.user.id,
    updatedAt: new Date(),
  };
  await db
    .insert(studioFinanceSettings)
    .values({ studioId: ctx.studio.id, ...values })
    .onConflictDoUpdate({ target: studioFinanceSettings.studioId, set: values });
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "finance.settings_saved", targetType: "studio" });
  return { ok: true as const };
}
