import { splitGst } from "@/lib/pricing/money";

// Pure shaping for the furniture and finishes schedule PDF. No database, so it can be tested.
// Every copy is built from the same lines; what a copy may not show is removed here, before anything is drawn,
// so a client copy cannot carry trade cost or margin even by mistake.

export type ScheduleCopy = "client" | "studio" | "trade";
export type ItemStatus = "selected" | "approved" | "ordered";

export const copyLabels: Record<ScheduleCopy, string> = { client: "Client Copy", studio: "Studio Copy", trade: "Trade Copy" };
export const statusLabels: Record<ItemStatus, string> = { selected: "Selected", approved: "Approved", ordered: "Ordered" };

export function parseCopy(value: string | null | undefined): ScheduleCopy | null {
  return value === "client" || value === "studio" || value === "trade" ? value : null;
}

// Everything known about one selected item. Money is in cents including GST, except margin which is before GST.
export type ScheduleLineInput = {
  roomId: string;
  roomName: string;
  slotId: string;
  item: string;
  product: string;
  productId: string;
  supplier: string;
  code: string | null;
  widthMm: number | null;
  depthMm: number | null;
  heightMm: number | null;
  materials: string | null;
  colour: string | null;
  quantity: number;
  unitSellCents: number | null;
  unitCostCents: number | null;
  unitMarginExGstCents: number | null;
  leadTimeDays: number | null;
  status: ItemStatus;
};

export type ScheduleLine = {
  slotId: string;
  productId: string;
  item: string;
  product: string;
  supplier: string | null;
  code: string | null;
  size: string | null;
  materials: string | null;
  colour: string | null;
  quantity: number;
  unitSellCents: number | null;
  totalSellCents: number | null;
  unitCostCents: number | null;
  totalCostCents: number | null;
  marginExGstCents: number | null;
  leadTimeDays: number | null;
  status: ItemStatus;
};

export type ScheduleTotals = { items: number; sellCents: number | null; costCents: number | null; marginExGstCents: number | null; unpriced: number };
export type ScheduleRoomGroup = { id: string; name: string; lines: ScheduleLine[]; totals: ScheduleTotals };
export type ScheduleDoc = {
  copy: ScheduleCopy;
  show: { prices: boolean; costs: boolean; suppliers: boolean };
  rooms: ScheduleRoomGroup[];
  totals: ScheduleTotals & { sellExGstCents: number | null; gstCents: number | null };
};

// What each copy shows. Supplier names are hidden on a client copy unless the studio asks for them.
export function copyRules(copy: ScheduleCopy, showSuppliers?: boolean): ScheduleDoc["show"] {
  if (copy === "studio") return { prices: true, costs: true, suppliers: true };
  if (copy === "trade") return { prices: false, costs: false, suppliers: showSuppliers ?? true };
  return { prices: true, costs: false, suppliers: showSuppliers ?? false };
}

export function sizeText(mm: { widthMm: number | null; depthMm: number | null; heightMm: number | null }): string | null {
  const parts = (
    [
      ["W", mm.widthMm],
      ["D", mm.depthMm],
      ["H", mm.heightMm],
    ] as const
  ).flatMap(([label, value]) => (value ? [`${label} ${value}`] : []));
  return parts.length ? `${parts.join(" x ")} mm` : null;
}

export const leadTimeText = (days: number | null) => (days == null ? null : days % 7 === 0 && days >= 14 ? `${days / 7} weeks` : days === 1 ? "1 day" : `${days} days`);

// The latest client decision on each item wins. Ordered beats approved, approved beats selected.
// An approval only counts while the item is still the product the client approved.
export function itemStatus(input: { ordered: boolean; approval: { decision: "approved" | "declined"; variantId: string | null } | null; variantId: string }): ItemStatus {
  if (input.ordered) return "ordered";
  const a = input.approval;
  if (a?.decision === "approved" && (a.variantId == null || a.variantId === input.variantId)) return "approved";
  return "selected";
}

export function shapeSchedule(inputs: ScheduleLineInput[], options: { copy: ScheduleCopy; showSuppliers?: boolean; roomId?: string | null }): ScheduleDoc {
  const show = copyRules(options.copy, options.showSuppliers);
  const rooms: ScheduleRoomGroup[] = [];
  for (const input of inputs) {
    if (options.roomId && input.roomId !== options.roomId) continue;
    let room = rooms.find((r) => r.id === input.roomId);
    if (!room) {
      room = { id: input.roomId, name: input.roomName, lines: [], totals: emptyTotals(show) };
      rooms.push(room);
    }
    const line: ScheduleLine = {
      slotId: input.slotId,
      productId: input.productId,
      item: input.item,
      product: input.product,
      supplier: show.suppliers ? input.supplier : null,
      code: input.code,
      size: sizeText(input),
      materials: input.materials,
      colour: input.colour,
      quantity: input.quantity,
      unitSellCents: show.prices ? input.unitSellCents : null,
      totalSellCents: show.prices && input.unitSellCents != null ? input.unitSellCents * input.quantity : null,
      unitCostCents: show.costs ? input.unitCostCents : null,
      totalCostCents: show.costs && input.unitCostCents != null ? input.unitCostCents * input.quantity : null,
      marginExGstCents: show.costs && input.unitMarginExGstCents != null ? input.unitMarginExGstCents * input.quantity : null,
      leadTimeDays: input.leadTimeDays,
      status: input.status,
    };
    room.lines.push(line);
    addLine(room.totals, line);
  }

  const totals = emptyTotals(show);
  for (const room of rooms) {
    totals.items += room.totals.items;
    totals.unpriced += room.totals.unpriced;
    if (totals.sellCents != null) totals.sellCents += room.totals.sellCents ?? 0;
    if (totals.costCents != null) totals.costCents += room.totals.costCents ?? 0;
    if (totals.marginExGstCents != null) totals.marginExGstCents += room.totals.marginExGstCents ?? 0;
  }
  // Supplier prices include GST, so the GST is the part of the total already inside it.
  const split = totals.sellCents == null ? null : splitGst(totals.sellCents, true);
  return { copy: options.copy, show, rooms, totals: { ...totals, sellExGstCents: split?.exGst ?? null, gstCents: split?.gst ?? null } };
}

function emptyTotals(show: ScheduleDoc["show"]): ScheduleTotals {
  return { items: 0, sellCents: show.prices ? 0 : null, costCents: show.costs ? 0 : null, marginExGstCents: show.costs ? 0 : null, unpriced: 0 };
}

function addLine(totals: ScheduleTotals, line: ScheduleLine) {
  totals.items += line.quantity;
  if (totals.sellCents != null) {
    if (line.totalSellCents == null) totals.unpriced += 1;
    else totals.sellCents += line.totalSellCents;
  }
  if (totals.costCents != null && line.totalCostCents != null) totals.costCents += line.totalCostCents;
  if (totals.marginExGstCents != null && line.marginExGstCents != null) totals.marginExGstCents += line.marginExGstCents;
}
