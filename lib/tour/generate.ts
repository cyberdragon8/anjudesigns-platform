import "server-only";
import { randomUUID } from "node:crypto";
import { put } from "@vercel/blob";
import { and, eq, sql } from "drizzle-orm";
import { models } from "@/lib/ai/models";
import { generatePanoramaImage } from "@/lib/ai/panorama";
import type { RenderImage } from "@/lib/ai/render-room";
import { db } from "@/lib/db";
import { floorPlans, photoTourRooms, type RenderReference } from "@/lib/db/schema";
import { formatDimensions } from "@/lib/format";
import { sniffImage } from "@/lib/inspiration/image-type";
import { removeStoredFile } from "@/lib/inspiration/store";
import { safeFetch } from "@/lib/net/safe-fetch";
import type { PlanGeometry } from "@/lib/plans/geometry";
import { layoutForPlan } from "@/lib/plans/placements";
import { getRoom } from "@/lib/projects/queries";
import type { RenderItem } from "@/lib/renders/prompt";
import { projectPrefix, readPrivateFile } from "@/lib/storage";
import { chooseCentreYaw, insidePolygon, openingCentres, roomPolygon, rollForYaw, standingPointFor } from "./geometry";
import { finishPanorama, PANORAMA_WIDTH, prepareBase } from "./image";
import { buildPanoramaPrompt, MAX_TOUR_REFERENCES } from "./prompt";
import { getTourById, getTourRoom, roomInputs } from "./queries";

const mm = (v: number | null) => (v ? `${v} mm` : null);
export const PANORAMA_FAILED = "This room's picture could not be made. Try again in a moment.";

