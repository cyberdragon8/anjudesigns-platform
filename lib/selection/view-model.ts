import { splitGst } from "@/lib/pricing/money";
import type { FitNote } from "@/lib/sourcing/fit-notes";

// What the Selections page works from in the browser: plain data, so a change can be shown the moment it is made
// and the totals worked out again without waiting for the server. Pure functions, integer cents.
// Trade cost and margin are left out (null) for people who may not see costs.

export type ItemStatus = "not_chosen" | "chosen" | "locked" | "approved" | "ordered";
export const statusLabels: Record<ItemStatus, string> = { not_chosen: "Not Chosen", chosen: "Chosen", locked: "Locked", approved: "Approved", ordered: "Ordered" };

export type OptionView = {
  id: string;
  productId: string;
  variantId: string;
  title: string;
  brand: string | null;
  category: string | null;
  supplierName: string;
  sku: string | null;
  leadTimeDays: number | null;
  imageUrl: string | null;
  // For one, including GST. Cost and margin are null for people who may not see costs.
  sellCents: number | null;
  costCents: number | null;
  marginCents: number | null;
  // Whether it has both a price and a cost, so it counts towards totals. Worked out on the server.
  priced: boolean;
  fitScore: number;
  reason: string | null;
  selected: boolean;
  locked: boolean;
  warning: string | null;
  // Set when, ordered today, it would arrive after the project's target date. Says when it would arrive.
  late: string | null;
  // Set when the product is tight, will not fit through an opening on the way in, or has no size to check.
  fit: FitNote | null;
};

export type ItemView = {
  id: string;
  roomId: string;
  name: string;
  quantity: number;
  searchTerms: string;
  notes: string;
  // The exact client price typed on the item, as form text. Empty when the project's pricing applies.
  clientPrice: string;
  // The client approved what is selected. Swapping or removing it asks whether to raise a variation first.
  approved: boolean;
  // A purchase order holding this item has gone to the supplier.
  ordered: boolean;
  options: OptionView[];
};

export type RoomView = { id: string; name: string; budgetCents: number | null; items: ItemView[] };
export type ScheduleView = { projectId: string; budgetCents: number | null; gstInclusive: boolean; targetMarginBps: number; rooms: RoomView[] };

export type Sums = { items: number; chosen: number; units: number; sellCents: number; sellExGstCents: number; costCents: number; marginCents: number };
export const emptySums = (): Sums => ({ items: 0, chosen: 0, units: 0, sellCents: 0, sellExGstCents: 0, costCents: 0, marginCents: 0 });

export const chosenOption = (item: ItemView): OptionView | null => item.options.find((o) => o.selected) ?? null;

// Where an item is up to. Ordered beats approved, approved beats locked, locked beats chosen.
export function itemStatus(item: ItemView): ItemStatus {
  const chosen = chosenOption(item);
  if (!chosen) return "not_chosen";
  if (item.ordered) return "ordered";
  if (item.approved) return "approved";
  return chosen.locked ? "locked" : "chosen";
}

// The figures for one line: what is chosen, times how many. Null where there is nothing to show.
export function itemFigures(item: ItemView) {
  const chosen = chosenOption(item);
  const times = (cents: number | null | undefined) => (cents == null ? null : cents * item.quantity);
  return {
    chosen,
    eachCents: chosen?.sellCents ?? null,
    totalCents: times(chosen?.sellCents),
    costEachCents: chosen?.costCents ?? null,
    costCents: times(chosen?.costCents),
    marginCents: times(chosen?.marginCents),
    marginBps: marginRate(chosen?.marginCents ?? null, chosen?.sellCents ?? null),
  };
}

// Margin as a share of the sale before GST, in basis points.
export function marginRate(marginCents: number | null, sellCents: number | null): number | null {
  if (marginCents == null || sellCents == null) return null;
  const exGst = splitGst(sellCents, true).exGst;
  return exGst > 0 ? Math.round((marginCents * 10000) / exGst) : null;
}

export function addItem(sums: Sums, item: ItemView) {
  sums.items += 1;
  const chosen = chosenOption(item);
  if (!chosen) return;
  sums.chosen += 1;
  // An option with no price or no cost on file is left out of the money, as it is everywhere else.
  if (!chosen.priced || chosen.sellCents == null) return;
  sums.units += item.quantity;
  sums.sellCents += chosen.sellCents * item.quantity;
  sums.sellExGstCents += splitGst(chosen.sellCents, true).exGst * item.quantity;
  sums.costCents += (chosen.costCents ?? 0) * item.quantity;
  sums.marginCents += (chosen.marginCents ?? 0) * item.quantity;
}

export function roomSums(room: RoomView): Sums {
  const sums = emptySums();
  for (const item of room.items) addItem(sums, item);
  return sums;
}

export function scheduleSums(view: ScheduleView): Sums {
  const sums = emptySums();
  for (const room of view.rooms) for (const item of room.items) addItem(sums, item);
  return sums;
}

// The amount that counts against a budget. Budgets entered before GST are compared with prices before GST.
export const spentAgainstBudget = (sums: Sums, gstInclusive: boolean) => (gstInclusive ? sums.sellCents : sums.sellExGstCents);

export const sumsMarginBps = (sums: Sums) => (sums.sellExGstCents > 0 ? Math.round((sums.marginCents * 10000) / sums.sellExGstCents) : null);

// A change made on the page, applied here first so the screen answers at once. The server then confirms it.
export type ScheduleChange =
  | { kind: "choose"; itemId: string; optionId: string | null; locked: boolean }
  | { kind: "quantity"; itemId: string; quantity: number }
  | { kind: "removeOption"; itemId: string; optionId: string }
  | { kind: "removeItem"; itemId: string };

export function applyChange(view: ScheduleView, change: ScheduleChange): ScheduleView {
  const eachItem = (fn: (item: ItemView) => ItemView | null): ScheduleView => ({
    ...view,
    rooms: view.rooms.map((room) => {
      if (!room.items.some((i) => i.id === change.itemId)) return room;
      return { ...room, items: room.items.flatMap((item) => (item.id === change.itemId ? (fn(item) ?? []) : [item])) };
    }),
  });
  switch (change.kind) {
    case "choose":
      return eachItem((item) => ({ ...item, options: item.options.map((o) => ({ ...o, selected: o.id === change.optionId, locked: o.id === change.optionId && change.locked })) }));
    case "quantity":
      return eachItem((item) => ({ ...item, quantity: change.quantity }));
    case "removeOption":
      return eachItem((item) => ({ ...item, options: item.options.filter((o) => o.id !== change.optionId) }));
    case "removeItem":
      return eachItem(() => null);
  }
}

export const findItem = (view: ScheduleView, itemId: string | null): { room: RoomView; item: ItemView } | null => {
  if (!itemId) return null;
  for (const room of view.rooms) {
    const item = room.items.find((i) => i.id === itemId);
    if (item) return { room, item };
  }
  return null;
};

// A whole number of items between 1 and 200, or null when the text is not one.
export function parseQuantity(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return n >= 1 && n <= 200 ? n : null;
}
