import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { products } from "@/lib/db/schema";
import { loadSchedule } from "@/lib/selection/queries";
import type { FurnitureItem, PlanGeometry } from "./geometry";
import { colourFor } from "./layout";

// The selected products that can be drawn on a plan: those with a known size, in rooms the plan links to.
// A schedule already loaded for the project can be passed in, so a page showing several plans loads it once.
export async function furnitureForPlan(studioId: string, projectId: string, geometry: PlanGeometry, loaded?: Awaited<ReturnType<typeof loadSchedule>>) {
  const schedule = loaded ?? (await loadSchedule(studioId, projectId));
  const chosenIds = [...new Set(schedule.rooms.flatMap((r) => r.slots.flatMap((slot) => slot.options.filter((o) => o.selected).map((o) => o.productId))))];
  const looks = chosenIds.length ? await db.select({ id: products.id, colour: products.colour, materials: products.materials, productType: products.productType }).from(products).where(and(eq(products.studioId, studioId), inArray(products.id, chosenIds))) : [];
  const lookById = new Map(looks.map((l) => [l.id, l]));
  const items: FurnitureItem[] = [];
  const unsized: string[] = [];
  const unlinked = new Set<string>();
  for (const room of schedule.rooms) {
    const planRoom = geometry.rooms.find((r) => r.roomId === room.id);
    for (const slot of room.slots) {
      const chosen = slot.options.find((o) => o.selected);
      if (!chosen) continue;
      if (!planRoom) {
        unlinked.add(room.name);
        continue;
      }
      if (!chosen.widthMm || !chosen.depthMm) {
        unsized.push(chosen.productName);
        continue;
      }
      const count = Math.min(slot.quantity, 12);
      const look = lookById.get(chosen.productId);
      const hint = [slot.name, chosen.productName, look?.productType].filter(Boolean).join(" ");
      for (let i = 0; i < count; i++) {
        items.push({ key: `${slot.id}:${i}`, planRoomId: planRoom.id, name: count > 1 ? `${slot.name} ${i + 1}` : slot.name, widthMm: chosen.widthMm, depthMm: chosen.depthMm, heightMm: chosen.heightMm ?? 750, colour: colourFor(look?.colour), look: { hint, colour: look?.colour ?? null, materials: look?.materials ?? null } });
      }
    }
  }
  return { items, unsized: [...new Set(unsized)], unlinked: [...unlinked], rooms: schedule.rooms.map((r) => ({ id: r.id, name: r.name })) };
}
