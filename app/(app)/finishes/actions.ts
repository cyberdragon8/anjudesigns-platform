"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requirePermission, type StudioContext } from "@/lib/auth/session";
import { getSupplier } from "@/lib/catalogue/queries";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { finishes, products, projectFinishes, rooms, sampleRequests } from "@/lib/db/schema";
import { getFinish } from "@/lib/finishes/queries";
import { sampleMove, type SampleStatus } from "@/lib/finishes/samples";
import { finishImagePrefix, finishSchema, parseTags, projectFinishSchema, sampleRequestSchema, sampleStatusSchema } from "@/lib/finishes/validation";
import { removeStoredFile } from "@/lib/inspiration/store";
import { getProject } from "@/lib/projects/queries";
import { blank } from "@/lib/validation/projects";

const invalid = (error: z.ZodError) => ({ ok: false as const, fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[] | undefined> });
const fail = (formError: string) => ({ ok: false as const, formError });
const uuid = z.uuid();
const log = (ctx: StudioContext, action: string, targetType: string, targetId: string, meta?: Record<string, unknown>) => audit({ studioId: ctx.studio.id, userId: ctx.user.id, action, targetType, targetId, meta });
const typeFromPath = (pathname: string) => (pathname.endsWith(".png") ? "image/png" : pathname.endsWith(".webp") ? "image/webp" : "image/jpeg");

// The finish library ---------------------------------------------------------------------------------------------

export async function saveFinish(finishId: string | null, input: unknown) {
  const ctx = await requirePermission("suppliers.manage");
  const parsed = finishSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  if (d.imagePathname && (!d.imagePathname.startsWith(finishImagePrefix(ctx.studio.id)) || d.imagePathname.includes(".."))) return fail("That picture could not be saved. Upload it again.");
  if (d.supplierId && !(await getSupplier(ctx.studio.id, d.supplierId))) return { ok: false as const, fieldErrors: { supplierId: ["Choose a supplier from the list"] } };

  const values = {
    kind: d.kind,
    name: d.name,
    brand: blank(d.brand),
    code: blank(d.code),
    colourHex: d.colourHex ? d.colourHex.toLowerCase() : null,
    imagePathname: blank(d.imagePathname),
    imageContentType: d.imagePathname ? typeFromPath(d.imagePathname) : null,
    imageUrl: blank(d.imageUrl),
    supplierId: blank(d.supplierId),
    finish: blank(d.finish),
    priceNote: blank(d.priceNote),
    tags: parseTags(d.tags),
    notes: blank(d.notes),
  };

  if (finishId) {
    const before = uuid.safeParse(finishId).success ? await getFinish(ctx.studio.id, finishId) : null;
    if (!before) return fail("That finish no longer exists.");
    await db
      .update(finishes)
      .set({ ...values, updatedAt: new Date() })
      .where(and(eq(finishes.studioId, ctx.studio.id), eq(finishes.id, finishId)));
    if (before.imagePathname && before.imagePathname !== values.imagePathname) await removeStoredFile(before.imagePathname);
    await log(ctx, "finish.updated", "finish", finishId);
    return { ok: true as const, id: finishId };
  }
  const [row] = await db.insert(finishes).values({ studioId: ctx.studio.id, ...values }).returning({ id: finishes.id });
  await log(ctx, "finish.created", "finish", row.id, { kind: d.kind });
  return { ok: true as const, id: row.id };
}

export async function deleteFinish(finishId: string) {
  const ctx = await requirePermission("suppliers.manage");
  const finish = uuid.safeParse(finishId).success ? await getFinish(ctx.studio.id, finishId) : null;
  if (!finish) return fail("That finish no longer exists.");
  await db.delete(finishes).where(and(eq(finishes.studioId, ctx.studio.id), eq(finishes.id, finishId)));
  if (finish.imagePathname) await removeStoredFile(finish.imagePathname);
  await log(ctx, "finish.deleted", "finish", finishId);
  return { ok: true as const };
}

// Finishes on a project ------------------------------------------------------------------------------------------

async function projectScope(projectId: string) {
  const ctx = await requirePermission("projects.manage");
  const found = uuid.safeParse(projectId).success ? await getProject(ctx.studio.id, projectId) : null;
  return found ? { ctx, project: found.project } : null;
}

export async function addProjectFinish(projectId: string, input: unknown) {
  const parsed = projectFinishSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await projectScope(projectId);
  if (!s) return fail("That project no longer exists.");
  const d = parsed.data;
  if (!(await getFinish(s.ctx.studio.id, d.finishId))) return { ok: false as const, fieldErrors: { finishId: ["Choose a finish from the library"] } };
  if (d.roomId) {
    const [room] = await db.select({ id: rooms.id }).from(rooms).where(and(eq(rooms.studioId, s.ctx.studio.id), eq(rooms.projectId, projectId), eq(rooms.id, d.roomId))).limit(1);
    if (!room) return { ok: false as const, fieldErrors: { roomId: ["Choose a room from the list"] } };
  }
  const [row] = await db.insert(projectFinishes).values({ studioId: s.ctx.studio.id, projectId, roomId: blank(d.roomId), finishId: d.finishId, location: d.location }).returning({ id: projectFinishes.id });
  await log(s.ctx, "project_finish.added", "project", projectId, { finishId: d.finishId, roomId: d.roomId || null });
  return { ok: true as const, id: row.id };
}

