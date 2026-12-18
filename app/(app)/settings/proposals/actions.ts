"use server";

import { z } from "zod";
import { requirePermission, type StudioContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { studioProposalSettings } from "@/lib/db/schema";
import { parseMoney } from "@/lib/pricing/money";
import { defaultClauses, defaultProposalSettings, libraryClause } from "@/lib/proposals/defaults";
import { termsFromForm } from "@/lib/proposals/form";
import { getProposalSettings } from "@/lib/proposals/queries";
import { libraryToSave } from "@/lib/proposals/settings";
import type { ProposalSettings } from "@/lib/proposals/types";
import { clauseLibrarySchema, feeDefaultsSchema, studioDetailsSchema, wordingSchema } from "@/lib/validation/proposals";

const invalid = (error: z.ZodError) => ({ ok: false as const, fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[] | undefined> });
const lines = (text: string) =>
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 8);

// Fees, the hourly rate and the terms are the studio's commercial policy, so only studio admins change them.
const admin = () => requirePermission("studio.manage_pricing_policy");

// Saves one part of the settings, keeping the rest as they are.
async function save(ctx: StudioContext, patch: Partial<Omit<ProposalSettings, "saved">>, what: string) {
  const current = await getProposalSettings(ctx.studio.id);
  const row = {
    studio: patch.studio ?? current.studio,
    hourlyRateCents: patch.hourlyRateCents ?? current.hourlyRateCents,
    revisionRounds: patch.revisionRounds ?? current.revisionRounds,
    expiryDays: patch.expiryDays ?? current.expiryDays,
    feeRules: { ...(patch.feeRules ?? current.feeRules), terms: patch.terms ?? current.terms },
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

export async function saveStudioDetails(input: unknown) {
  const ctx = await admin();
  const parsed = studioDetailsSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  const abn = d.abn.replace(/\s+/g, "");
  return save(
    ctx,
    {
      studio: {
        legalName: d.legalName,
        abn: abn ? `${abn.slice(0, 2)} ${abn.slice(2, 5)} ${abn.slice(5, 8)} ${abn.slice(8)}` : "",
        address: d.address,
        phone: d.phone,
        email: d.email.toLowerCase(),
        website: d.website,
        contactLines: lines(d.contactLines),
        signatories: lines(d.signatories),
      },
    },
    "studio",
  );
}

export async function saveFeeDefaults(input: unknown) {
  const ctx = await admin();
  const parsed = feeDefaultsSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  const current = await getProposalSettings(ctx.studio.id);
  return save(
    ctx,
    {
      hourlyRateCents: parseMoney(d.hourlyRate) ?? current.hourlyRateCents,
      revisionRounds: Number(d.revisionRounds),
      expiryDays: Number(d.expiryDays),
      feeRules: {
        method: d.feeMethod,
        perRoomCents: {
          furniture_styling: parseMoney(d.perRoomFurniture) ?? 0,
          interiors_finishes: parseMoney(d.perRoomInteriors) ?? 0,
          full_interior_design: parseMoney(d.perRoomFull) ?? 0,
        },
        percentBps: Math.round(Number(d.percent) * 100),
        minimumCents: parseMoney(d.minimum) ?? 0,
        roundToCents: current.feeRules.roundToCents,
      },
      terms: termsFromForm(d, current.terms),
    },
    "fees",
  );
}

export async function saveWording(input: unknown) {
  const ctx = await admin();
  const parsed = wordingSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  return save(ctx, { projectText: parsed.data.projectText, feeText: parsed.data.feeText, types: parsed.data.types }, "wording");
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
  return save(ctx, { clauses }, "clauses");
}

// Puts the standard wording and clauses back. The studio's details and fees are kept.
export async function restoreStandardWording() {
  const ctx = await admin();
  const d = defaultProposalSettings;
  return save(ctx, { projectText: d.projectText, feeText: d.feeText, types: d.types, clauses: defaultClauses.map(libraryClause), removedClauseKeys: [] }, "restore");
}
