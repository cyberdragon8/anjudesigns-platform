"use server";

import { and, eq, max } from "drizzle-orm";
import { z } from "zod";
import { requirePermission, type StudioContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { accessPoints, siteVisits } from "@/lib/db/schema";
import { sniffImage } from "@/lib/inspiration/image-type";
import { removeStoredFile } from "@/lib/inspiration/store";
import { getProject, getRoom } from "@/lib/projects/queries";
import { getAccessPoint } from "@/lib/sourcing/queries";
import { projectPrefix, readPrivateFile } from "@/lib/storage";
import { blank } from "@/lib/validation/projects";
import { accessFields, accessPointSchema, MAX_ACCESS_PHOTOS, parseMm } from "@/lib/validation/sourcing";

const invalid = (error: z.ZodError) => ({ ok: false as const, fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[] | undefined> });
const fail = (formError: string) => ({ ok: false as const, formError });
const missing = fail("That project, room or opening no longer exists.");
const uuid = z.uuid();
const log = (ctx: StudioContext, action: string, projectId: string, meta?: Record<string, unknown>) => audit({ studioId: ctx.studio.id, userId: ctx.user.id, action, targetType: "project", targetId: projectId, meta });

async function scope(projectId: string) {
  const ctx = await requirePermission("projects.manage");
  const found = uuid.safeParse(projectId).success ? await getProject(ctx.studio.id, projectId) : null;
  return found ? { ctx, project: found.project } : null;
}

// Adds or changes one access size. Sizes that the kind of opening does not use are cleared, so a door never keeps a lift's depth.
export async function saveAccessPoint(projectId: string, accessId: string | null, input: unknown, visitId?: string | null) {
  const parsed = accessPointSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await scope(projectId);
  if (!s) return missing;
  const d = parsed.data;
  if (d.roomId && !(await getRoom(s.ctx.studio.id, projectId, d.roomId))) return { ok: false as const, fieldErrors: { roomId: ["Choose a room from the list"] } };
  const used = new Set(accessFields[d.kind].map((f) => f.name));
  const size = (name: "widthMm" | "heightMm" | "depthMm" | "diagonalMm" | "turnMm") => (used.has(name) ? parseMm(d[name]) : null);
  const values = { kind: d.kind, label: d.label, roomId: blank(d.roomId), widthMm: size("widthMm"), heightMm: size("heightMm"), depthMm: size("depthMm"), diagonalMm: size("diagonalMm"), turnMm: size("turnMm"), notes: blank(d.notes) };

  if (accessId) {
    if (!uuid.safeParse(accessId).success) return missing;
    const updated = await db
      .update(accessPoints)
      .set({ ...values, updatedAt: new Date() })
      .where(and(eq(accessPoints.studioId, s.ctx.studio.id), eq(accessPoints.projectId, projectId), eq(accessPoints.id, accessId)))
      .returning({ id: accessPoints.id });
    return updated[0] ? { ok: true as const, id: updated[0].id } : missing;
  }
  // A size recorded on a site visit remembers which visit, when that visit belongs to this project.
  let siteVisitId: string | null = null;
  if (visitId && uuid.safeParse(visitId).success) {
    const [visit] = await db.select({ id: siteVisits.id }).from(siteVisits).where(and(eq(siteVisits.studioId, s.ctx.studio.id), eq(siteVisits.projectId, projectId), eq(siteVisits.id, visitId))).limit(1);
    siteVisitId = visit?.id ?? null;
  }
  const [{ last }] = await db.select({ last: max(accessPoints.sortOrder) }).from(accessPoints).where(and(eq(accessPoints.studioId, s.ctx.studio.id), eq(accessPoints.projectId, projectId)));
  const [created] = await db.insert(accessPoints).values({ studioId: s.ctx.studio.id, projectId, siteVisitId, sortOrder: (last ?? -1) + 1, createdBy: s.ctx.user.id, ...values }).returning({ id: accessPoints.id });
  await log(s.ctx, "fit.access_added", projectId, { kind: d.kind, label: d.label });
  return { ok: true as const, id: created.id };
}

export async function deleteAccessPoint(projectId: string, accessId: string) {
  const s = await scope(projectId);
  const row = s && uuid.safeParse(accessId).success ? await getAccessPoint(s.ctx.studio.id, accessId) : null;
  if (!s || !row || row.projectId !== projectId) return missing;
  await db.delete(accessPoints).where(and(eq(accessPoints.studioId, s.ctx.studio.id), eq(accessPoints.id, accessId)));
  await Promise.all(row.photos.map((p) => removeStoredFile(p).catch(() => undefined)));
  await log(s.ctx, "fit.access_removed", projectId, { label: row.label });
  return { ok: true as const };
}

// Records a photo that the browser has already sent to the private store under this project.
export async function addAccessPhoto(projectId: string, accessId: string, pathname: unknown) {
  const s = await scope(projectId);
  const row = s && uuid.safeParse(accessId).success ? await getAccessPoint(s.ctx.studio.id, accessId) : null;
  if (!s || !row || row.projectId !== projectId) return missing;
  if (typeof pathname !== "string" || pathname.length > 600 || pathname.includes("..") || !pathname.startsWith(projectPrefix(s.ctx.studio.id, projectId))) return fail("That photo could not be saved. Try again.");
  if (row.photos.length >= MAX_ACCESS_PHOTOS) {
    await removeStoredFile(pathname).catch(() => undefined);
    return fail(`An opening can have up to ${MAX_ACCESS_PHOTOS} photos.`);
  }
  // Trust the file's real contents, not what the browser said it was.
  const bytes = await readPrivateFile(pathname).catch(() => null);
  if (!bytes || !sniffImage(bytes)) {
    await removeStoredFile(pathname).catch(() => undefined);
    return fail("That file is not a JPG, PNG, WebP or GIF image.");
  }
  await db.update(accessPoints).set({ photos: [...row.photos, pathname], updatedAt: new Date() }).where(and(eq(accessPoints.studioId, s.ctx.studio.id), eq(accessPoints.id, accessId)));
  return { ok: true as const };
}

export async function removeAccessPhoto(projectId: string, accessId: string, index: number) {
  const s = await scope(projectId);
  const row = s && uuid.safeParse(accessId).success ? await getAccessPoint(s.ctx.studio.id, accessId) : null;
  if (!s || !row || row.projectId !== projectId || !Number.isInteger(index) || !row.photos[index]) return missing;
  const pathname = row.photos[index];
  await db.update(accessPoints).set({ photos: row.photos.filter((_, i) => i !== index), updatedAt: new Date() }).where(and(eq(accessPoints.studioId, s.ctx.studio.id), eq(accessPoints.id, accessId)));
  await removeStoredFile(pathname).catch(() => undefined);
  return { ok: true as const };
}
