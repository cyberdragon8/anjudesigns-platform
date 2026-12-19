"use server";

import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { requirePermission, type StudioContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { floorPlans, photoTourRooms, photoTours, rooms } from "@/lib/db/schema";
import { sniffImage } from "@/lib/inspiration/image-type";
import { removeStoredFile } from "@/lib/inspiration/store";
import { jobs } from "@/lib/jobs/start";
import type { PlanGeometry } from "@/lib/plans/geometry";
import { getProject } from "@/lib/projects/queries";
import { projectPrefix, readPrivateFile } from "@/lib/storage";
import { insidePolygon, distanceToEdge, roomPolygon, WALL_CLEARANCE_MM } from "@/lib/tour/geometry";
import { getTour, listTourRooms } from "@/lib/tour/queries";
import { photoTourReady } from "@/lib/tour/ready";
import { STALE_AFTER_MS } from "@/lib/tour/status";

const fail = (formError: string) => ({ ok: false as const, formError });
const uuid = z.uuid();
const notOn = fail("Photo Tour is not switched on yet.");
const missing = fail("That project or floor plan no longer exists.");
const log = (ctx: StudioContext, action: string, targetId: string, meta: Record<string, unknown>) => audit({ studioId: ctx.studio.id, userId: ctx.user.id, action, targetType: "photo_tour", targetId, meta });

async function scope(projectId: string) {
  const ctx = await requirePermission("projects.manage");
  if (!(await photoTourReady())) return null;
  const found = uuid.safeParse(projectId).success ? await getProject(ctx.studio.id, projectId) : null;
  return found ? { ctx, project: found.project } : null;
}

async function planFor(studioId: string, projectId: string, planId: string) {
  if (!uuid.safeParse(planId).success) return null;
  const [plan] = await db.select().from(floorPlans).where(and(eq(floorPlans.studioId, studioId), eq(floorPlans.id, planId))).limit(1);
  return plan && plan.projectId === projectId ? { ...plan, geometry: plan.geometry as PlanGeometry } : null;
}

// The project room a plan space is linked to, if it still belongs to this project.
async function linkedRooms(studioId: string, projectId: string, geometry: PlanGeometry) {
  const ids = geometry.rooms.map((r) => r.roomId).filter((id): id is string => Boolean(id));
  if (!ids.length) return new Set<string>();
  const rows = await db.select({ id: rooms.id }).from(rooms).where(and(eq(rooms.studioId, studioId), eq(rooms.projectId, projectId), inArray(rooms.id, ids)));
  return new Set(rows.map((r) => r.id));
}

// The project's tour, made on first use with the given plan. Choosing another plan starts the tour again, since
// its rooms and pictures belong to the old plan.
async function ensureTour(ctx: StudioContext, projectId: string, planId: string) {
  const existing = await getTour(ctx.studio.id, projectId);
  if (existing?.planId === planId) return existing;
  if (existing) {
    const old = await listTourRooms(ctx.studio.id, existing.id);
    await db.delete(photoTourRooms).where(and(eq(photoTourRooms.studioId, ctx.studio.id), eq(photoTourRooms.tourId, existing.id)));
    for (const row of old) for (const path of [row.basePathname, row.resultPathname]) if (path) await removeStoredFile(path);
    const [updated] = await db.update(photoTours).set({ planId, startPlanRoomId: null, updatedAt: new Date() }).where(and(eq(photoTours.studioId, ctx.studio.id), eq(photoTours.id, existing.id))).returning();
    await log(ctx, "photo_tour.plan_changed", existing.id, { projectId, planId });
    return updated;
  }
  const [created] = await db
    .insert(photoTours)
    .values({ studioId: ctx.studio.id, projectId, planId, createdBy: ctx.user.id })
    .onConflictDoUpdate({ target: photoTours.projectId, set: { updatedAt: new Date() } })
    .returning();
  await log(ctx, "photo_tour.created", created.id, { projectId, planId });
  return created;
}

export async function choosePlan(projectId: string, planId: string) {
  const s = await scope(projectId);
  if (!s) return notOn;
  const plan = await planFor(s.ctx.studio.id, projectId, planId);
  if (!plan) return missing;
  await ensureTour(s.ctx, projectId, plan.id);
  return { ok: true as const };
}

const startSchema = z.object({
  planId: z.uuid(),
  rooms: z
    .array(z.object({ planRoomId: z.string().min(1).max(40), basePathname: z.string().min(1).max(600), notes: z.string().trim().max(1000, "Keep the notes under 1,000 characters").optional() }))
    .min(1, "Choose at least one room")
    .max(80),
});

// Starts making the 360 degree picture of each room given. The browser has already captured each room's plain view
// from the 3D model and uploaded it to the project's folder.
export async function startPanoramas(projectId: string, input: unknown) {
  const parsed = startSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the rooms and try again.");
  const s = await scope(projectId);
  if (!s) return notOn;
  const plan = await planFor(s.ctx.studio.id, projectId, parsed.data.planId);
  if (!plan) return missing;
  const tour = await ensureTour(s.ctx, projectId, plan.id);
  const existing = await listTourRooms(s.ctx.studio.id, tour.id);
  const linked = await linkedRooms(s.ctx.studio.id, projectId, plan.geometry);
  const prefix = projectPrefix(s.ctx.studio.id, projectId);

  const started: string[] = [];
  for (const request of parsed.data.rooms) {
    const space = plan.geometry.rooms.find((r) => r.id === request.planRoomId);
    const discard = () => removeStoredFile(request.basePathname);
    if (!space || !request.basePathname.startsWith(prefix) || request.basePathname.includes("..")) {
      if (request.basePathname.startsWith(prefix)) await discard();
      continue;
    }
    const row = existing.find((r) => r.planRoomId === space.id);
    // A room already being made is left to finish, unless it has stopped responding.
    if (row?.status === "generating" && row.startedAt && Date.now() - row.startedAt.getTime() < STALE_AFTER_MS) {
      await discard();
      continue;
    }
    const bytes = await readPrivateFile(request.basePathname).catch(() => null);
    const type = bytes ? sniffImage(bytes) : null;
    if (!type || type.contentType !== "image/jpeg") {
      await discard();
      continue;
    }
    const values = {
      roomId: space.roomId && linked.has(space.roomId) ? space.roomId : null,
      basePathname: request.basePathname,
      status: "generating" as const,
      startedAt: new Date(),
      error: null,
      updatedAt: new Date(),
      ...(request.notes !== undefined ? { notes: request.notes || null } : {}),
    };
    const [saved] = await db
      .insert(photoTourRooms)
      .values({ studioId: s.ctx.studio.id, tourId: tour.id, planRoomId: space.id, createdBy: s.ctx.user.id, ...values })
      .onConflictDoUpdate({ target: [photoTourRooms.tourId, photoTourRooms.planRoomId], set: values })
      .returning({ id: photoTourRooms.id });
    if (row?.basePathname && row.basePathname !== request.basePathname) await removeStoredFile(row.basePathname);
    started.push(saved.id);
  }
  if (!started.length) return fail("Those rooms are already being made, or their views could not be saved. Try again in a moment.");
  await log(s.ctx, "photo_tour.started", tour.id, { projectId, rooms: started.length });
  await jobs.photoTour(s.ctx.studio.id, tour.id, started);
  return { ok: true as const, started: started.length };
}

const pointSchema = z.object({ planId: z.uuid(), planRoomId: z.string().min(1).max(40), point: z.object({ x: z.number().int(), y: z.number().int() }).nullable() });

// Where the camera stands in a room. Empty puts it back in the middle. The next picture is taken from here.
export async function setStandingPoint(projectId: string, input: unknown) {
  const parsed = pointSchema.safeParse(input);
  if (!parsed.success) return fail("Choose a point inside the room.");
  const s = await scope(projectId);
  if (!s) return notOn;
  const plan = await planFor(s.ctx.studio.id, projectId, parsed.data.planId);
  const space = plan?.geometry.rooms.find((r) => r.id === parsed.data.planRoomId);
  if (!plan || !space) return missing;
  const { point } = parsed.data;
  if (point) {
    const polygon = roomPolygon(space);
    if (!insidePolygon(point, polygon) || distanceToEdge(point, polygon) < WALL_CLEARANCE_MM) return fail("Stand at least 30 cm inside the room, away from the walls.");
  }
  const tour = await ensureTour(s.ctx, projectId, plan.id);
  const values = { standX: point?.x ?? null, standY: point?.y ?? null, updatedAt: new Date() };
  await db
    .insert(photoTourRooms)
    .values({ studioId: s.ctx.studio.id, tourId: tour.id, planRoomId: space.id, createdBy: s.ctx.user.id, ...values })
    .onConflictDoUpdate({ target: [photoTourRooms.tourId, photoTourRooms.planRoomId], set: values });
  return { ok: true as const };
}

// The room the tour opens in.
export async function setStartRoom(projectId: string, input: unknown) {
  const parsed = z.object({ planRoomId: z.string().min(1).max(40) }).safeParse(input);
  if (!parsed.success) return fail("Choose a room.");
  const s = await scope(projectId);
  if (!s) return notOn;
  const tour = await getTour(s.ctx.studio.id, projectId);
  const plan = tour ? await planFor(s.ctx.studio.id, projectId, tour.planId) : null;
  if (!tour || !plan?.geometry.rooms.some((r) => r.id === parsed.data.planRoomId)) return missing;
  await db.update(photoTours).set({ startPlanRoomId: parsed.data.planRoomId, updatedAt: new Date() }).where(and(eq(photoTours.studioId, s.ctx.studio.id), eq(photoTours.id, tour.id)));
  return { ok: true as const };
}
