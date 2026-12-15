import "server-only";
import { loadSchedule } from "@/lib/selection/queries";
import type { FurnitureItem, PlanGeometry } from "./geometry";

// The selected products that can be drawn on a plan: those with a known size, in rooms the plan links to.
export async function furnitureForPlan(studioId: string, projectId: string, geometry: PlanGeometry) {
  const schedule = await loadSchedule(studioId, projectId);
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
      for (let i = 0; i < count; i++) items.push({ key: `${slot.id}:${i}`, planRoomId: planRoom.id, name: count > 1 ? `${slot.name} ${i + 1}` : slot.name, widthMm: chosen.widthMm, depthMm: chosen.depthMm, heightMm: chosen.heightMm ?? 750 });
    }
  }
  return { items, unsized: [...new Set(unsized)], unlinked: [...unlinked], rooms: schedule.rooms.map((r) => ({ id: r.id, name: r.name })) };
}
