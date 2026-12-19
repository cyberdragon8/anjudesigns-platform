"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requirePermission, type StudioContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { librarySampleEvents, librarySamples, products, sampleRequests } from "@/lib/db/schema";
import { getFinish } from "@/lib/finishes/queries";
import { getProject } from "@/lib/projects/queries";
import { getLibrarySample, sampleLabels } from "@/lib/sourcing/queries";
import { nextSampleLabel, sampleTransition, tidyLabel } from "@/lib/sourcing/sample-library";
import { blank } from "@/lib/validation/projects";
import { librarySampleSchema, sampleMoveSchema } from "@/lib/validation/sourcing";

const invalid = (error: z.ZodError) => ({ ok: false as const, fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[] | undefined> });
const fail = (formError: string) => ({ ok: false as const, formError });
const uuid = z.uuid();
const gone = fail("That sample is no longer in the library.");
const log = (ctx: StudioContext, action: string, sampleId: string, meta?: Record<string, unknown>) => audit({ studioId: ctx.studio.id, userId: ctx.user.id, action, targetType: "library_sample", targetId: sampleId, meta });

const sourceSchema = z.union([z.object({ productId: z.uuid() }), z.object({ requestId: z.uuid() }), z.object({})]);

/** The next short code to offer for a new sample, such as S-015. */
export async function suggestSampleLabel() {
  const ctx = await requirePermission("suppliers.manage");
  return { ok: true as const, label: nextSampleLabel(await sampleLabels(ctx.studio.id)) };
}

// Adds a physical sample to the library, or changes its details. It can be linked to a finish, a catalogue product
// or a request from the Samples board, or stand alone with just a description.
export async function saveLibrarySample(sampleId: string | null, input: unknown, source: unknown = {}) {
  const ctx = await requirePermission("suppliers.manage");
  const parsed = librarySampleSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  const studioId = ctx.studio.id;
  const label = d.label ? tidyLabel(d.label) : null;

  let finishId: string | null = null;
  let supplierId: string | null = null;
  if (d.finishId) {
    const finish = await getFinish(studioId, d.finishId);
    if (!finish) return { ok: false as const, fieldErrors: { finishId: ["Choose a finish from the list"] } };
    finishId = finish.id;
    supplierId = finish.supplierId;
  }

  if (sampleId) {
    if (!uuid.safeParse(sampleId).success) return gone;
    const updated = await db
      .update(librarySamples)
      .set({ name: d.name, label, notes: blank(d.notes), finishId, ...(supplierId ? { supplierId } : {}), updatedAt: new Date() })
      .where(and(eq(librarySamples.studioId, studioId), eq(librarySamples.id, sampleId)))
      .returning({ id: librarySamples.id });
    return updated[0] ? { ok: true as const, id: updated[0].id } : gone;
  }

  const from = sourceSchema.safeParse(source);
  let productId: string | null = null;
  let requestId: string | null = null;
  if (from.success && "productId" in from.data) {
    const [product] = await db.select({ id: products.id, supplierId: products.supplierId }).from(products).where(and(eq(products.studioId, studioId), eq(products.id, from.data.productId))).limit(1);
    if (!product) return fail("That product is no longer in the catalogue.");
    productId = product.id;
    supplierId = product.supplierId;
  } else if (from.success && "requestId" in from.data) {
    const [request] = await db.select().from(sampleRequests).where(and(eq(sampleRequests.studioId, studioId), eq(sampleRequests.id, from.data.requestId))).limit(1);
    if (!request) return fail("That sample request is no longer on the board.");
    requestId = request.id;
    productId = request.productId;
    finishId = finishId ?? request.finishId;
    supplierId = supplierId ?? request.supplierId;
  }

  const [row] = await db.insert(librarySamples).values({ studioId, name: d.name, label, notes: blank(d.notes), finishId, productId, supplierId, requestId, createdBy: ctx.user.id }).returning({ id: librarySamples.id });
  await db.insert(librarySampleEvents).values({ studioId, sampleId: row.id, action: "added", location: "in_studio", userId: ctx.user.id });
  await log(ctx, "library_sample.added", row.id, { name: d.name });
  return { ok: true as const, id: row.id };
}

// Check Out, Check In, Send to Supplier, Mark Lost and Mark Found. Each move is written to the sample's history.
export async function moveLibrarySample(sampleId: string, input: unknown) {
  const ctx = await requirePermission("suppliers.manage");
  const parsed = sampleMoveSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  const studioId = ctx.studio.id;
  const sample = uuid.safeParse(sampleId).success ? await getLibrarySample(studioId, sampleId) : null;
  if (!sample) return gone;

  let projectId: string | null = null;
  let clientId: string | null = null;
  if (d.action === "check_out") {
    const found = await getProject(studioId, d.projectId);
    if (!found) return { ok: false as const, fieldErrors: { projectId: ["Choose a project from the list"] } };
    projectId = found.project.id;
    clientId = found.project.clientId;
  } else if (d.action === "lost") {
    // Keep who had it last.
    projectId = sample.projectId;
    clientId = sample.clientId;
  }
  const next = sampleTransition(sample.location, d.action, { projectId, clientId, dueBackOn: d.dueBackOn, now: new Date() });
  if (!next) return fail(d.action === "check_out" ? "This sample is already out. Check it in first." : "That cannot be done from where the sample is now.");

  // The move only lands if the sample is still where it was, so two people cannot check it out at once.
  const updated = await db
    .update(librarySamples)
    .set({ ...next, updatedAt: new Date() })
    .where(and(eq(librarySamples.studioId, studioId), eq(librarySamples.id, sampleId), eq(librarySamples.location, sample.location)))
    .returning({ id: librarySamples.id });
  if (!updated[0]) return fail("Someone else just moved this sample. Refresh and try again.");
  await db.insert(librarySampleEvents).values({ studioId, sampleId, action: d.action, location: next.location, projectId: d.action === "check_in" ? sample.projectId : next.projectId, dueBackOn: next.dueBackOn, note: blank(d.note), userId: ctx.user.id });
  await log(ctx, `library_sample.${d.action}`, sampleId, { projectId: next.projectId });
  return { ok: true as const, location: next.location };
}

export async function deleteLibrarySample(sampleId: string) {
  const ctx = await requirePermission("suppliers.manage");
  if (!uuid.safeParse(sampleId).success) return gone;
  await db.delete(librarySamples).where(and(eq(librarySamples.studioId, ctx.studio.id), eq(librarySamples.id, sampleId)));
  await log(ctx, "library_sample.deleted", sampleId);
  return { ok: true as const };
}
