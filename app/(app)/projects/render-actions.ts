"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requirePermission, type StudioContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { renders } from "@/lib/db/schema";
import { sniffImage } from "@/lib/inspiration/image-type";
import { getInspirationItem } from "@/lib/inspiration/queries";
import { removeStoredFile } from "@/lib/inspiration/store";
import { getProject, getRoom } from "@/lib/projects/queries";
import { loadSchedule } from "@/lib/selection/queries";
import { jobs } from "@/lib/jobs/start";
import { getRender } from "@/lib/renders/generate";
import { readinessProblem, roomReadiness } from "@/lib/renders/readiness";
import { projectPrefix, readPrivateFile } from "@/lib/storage";

const fail = (formError: string) => ({ ok: false as const, formError });
const missing = fail("That project, room or render no longer exists.");
const uuid = z.uuid();
const notes = z.string().trim().max(1000, "Keep the notes under 1,000 characters");
const log = (ctx: StudioContext, action: string, renderId: string, projectId: string) => audit({ studioId: ctx.studio.id, userId: ctx.user.id, action, targetType: "render", targetId: renderId, meta: { projectId } });

const createSchema = z.object({
  roomId: z.uuid("Choose a room"),
  notes,
  base: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("none") }),
    // A photo of the room already uploaded under Inspiration.
    z.object({ kind: z.literal("photo"), itemId: z.uuid("Choose a photo") }),
    // A view captured from the 3D plan and uploaded to the project's folder.
    z.object({ kind: z.literal("view"), pathname: z.string().min(1).max(600) }),
  ]),
});

async function scope(projectId: string) {
  const ctx = await requirePermission("projects.manage");
  const found = uuid.safeParse(projectId).success ? await getProject(ctx.studio.id, projectId) : null;
  return found ? { ctx, project: found.project } : null;
}

// A render may only show products the studio can buy, so every item in the room needs one first.
async function notReady(ctx: StudioContext, projectId: string, roomId: string) {
  const room = (await loadSchedule(ctx.studio.id, projectId)).rooms.find((r) => r.id === roomId);
  return readinessProblem(roomReadiness(room?.slots ?? []));
}

async function busy(ctx: StudioContext, roomId: string) {
  const rows = await db
    .select({ id: renders.id, createdAt: renders.createdAt })
    .from(renders)
    .where(and(eq(renders.studioId, ctx.studio.id), eq(renders.roomId, roomId), eq(renders.status, "generating")))
    .limit(5);
  // A render that has been going for more than ten minutes has stopped. Close it so it does not block new ones.
  const stale = rows.filter((r) => Date.now() - r.createdAt.getTime() > 10 * 60 * 1000);
  for (const r of stale) await db.update(renders).set({ status: "failed", error: "This render stopped responding. Try again." }).where(eq(renders.id, r.id));
  return rows.length > stale.length;
}

export async function createRender(projectId: string, input: unknown) {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined> };
  const s = await scope(projectId);
  const room = s ? await getRoom(s.ctx.studio.id, projectId, parsed.data.roomId) : null;
  if (!s || !room) return missing;
  const problem = await notReady(s.ctx, projectId, room.id);
  if (problem) return fail(problem);
  if (await busy(s.ctx, room.id)) return fail("A render for this room is already being made. Wait for it to finish.");

  const { base } = parsed.data;
  let basePathname: string | null = null;
  let baseContentType: string | null = null;
  if (base.kind === "photo") {
    const item = await getInspirationItem(s.ctx.studio.id, base.itemId);
    if (!item || item.projectId !== projectId || item.source !== "photo") return fail("That photo is no longer available. Choose another.");
    basePathname = item.blobPathname;
    baseContentType = item.contentType;
  } else if (base.kind === "view") {
    if (!base.pathname.startsWith(projectPrefix(s.ctx.studio.id, projectId)) || base.pathname.includes("..")) return fail("That view could not be saved. Try again.");
    const bytes = await readPrivateFile(base.pathname).catch(() => null);
    const type = bytes ? sniffImage(bytes) : null;
    if (!bytes || !type || type.contentType === "image/gif") {
      await removeStoredFile(base.pathname);
      return fail("That view could not be saved. Try again.");
    }
    basePathname = base.pathname;
    baseContentType = type.contentType;
  }

  const [row] = await db
    .insert(renders)
    .values({ studioId: s.ctx.studio.id, projectId, roomId: room.id, baseKind: base.kind, basePathname, baseContentType, notes: parsed.data.notes || null, createdBy: s.ctx.user.id })
    .returning({ id: renders.id });
  await log(s.ctx, "render.requested", row.id, projectId);
  await jobs.render(s.ctx.studio.id, row.id);
  return { ok: true as const, renderId: row.id };
}

