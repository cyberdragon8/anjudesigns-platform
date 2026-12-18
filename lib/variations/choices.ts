import type { ScheduleRoom } from "@/lib/selection/queries";
import { isApprovedSelection, linesForChange, titleForChange, type ApprovedChange, type PrefilledLine } from "./totals";

// What a designer can pull into a variation from the schedule: a selected item to take off, or a product being
// considered to put on. Pure, so it is tested without a database. Nothing here is shown to a client.

export type LatestDecision = { decision: string; variantId: string | null };

export type ScheduleChoice = {
  key: string;
  kind: "item_removed" | "item_added";
  label: string;
  description: string;
  quantity: number;
  // The client's price for one, including GST.
  unitCents: number;
  slotId: string;
  roomId: string;
  variantId: string;
  // The client approved what is selected for this item.
  approved: boolean;
  // The item is on a purchase order that has been sent.
  ordered: boolean;
};

const productName = (o: { productName: string; variantName: string }) => (o.variantName === "Standard" ? o.productName : `${o.productName}, ${o.variantName}`);

export function scheduleChoices(rooms: ScheduleRoom[], decisions: Map<string, LatestDecision>, ordered: Set<string>): ScheduleChoice[] {
  const out: ScheduleChoice[] = [];
  for (const room of rooms) {
    for (const slot of room.slots) {
      const chosen = slot.options.find((o) => o.selected) ?? null;
      const approved = isApprovedSelection(decisions.get(slot.id), chosen?.variantId ?? null);
      const base = { quantity: slot.quantity, slotId: slot.id, roomId: room.id, approved, ordered: ordered.has(slot.id) };
      if (chosen && chosen.figures.sellCents != null) {
        const name = productName(chosen);
        out.push({ ...base, key: `item_removed:${slot.id}:${chosen.variantId}`, kind: "item_removed", label: `${room.name}: ${slot.name}, ${name}`, description: `${room.name}: ${slot.name}, ${name}`.slice(0, 300), unitCents: chosen.figures.sellCents, variantId: chosen.variantId });
      }
      for (const o of slot.options) {
        if (o.selected || o.figures.sellCents == null) continue;
        const name = productName(o);
        out.push({ ...base, key: `item_added:${slot.id}:${o.variantId}`, kind: "item_added", label: `${room.name}: ${slot.name}, ${name}${chosen ? ` (in place of ${productName(chosen)})` : ""}`, description: `${room.name}: ${slot.name}, ${name}`.slice(0, 300), unitCents: o.figures.sellCents, variantId: o.variantId });
      }
    }
  }
  return out;
}

// The change a designer was about to make to an item, read from the address of the new variation page: the item,
// and the option that would replace what is selected, or nothing for a removal.
export function changeFromSchedule(rooms: ScheduleRoom[], slotId: string, toOptionId: string | null): ApprovedChange | null {
  for (const room of rooms) {
    const slot = room.slots.find((s) => s.id === slotId);
    if (!slot) continue;
    const from = slot.options.find((o) => o.selected);
    if (!from) return null;
    const product = (o: typeof from) => ({ variantId: o.variantId, product: productName(o), sellCents: o.figures.sellCents, costCents: o.figures.costCents });
    const base = { slotId: slot.id, roomId: room.id, slotName: slot.name, roomName: room.name, quantity: slot.quantity, from: product(from) };
    if (!toOptionId) return { change: "remove", ...base };
    const to = slot.options.find((o) => o.id === toOptionId && !o.selected);
    return to ? { change: "swap", ...base, to: product(to) } : null;
  }
  return null;
}

export function prefillFromChange(change: ApprovedChange): { title: string; lines: PrefilledLine[] } {
  return { title: titleForChange(change), lines: linesForChange(change) };
}

// The trade cost of one of a product on an item, including GST, or null when it is not known.
export function costFor(rooms: ScheduleRoom[], slotId: string | null, variantId: string | null): number | null {
  if (!slotId || !variantId) return null;
  for (const room of rooms) {
    const option = room.slots.find((s) => s.id === slotId)?.options.find((o) => o.variantId === variantId);
    if (option) return option.figures.costCents;
  }
  return null;
}
