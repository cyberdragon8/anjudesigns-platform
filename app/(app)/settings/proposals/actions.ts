"use server";

import { z } from "zod";
import { requirePermission, type StudioContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { studioProposalSettings } from "@/lib/db/schema";
import { parseMoney } from "@/lib/pricing/money";
import { applyLibraryChoices } from "@/lib/proposals/choices";
import { defaultClauses, defaultProposalSettings, libraryClause } from "@/lib/proposals/defaults";
import { fromList } from "@/lib/proposals/lists";
import { getProposalSettings } from "@/lib/proposals/queries";
import { libraryToSave } from "@/lib/proposals/settings";
import { proposalTypes, type ProposalSettings, type SetupFlags } from "@/lib/proposals/types";
import { formatAbn } from "@/lib/validation/australian";
import { choicesSchema, clauseLibrarySchema, feesSectionSchema, openingWordingSchema, paymentSectionSchema, sendingSectionSchema, studioSectionSchema, typesSectionSchema } from "@/lib/validation/proposals";

const invalid = (error: z.ZodError) => ({ ok: false as const, fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[] | undefined> });
const lines = (text: string) =>
  text
    .split(/\r?\n|,/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 8);
const percentToBps = (v: string) => Math.round(Number(v) * 100);

// Fees, the hourly rate and the terms are the studio's commercial policy, so only studio admins change them.
const admin = () => requirePermission("studio.manage_pricing_policy");

// Saves one part of the settings, keeping the rest as they are. The deposit, balance, sending and setup progress are
// kept with the fee rules, so no new columns are needed.
async function save(ctx: StudioContext, patch: Partial<Omit<ProposalSettings, "saved">>, what: string, done?: keyof SetupFlags) {
  const current = await getProposalSettings(ctx.studio.id);
  const setup = { ...current.setup, ...(done ? { [done]: true } : {}) };
  const row = {
    studio: patch.studio ?? current.studio,
    hourlyRateCents: patch.hourlyRateCents ?? current.hourlyRateCents,
    revisionRounds: patch.revisionRounds ?? current.revisionRounds,
    expiryDays: patch.expiryDays ?? current.expiryDays,
    feeRules: {
      ...(patch.feeRules ?? current.feeRules),
      terms: patch.terms ?? current.terms,
      depositBps: patch.depositBps !== undefined ? patch.depositBps : current.depositBps,
      balanceBusinessDays: patch.balanceBusinessDays ?? current.balanceBusinessDays,
      sending: patch.sending ?? current.sending,
      setup,
    },
    projectText: patch.projectText ?? current.projectText,
    feeText: patch.feeText ?? current.feeText,
    clauses: libraryToSave(patch.clauses ?? current.clauses, patch.removedClauseKeys ?? current.removedClauseKeys),
    types: patch.types ?? current.types,
    updatedBy: ctx.user.id,
    updatedAt: new Date(),
  };
  await db.insert(studioProposalSettings).values({ studioId: ctx.studio.id, ...row }).onConflictDoUpdate({ target: studioProposalSettings.studioId, set: row });
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "proposal_settings.updated", targetType: "studio", targetId: ctx.studio.id, meta: { what } });
  return { ok: true as const };
}

export async function saveStudioSection(input: unknown) {
  const ctx = await admin();
  const parsed = studioSectionSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  const current = await getProposalSettings(ctx.studio.id);
  return save(ctx, { studio: { ...current.studio, legalName: d.legalName, abn: d.abn ? formatAbn(d.abn) : "", address: d.address, phone: d.phone, email: d.email.toLowerCase(), website: d.website, signatories: lines(d.signatories) } }, "studio");
}