// Makes a fresh version from the same starting image, using the room's current selections and any new notes.
export async function makeNewVersion(projectId: string, renderId: string, notesInput: unknown) {
  const parsed = notes.safeParse(notesInput);
  if (!parsed.success) return { ok: false as const, fieldErrors: { notes: [parsed.error.issues[0].message] } };
  const s = await scope(projectId);
  const previous = s && uuid.safeParse(renderId).success ? await getRender(s.ctx.studio.id, renderId) : null;
  if (!s || !previous || previous.projectId !== projectId) return missing;
  const problem = await notReady(s.ctx, projectId, previous.roomId);
  if (problem) return fail(problem);
  if (await busy(s.ctx, previous.roomId)) return fail("A render for this room is already being made. Wait for it to finish.");

  const [row] = await db
    .insert(renders)
    .values({ studioId: s.ctx.studio.id, projectId, roomId: previous.roomId, baseKind: previous.baseKind, basePathname: previous.basePathname, baseContentType: previous.baseContentType, notes: parsed.data || null, parentId: previous.parentId ?? previous.id, createdBy: s.ctx.user.id })
    .returning({ id: renders.id });
  await log(s.ctx, "render.new_version", row.id, projectId);
  await jobs.render(s.ctx.studio.id, row.id);
  return { ok: true as const, renderId: row.id };
}

export async function deleteRender(projectId: string, renderId: string) {
  const s = await scope(projectId);
  const render = s && uuid.safeParse(renderId).success ? await getRender(s.ctx.studio.id, renderId) : null;
  if (!s || !render || render.projectId !== projectId) return missing;
  await db.delete(renders).where(and(eq(renders.studioId, s.ctx.studio.id), eq(renders.id, renderId)));
  // A picture is kept while another render still uses it as its starting point.
  const stillUsed = async (pathname: string) => (await db.select({ id: renders.id }).from(renders).where(and(eq(renders.studioId, s.ctx.studio.id), eq(renders.basePathname, pathname))).limit(1)).length > 0;
  if (render.resultPathname && !(await stillUsed(render.resultPathname))) await removeStoredFile(render.resultPathname);
  // A captured 3D view belongs to its renders. A room photo belongs to Inspiration and is left alone.
  if (render.baseKind === "view" && render.basePathname && !(await stillUsed(render.basePathname))) {
    const asResult = await db.select({ id: renders.id }).from(renders).where(and(eq(renders.studioId, s.ctx.studio.id), eq(renders.resultPathname, render.basePathname))).limit(1);
    if (!asResult.length) await removeStoredFile(render.basePathname);
  }
  await log(s.ctx, "render.deleted", renderId, projectId);
  return { ok: true as const };
}

const changeSchema = z.object({ slotId: z.uuid("Choose the item to change"), notes });

// Changes one item in a finished render to the product now selected for it, leaving the rest of the picture alone.
export async function changeOneItem(projectId: string, renderId: string, input: unknown) {
  const parsed = changeSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined> };
  const s = await scope(projectId);
  const previous = s && uuid.safeParse(renderId).success ? await getRender(s.ctx.studio.id, renderId) : null;
  if (!s || !previous || previous.projectId !== projectId) return missing;
  if (previous.status !== "ready" || !previous.resultPathname || !previous.resultContentType) return fail("Only a finished render can be changed.");
  const room = (await loadSchedule(s.ctx.studio.id, projectId)).rooms.find((r) => r.id === previous.roomId);
  const slot = room?.slots.find((x) => x.id === parsed.data.slotId);
  const chosen = slot?.options.find((o) => o.selected);
  if (!slot || !chosen) return { ok: false as const, fieldErrors: { slotId: ["That item has no product selected. Select one on the Selections page first."] } };
  if (chosen.discontinued || !chosen.available) return { ok: false as const, fieldErrors: { slotId: ["The product selected for that item is no longer available to buy. Select another on the Selections page."] } };
  if (await busy(s.ctx, previous.roomId)) return fail("A render for this room is already being made. Wait for it to finish.");

  const [row] = await db
    .insert(renders)
    .values({
      studioId: s.ctx.studio.id,
      projectId,
      roomId: previous.roomId,
      // The picture being changed is kept as this version's "before".
      baseKind: "view",
      basePathname: previous.resultPathname,
      baseContentType: previous.resultContentType,
      editOfPathname: previous.resultPathname,
      editOfContentType: previous.resultContentType,
      editSlotId: slot.id,
      notes: parsed.data.notes || null,
      parentId: previous.parentId ?? previous.id,
      createdBy: s.ctx.user.id,
    })
    .returning({ id: renders.id });
  await log(s.ctx, "render.item_changed", row.id, projectId);
  await jobs.render(s.ctx.studio.id, row.id);
  return { ok: true as const, renderId: row.id };
}
