import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { floorPlans, photoTourRooms, photoTours, products } from "@/lib/db/schema";
import { finishesForRender } from "@/lib/finishes/queries";
import { getStyleProfile } from "@/lib/inspiration/queries";
import type { PlanGeometry } from "@/lib/plans/geometry";
import { layoutForPlan } from "@/lib/plans/placements";
import { sceneFinishes } from "@/lib/plans/scene-data";
import { loadSchedule, type ScheduleSlot } from "@/lib/selection/queries";
import { inputsKey } from "./status";
import { buildTourView, type TourView } from "./view";

// Every query takes the studio id and filters on it.

export type TourRow = typeof photoTours.$inferSelect;
export type TourRoomRow = typeof photoTourRooms.$inferSelect;

export async function getTour(studioId: string, projectId: string): Promise<TourRow | null> {
  const [row] = await db.select().from(photoTours).where(and(eq(photoTours.studioId, studioId), eq(photoTours.projectId, projectId))).limit(1);
  return row ?? null;
}

export async function getTourById(studioId: string, tourId: string): Promise<TourRow | null> {
  const [row] = await db.select().from(photoTours).where(and(eq(photoTours.studioId, studioId), eq(photoTours.id, tourId))).limit(1);
  return row ?? null;
}

export function listTourRooms(studioId: string, tourId: string) {
  return db.select().from(photoTourRooms).where(and(eq(photoTourRooms.studioId, studioId), eq(photoTourRooms.tourId, tourId))).orderBy(asc(photoTourRooms.createdAt));
}

export async function getTourRoom(studioId: string, id: string): Promise<TourRoomRow | null> {
  const [row] = await db.select().from(photoTourRooms).where(and(eq(photoTourRooms.studioId, studioId), eq(photoTourRooms.id, id))).limit(1);
  return row ?? null;
}

// The plans a tour can be built from: those with walls and rooms, newest first. A checked plan is preferred.
export async function tourPlans(studioId: string, projectId: string) {
  const rows = await db
    .select({ id: floorPlans.id, name: floorPlans.name, status: floorPlans.status, geometry: floorPlans.geometry, updatedAt: floorPlans.updatedAt })
    .from(floorPlans)
    .where(and(eq(floorPlans.studioId, studioId), eq(floorPlans.projectId, projectId)))
    .orderBy(desc(floorPlans.updatedAt));
  return rows.filter((p) => p.geometry.walls.length > 0 && p.geometry.rooms.length > 0 && p.status !== "extracting" && p.status !== "failed");
}

export type TourItem = {
  slot: { id: string; name: string; quantity: number };
  option: { productId: string; variantId: string; productName: string; supplierName: string; imageBlobPathname: string | null; imageUrl: string | null; widthMm: number | null; depthMm: number | null; heightMm: number | null; materials: string | null; colour: string | null };
};

// The room's selected products that can still be bought, the same rule renders follow.
function chosenOptions(slots: ScheduleSlot[]) {
  return slots.flatMap((slot) => {
    const option = slot.options.find((o) => o.selected && o.available && !o.discontinued);
    return option ? [{ slot, option }] : [];
  });
}

export type RoomInputs = { items: TourItem[]; finishes: string[]; profile: Awaited<ReturnType<typeof getStyleProfile>>; key: string };