export async function saveFeesSection(input: unknown) {
  const ctx = await admin();
  const parsed = feesSectionSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  const current = await getProposalSettings(ctx.studio.id);
  return save(
    ctx,
    {
      hourlyRateCents: parseMoney(d.hourlyRate) ?? current.hourlyRateCents,
      revisionRounds: Number(d.revisionRounds),
      depositBps: percentToBps(d.depositPercent),
      balanceBusinessDays: Number(d.balanceDays),
      feeRules: {
        method: d.feeMethod,
        perRoomCents: {
          furniture_styling: parseMoney(d.perRoomFurniture) ?? 0,
          interiors_finishes: parseMoney(d.perRoomInteriors) ?? 0,
          full_interior_design: parseMoney(d.perRoomFull) ?? 0,
        },
        percentBps: d.percent === "" ? current.feeRules.percentBps : percentToBps(d.percent),
        fixedCents: parseMoney(d.fixed) ?? current.feeRules.fixedCents,
        minimumCents: parseMoney(d.minimum) ?? 0,
        roundToCents: current.feeRules.roundToCents,
      },
    },
    "fees",
    "fees",
  );
}

// Payment terms. Charging interest switches between the two standard late payment terms; their wording is kept.
export async function savePaymentSection(input: unknown) {
  const ctx = await admin();
  const parsed = paymentSectionSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  const current = await getProposalSettings(ctx.studio.id);
  return save(
    ctx,
    {
      terms: {
        ...current.terms,
        paymentDays: Number(d.paymentDays),
        interestRateBps: d.chargeInterest ? percentToBps(d.interestRate) : current.terms.interestRateBps,
        orderDepositBps: percentToBps(d.orderDeposit),
        damageReportDays: Number(d.damageReportDays),
        storageDays: Number(d.storageDays),
      },
      clauses: applyLibraryChoices(current.clauses, { interest: d.chargeInterest }),
    },
    "payment",
    "payment",
  );
}

export async function saveTypesSection(input: unknown) {
  const ctx = await admin();
  const parsed = typesSectionSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const current = await getProposalSettings(ctx.studio.id);
  const types = Object.fromEntries(
    proposalTypes.map((t) => {
      const d = parsed.data[t];
      const list = (l: typeof d.deliverables) => fromList({ lead: l.lead, items: l.items.map((i) => i.text), after: l.after });
      return [t, { ...current.types[t], serviceName: d.serviceName, scope: d.scope.map((s) => ({ heading: s.heading, body: list(s.list) })), deliverables: list(d.deliverables) }];
    }),
  ) as ProposalSettings["types"];
  return save(ctx, { types }, "types", "types");
}

export async function saveSendingSection(input: unknown) {
  const ctx = await admin();
  const parsed = sendingSectionSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  return save(ctx, { expiryDays: Number(d.expiryDays), sending: { message: d.message, reminderDays: d.reminders ? Number(d.reminderDays) : 0 } }, "sending");
}

// The yes or no questions about the terms. Saving them also marks the terms as looked at.
export async function saveTermChoices(input: unknown) {
  const ctx = await admin();
  const parsed = choicesSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const current = await getProposalSettings(ctx.studio.id);
  return save(ctx, { clauses: applyLibraryChoices(current.clauses, parsed.data) }, "terms", "terms");
}

// ----- The detailed terms page -----

export async function saveOpeningWording(input: unknown) {
  const ctx = await admin();
  const parsed = openingWordingSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  return save(ctx, { projectText: parsed.data.projectText, feeText: parsed.data.feeText }, "wording");
}

export async function saveClauseLibrary(input: unknown) {
  const ctx = await admin();
  const parsed = clauseLibrarySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const seen = new Set<string>();
  const clauses = parsed.data.clauses.map((c, i) => {
    let key = c.key || `custom_${c.heading.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")}` || `clause_${i}`;
    while (seen.has(key)) key = `${key}_${i}`;
    seen.add(key);
    return { ...c, key, types: [...new Set(c.types)] };
  });
  return save(ctx, { clauses }, "clauses", "terms");
}

// Puts the standard wording and terms back. The studio's details and fees are kept.
export async function restoreStandardWording() {
  const ctx = await admin();
  const d = defaultProposalSettings;
  return save(ctx, { projectText: d.projectText, feeText: d.feeText, types: d.types, clauses: defaultClauses.map(libraryClause), removedClauseKeys: [] }, "restore");
}

// For a studio happy with the standard terms as they are.
export async function markTermsReviewed() {
  const ctx = await admin();
  return save(ctx, {}, "terms_reviewed", "terms");
}