export async function setProjectFinishStatus(projectId: string, projectFinishId: string, status: unknown) {
  const next = z.enum(["proposed", "approved"]).safeParse(status);
  const s = await projectScope(projectId);
  if (!s || !next.success || !uuid.safeParse(projectFinishId).success) return fail("That finish is no longer on this project.");
  const updated = await db
    .update(projectFinishes)
    .set({ status: next.data })
    .where(and(eq(projectFinishes.studioId, s.ctx.studio.id), eq(projectFinishes.projectId, projectId), eq(projectFinishes.id, projectFinishId)))
    .returning({ id: projectFinishes.id });
  if (!updated[0]) return fail("That finish is no longer on this project.");
  await log(s.ctx, "project_finish.status", "project", projectId, { projectFinishId, status: next.data });
  return { ok: true as const };
}

export async function removeProjectFinish(projectId: string, projectFinishId: string) {
  const s = await projectScope(projectId);
  if (!s || !uuid.safeParse(projectFinishId).success) return fail("That finish is no longer on this project.");
  await db.delete(projectFinishes).where(and(eq(projectFinishes.studioId, s.ctx.studio.id), eq(projectFinishes.projectId, projectId), eq(projectFinishes.id, projectFinishId)));
  await log(s.ctx, "project_finish.removed", "project", projectId, { projectFinishId });
  return { ok: true as const };
}

// Samples --------------------------------------------------------------------------------------------------------

const sourceSchema = z.union([z.object({ finishId: z.uuid() }), z.object({ productId: z.uuid() })]);

// Asks for a sample of a finish from the library or a product in the catalogue.
export async function requestSample(source: unknown, input: unknown) {
  const ctx = await requirePermission("suppliers.manage");
  const from = sourceSchema.safeParse(source);
  if (!from.success) return fail("Choose a finish or product to sample.");
  const parsed = sampleRequestSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;

  let finishId: string | null = null;
  let productId: string | null = null;
  let supplierId: string | null = null;
  if ("finishId" in from.data) {
    const finish = await getFinish(ctx.studio.id, from.data.finishId);
    if (!finish) return fail("That finish no longer exists.");
    finishId = finish.id;
    supplierId = finish.supplierId;
  } else {
    const [product] = await db.select({ id: products.id, supplierId: products.supplierId }).from(products).where(and(eq(products.studioId, ctx.studio.id), eq(products.id, from.data.productId))).limit(1);
    if (!product) return fail("That product no longer exists.");
    productId = product.id;
    supplierId = product.supplierId;
  }
  if (d.projectId && !(await getProject(ctx.studio.id, d.projectId))) return { ok: false as const, fieldErrors: { projectId: ["Choose a project from the list"] } };

  const [row] = await db
    .insert(sampleRequests)
    .values({ studioId: ctx.studio.id, projectId: blank(d.projectId), finishId, productId, supplierId, description: d.description, quantity: Number(d.quantity), requestedBy: ctx.user.id, dueBackOn: blank(d.dueBackOn), notes: blank(d.notes) })
    .returning({ id: sampleRequests.id });
  await log(ctx, "sample.requested", "sample_request", row.id, { finishId, productId });
  return { ok: true as const, id: row.id };
}

export async function moveSample(sampleId: string, to: unknown) {
  const ctx = await requirePermission("suppliers.manage");
  const status = sampleStatusSchema.safeParse(to);
  if (!status.success || !uuid.safeParse(sampleId).success) return fail("That sample could not be moved.");
  const [sample] = await db.select({ status: sampleRequests.status }).from(sampleRequests).where(and(eq(sampleRequests.studioId, ctx.studio.id), eq(sampleRequests.id, sampleId))).limit(1);
  if (!sample) return fail("That sample is no longer on the board.");
  const patch = sampleMove(sample.status as SampleStatus, status.data, new Date());
  if (!patch) return fail("A sample can move forward, or back one step at a time.");
  await db
    .update(sampleRequests)
    .set({ ...patch, updatedAt: new Date() })
    .where(and(eq(sampleRequests.studioId, ctx.studio.id), eq(sampleRequests.id, sampleId)));
  await log(ctx, "sample.moved", "sample_request", sampleId, { from: sample.status, to: status.data });
  return { ok: true as const };
}

export async function setSampleDueBack(sampleId: string, dueBackOn: unknown) {
  const ctx = await requirePermission("suppliers.manage");
  const date = z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).safeParse(dueBackOn);
  if (!date.success || !uuid.safeParse(sampleId).success) return fail("Choose a date, or leave it empty.");
  const updated = await db
    .update(sampleRequests)
    .set({ dueBackOn: date.data || null, updatedAt: new Date() })
    .where(and(eq(sampleRequests.studioId, ctx.studio.id), eq(sampleRequests.id, sampleId)))
    .returning({ id: sampleRequests.id });
  if (!updated[0]) return fail("That sample is no longer on the board.");
  return { ok: true as const };
}

export async function deleteSample(sampleId: string) {
  const ctx = await requirePermission("suppliers.manage");
  if (!uuid.safeParse(sampleId).success) return fail("That sample is no longer on the board.");
  await db.delete(sampleRequests).where(and(eq(sampleRequests.studioId, ctx.studio.id), eq(sampleRequests.id, sampleId)));
  await log(ctx, "sample.deleted", "sample_request", sampleId);
  return { ok: true as const };
}