// Everything one room's picture is made from right now, and its fingerprint. A space not linked to a project room
// has no products, finishes or room style, and is shown finished but empty.
export async function roomInputs(studioId: string, projectId: string, roomId: string | null, schedule?: Awaited<ReturnType<typeof loadSchedule>>): Promise<RoomInputs> {
  const [loaded, finishes, roomProfile, projectProfile] = await Promise.all([
    roomId ? (schedule ?? loadSchedule(studioId, projectId)) : null,
    roomId ? finishesForRender(studioId, projectId, roomId).catch(() => [] as string[]) : ([] as string[]),
    roomId ? getStyleProfile(studioId, projectId, roomId) : null,
    getStyleProfile(studioId, projectId, null),
  ]);
  const chosen = roomId ? chosenOptions(loaded?.rooms.find((r) => r.id === roomId)?.slots ?? []) : [];
  const details = chosen.length
    ? await db
        .select({ id: products.id, materials: products.materials, colour: products.colour })
        .from(products)
        .where(and(eq(products.studioId, studioId), inArray(products.id, chosen.map((c) => c.option.productId))))
    : [];
  const items: TourItem[] = chosen.map(({ slot, option }) => {
    const more = details.find((d) => d.id === option.productId);
    return {
      slot: { id: slot.id, name: slot.name, quantity: slot.quantity },
      option: { productId: option.productId, variantId: option.variantId, productName: option.productName, supplierName: option.supplierName, imageBlobPathname: option.imageBlobPathname, imageUrl: option.imageUrl, widthMm: option.widthMm, depthMm: option.depthMm, heightMm: option.heightMm, materials: more?.materials ?? null, colour: more?.colour ?? null },
    };
  });
  const profile = roomProfile ?? projectProfile;
  const key = inputsKey([...items.map((i) => `item:${i.slot.id}:${i.option.variantId}:${i.slot.quantity}`), ...finishes.map((f) => `finish:${f}`), `style:${profile?.id ?? ""}:${profile?.updatedAt?.toISOString() ?? ""}`]);
  return { items, finishes, profile, key };
}

// The finished tour for a viewer, or null when no room has a picture yet. `src` gives the address each picture is
// served from, which differs between the studio's preview and a presentation.
export async function loadTourView(studioId: string, projectId: string, src: (row: TourRoomRow) => string): Promise<TourView | null> {
  const tour = await getTour(studioId, projectId);
  if (!tour) return null;
  const [[plan], rows] = await Promise.all([
    db.select({ geometry: floorPlans.geometry }).from(floorPlans).where(and(eq(floorPlans.studioId, studioId), eq(floorPlans.id, tour.planId))).limit(1),
    listTourRooms(studioId, tour.id),
  ]);
  if (!plan) return null;
  const ready = rows.filter((r) => r.resultPathname && (r.status === "ready" || r.status === "generating" || r.status === "failed"));
  return buildTourView(
    plan.geometry as PlanGeometry,
    ready.map((r) => ({ planRoomId: r.planRoomId, src: src(r), standX: r.shotX, standY: r.shotY })),
    tour.startPlanRoomId,
  );
}

// Everything the studio's Photo Tour page shows: the plan, its placed furniture, and each room's state.
export async function loadTourWorkspace(studioId: string, projectId: string) {
  const plans = await tourPlans(studioId, projectId);
  if (!plans.length) return null;
  const tour = await getTour(studioId, projectId);
  const plan = plans.find((p) => p.id === tour?.planId) ?? plans.find((p) => p.status === "ready") ?? plans[0];
  const geometry = plan.geometry as PlanGeometry;
  const [rows, schedule] = await Promise.all([tour && tour.planId === plan.id ? listTourRooms(studioId, tour.id) : Promise.resolve([] as TourRoomRow[]), loadSchedule(studioId, projectId)]);
  const [{ pieces }, finishes] = await Promise.all([layoutForPlan(studioId, projectId, plan.id, geometry), sceneFinishes(studioId, projectId, "studio").catch(() => [])]);
  const projectRooms = new Set(schedule.rooms.map((r) => r.id));
  const inputs = await Promise.all(geometry.rooms.map((space) => roomInputs(studioId, projectId, space.roomId && projectRooms.has(space.roomId) ? space.roomId : null, schedule)));
  const spaces = geometry.rooms.map((space, i) => ({ space, row: rows.find((r) => r.planRoomId === space.id) ?? null, inputs: inputs[i], linked: Boolean(space.roomId && projectRooms.has(space.roomId)) }));
  return { plans: plans.map((p) => ({ id: p.id, name: p.name })), plan: { id: plan.id, name: plan.name, status: plan.status, geometry }, pieces, finishes, tour: tour && tour.planId === plan.id ? tour : null, spaces };
}
