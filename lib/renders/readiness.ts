import type { ScheduleOption, ScheduleSlot } from "@/lib/selection/queries";

// A render may only show products the studio can buy. Every item in the room needs a selected product that is
// still sold and in stock before a render is made. Pure, so the form, the action and the job agree.

export type RoomReadiness = {
  total: number;
  ready: { slotId: string; slot: string; option: ScheduleOption }[];
  // Items with no product selected.
  missing: string[];
  // Items whose selected product is discontinued or out of stock.
  unavailable: string[];
  canRender: boolean;
};

export const buyable = (o: ScheduleOption) => !o.discontinued && o.available;

export function roomReadiness(slots: ScheduleSlot[]): RoomReadiness {
  const ready: RoomReadiness["ready"] = [];
  const missing: string[] = [];
  const unavailable: string[] = [];
  for (const slot of slots) {
    const chosen = slot.options.find((o) => o.selected);
    if (!chosen) missing.push(slot.name);
    else if (!buyable(chosen)) unavailable.push(slot.name);
    else ready.push({ slotId: slot.id, slot: slot.name, option: chosen });
  }
  return { total: slots.length, ready, missing, unavailable, canRender: slots.length > 0 && !missing.length && !unavailable.length };
}

const list = (names: string[]) => (names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

// Why a room cannot be rendered yet, in words for the designer. Null when it can.
export function readinessProblem(r: RoomReadiness): string | null {
  if (r.canRender) return null;
  if (!r.total) return "This room has no items yet. Add the items it needs on the Selections page, then choose a product for each.";
  const parts: string[] = [];
  if (r.missing.length) parts.push(`${list(r.missing)} ${r.missing.length === 1 ? "has" : "have"} no product selected`);
  if (r.unavailable.length) parts.push(`${list(r.unavailable)} ${r.unavailable.length === 1 ? "is" : "are"} no longer available to buy`);
  return `Renders only show products from your suppliers. ${parts.join(", and ")}.`;
}
