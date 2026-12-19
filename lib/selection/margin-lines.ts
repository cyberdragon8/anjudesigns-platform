import { splitGst } from "@/lib/pricing/money";
import type { MarginLine } from "@/lib/pricing/guardrail";
import { sellPrice, type SellPolicy } from "./figures";

// Turns a project's selected items into the lines the margin guardrail checks. Pure, so it is unit tested.

type ScheduleLike = { rooms: { name: string; slots: { id: string; name: string; quantity: number; options: { selected: boolean; productName: string; figures: { sellCents: number | null; costCents: number | null } }[] }[] }[] };

export type MarginAdjust = {
  /** Items taken off, by slot id, as a variation that removes them would. */
  removeSlotIds?: string[];
  /** Lines added on top, at the client's price and trade cost for one, both including GST. */
  addLines?: { id: string; label: string; quantity: number; sellCents: number; costCents: number | null }[];
  /** A client price for one of an item, typed by the designer, in place of what the project's pricing gives. */
  overrideSlot?: { slotId: string; sellCents: number | null; policy: SellPolicy; retailCents?: number | null };
};

const exGst = (cents: number) => splitGst(cents, true).exGst;

/** One line for each selected item that has a price to the client. An item with no trade cost keeps its line, flagged by a null cost. */
export function scheduleMarginLines(schedule: ScheduleLike, adjust: MarginAdjust = {}): MarginLine[] {
  const removed = new Set(adjust.removeSlotIds ?? []);
  const lines: MarginLine[] = [];
  for (const room of schedule.rooms) {
    for (const slot of room.slots) {
      if (removed.has(slot.id)) continue;
      const chosen = slot.options.find((o) => o.selected);
      if (!chosen) continue;
      let sell = chosen.figures.sellCents;
      if (adjust.overrideSlot?.slotId === slot.id) {
        const o = adjust.overrideSlot;
        // With the override cleared, the price falls back to the project's pricing. Retail is not carried on the
        // schedule, so when it is not given the current price stands.
        sell = o.sellCents ?? (o.policy.policy === "markup" ? sellPrice({ retailCents: null, costCents: chosen.figures.costCents, policy: o.policy, overrideCents: null }) : o.retailCents != null ? sellPrice({ retailCents: o.retailCents, costCents: chosen.figures.costCents, policy: o.policy, overrideCents: null }) : sell);
      }
      if (sell == null) continue;
      lines.push({ id: slot.id, label: `${room.name}: ${slot.name}, ${chosen.productName}`, quantity: slot.quantity, sellExGstCents: exGst(sell) * slot.quantity, costExGstCents: chosen.figures.costCents == null ? null : exGst(chosen.figures.costCents) * slot.quantity });
    }
  }
  for (const added of adjust.addLines ?? []) {
    lines.push({ id: added.id, label: added.label, quantity: added.quantity, sellExGstCents: exGst(added.sellCents) * added.quantity, costExGstCents: added.costCents == null ? null : exGst(added.costCents) * added.quantity });
  }
  return lines;
}