// Makes one room's 360 degree picture. Runs as one step of the photo tour job, which retries it on failure, so an
// error is thrown back to the job until the last attempt, when the room is marked as failed instead.
export async function generatePanorama(studioId: string, tourRoomId: string, lastAttempt: boolean) {
  const where = and(eq(photoTourRooms.studioId, studioId), eq(photoTourRooms.id, tourRoomId));
  try {
    const row = await getTourRoom(studioId, tourRoomId);
    if (!row || row.status !== "generating" || !row.basePathname) return;
    const tour = await getTourById(studioId, row.tourId);
    if (!tour) return;
    const [plan] = await db.select().from(floorPlans).where(and(eq(floorPlans.studioId, studioId), eq(floorPlans.id, tour.planId))).limit(1);
    const geometry = plan?.geometry as PlanGeometry | undefined;
    const space = geometry?.rooms.find((r) => r.id === row.planRoomId);
    if (!plan || !geometry || !space) {
      await db.update(photoTourRooms).set({ status: "failed", error: "This room is no longer on the floor plan.", updatedAt: new Date() }).where(where);
      return;
    }
    const projectRoom = row.roomId ? await getRoom(studioId, tour.projectId, row.roomId) : null;
    const inputs = await roomInputs(studioId, tour.projectId, projectRoom?.id ?? null);
    const at = standingPointFor(space, row.standX != null && row.standY != null ? { x: row.standX, y: row.standY } : null);

    // Furniture placed on the plan inside this room shows as blocks in the captured view. The picture sent to the
    // model is turned so they sit in its middle, or with none placed, so the join falls away from every opening.
    const { pieces } = await layoutForPlan(studioId, tour.projectId, plan.id, geometry);
    const polygon = roomPolygon(space);
    const mine = pieces.filter((p) => insidePolygon({ x: p.x, y: p.y }, polygon));
    const yaw = chooseCentreYaw(at, mine.map((p) => ({ x: p.x, y: p.y, area: p.size.widthMm * p.size.depthMm, flat: p.flat })), openingCentres(geometry, space));
    const fraction = rollForYaw(yaw, PANORAMA_WIDTH) / PANORAMA_WIDTH;

    // Product pictures: our stored copy when there is one, otherwise fetched from the supplier. Any that cannot be
    // fetched are described in words.
    const fetched: (RenderImage | null)[] = [];
    for (const [i, { option }] of inputs.items.entries()) {
      let image: RenderImage | null = null;
      if (i < MAX_TOUR_REFERENCES) {
        try {
          const bytes = option.imageBlobPathname ? await readPrivateFile(option.imageBlobPathname) : option.imageUrl ? (await safeFetch(option.imageUrl, { maxBytes: 6 * 1024 * 1024, accept: "image/*", timeoutMs: 12000 })).body : null;
          const type = bytes ? sniffImage(bytes) : null;
          if (bytes && type && type.contentType !== "image/gif") image = { data: bytes, contentType: type.contentType };
        } catch {
          image = null;
        }
      }
      fetched.push(image);
    }
    const items: RenderItem[] = inputs.items.map(({ slot, option }, i) => ({
      slot: slot.name,
      quantity: slot.quantity,
      productName: option.productName,
      materials: option.materials,
      colour: option.colour,
      sizeText: [mm(option.widthMm) && `${mm(option.widthMm)} wide`, mm(option.depthMm) && `${mm(option.depthMm)} deep`, mm(option.heightMm) && `${mm(option.heightMm)} high`].filter(Boolean).join(", ") || null,
      hasImage: Boolean(fetched[i]),
    }));
    const { prompt, parts } = buildPanoramaPrompt({
      roomName: projectRoom?.name ?? space.name,
      roomSize: projectRoom ? formatDimensions(projectRoom.lengthMm, projectRoom.widthMm, projectRoom.heightMm) : formatDimensions(space.width, space.depth, geometry.ceilingHeight),
      profile: inputs.profile?.content ?? null,
      items,
      finishes: inputs.finishes,
      notes: row.notes,
      blocks: mine.length > 0,
    });

    const base = await prepareBase(await readPrivateFile(row.basePathname), fraction);
    const images: RenderImage[] = [{ data: base, contentType: "image/jpeg" }, ...fetched.filter((f): f is RenderImage => Boolean(f))];
    const { image, costUsd } = await generatePanoramaImage(parts, images);
    const finished = await finishPanorama(image, fraction);

    const pathname = `${projectPrefix(studioId, tour.projectId)}tour/${randomUUID()}.jpg`;
    await put(pathname, finished, { access: "private", contentType: "image/jpeg", addRandomSuffix: false });
    const references: RenderReference[] = inputs.items.map(({ slot, option }, i) => ({ label: slot.name, productName: option.productName, supplierName: option.supplierName, variantId: option.variantId, used: Boolean(fetched[i]) }));
    const [updated] = await db
      .update(photoTourRooms)
      .set({
        status: "ready",
        resultPathname: pathname,
        resultContentType: "image/jpeg",
        shotX: at.x,
        shotY: at.y,
        version: sql`${photoTourRooms.version} + 1`,
        prompt,
        model: models.panorama,
        references,
        costUsd: costUsd == null ? null : costUsd.toFixed(4),
        inputsKey: inputs.key,
        error: null,
        generatedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(where, eq(photoTourRooms.status, "generating")))
      .returning({ id: photoTourRooms.id });
    // The earlier picture is replaced. If the room was reset while this one was being made, this one is dropped.
    if (!updated) await removeStoredFile(pathname);
    else if (row.resultPathname && row.resultPathname !== pathname) await removeStoredFile(row.resultPathname);
  } catch (error) {
    console.error("Photo tour room failed", tourRoomId, error);
    if (!lastAttempt) throw error;
    await db.update(photoTourRooms).set({ status: "failed", error: PANORAMA_FAILED, updatedAt: new Date() }).where(where);
  }
}

// The rooms of a tour that are waiting to be made, for the job to work through.
export async function pendingTourRooms(studioId: string, tourId: string): Promise<string[]> {
  const rows = await db
    .select({ id: photoTourRooms.id })
    .from(photoTourRooms)
    .where(and(eq(photoTourRooms.studioId, studioId), eq(photoTourRooms.tourId, tourId), eq(photoTourRooms.status, "generating")));
  return rows.map((r) => r.id);
}

