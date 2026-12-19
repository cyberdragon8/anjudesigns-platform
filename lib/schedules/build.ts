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
  // The item's document code, such as FF-01, and the schedule it is on.
  docCode?: string | null;
  scheduleType?: string | null;
  // Filled in specification and custom fields, each with who may see it besides the studio.
  specs?: { label: string; value: string; audiences: string[] }[];
};

// The columns that can be left off a schedule. Picture, item and quantity are always there, and prices follow the copy.
export const pdfColumns = ["supplier", "size", "finish", "specs", "lead", "status"] as const;
export type PdfColumn = (typeof pdfColumns)[number];
export const pdfColumnLabels: Record<PdfColumn, string> = { supplier: "Supplier", size: "Size", finish: "Materials and Finish", specs: "Specification", lead: "Lead Time", status: "Status" };

/** Reads a list of column names from an address, such as "size,lead". Null means every column the copy allows. */
export function parseColumns(value: string | null | undefined): PdfColumn[] | null {
  if (value == null) return null;
  const wanted = value.split(",").map((v) => v.trim());
  return pdfColumns.filter((c) => wanted.includes(c));
}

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
  docCode: string | null;
  // What this copy's reader may see of the item's specification, as "Label: value".
  specs: string[];
};

export type ScheduleTotals = { items: number; sellCents: number | null; costCents: number | null; marginExGstCents: number | null; unpriced: number };
export type ScheduleRoomGroup = { id: string; name: string; lines: ScheduleLine[]; totals: ScheduleTotals };
export type ScheduleDoc = {
  copy: ScheduleCopy;
  show: { prices: boolean; costs: boolean; suppliers: boolean };
  // The optional columns this copy shows, in order.
  columns: PdfColumn[];
  // Set when only one schedule is included, such as "lighting".
  scheduleType: string | null;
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

export type ShapeOptions = {
  copy: ScheduleCopy;
  showSuppliers?: boolean;
  roomId?: string | null;
  // False leaves client prices off a client or studio copy. A trade copy never has them.
  prices?: boolean;
  // The optional columns to include. Null or missing means all the copy allows.
  columns?: PdfColumn[] | null;
  // Only items on this schedule.
  scheduleType?: string | null;
};

export function shapeSchedule(inputs: ScheduleLineInput[], options: ShapeOptions): ScheduleDoc {
  const rules = copyRules(options.copy, options.showSuppliers);
  // Prices can be switched off, never on: a trade copy stays without them whatever is asked for.
  const show = { ...rules, prices: rules.prices && options.prices !== false };
  // A specification field is shown to the people it was marked for. The studio copy shows every one.
  const audience = options.copy === "client" ? "client" : options.copy === "trade" ? "trade" : null;
  const chosen = options.columns ?? [...pdfColumns];
  const columns = pdfColumns.filter((c) => chosen.includes(c) && (c !== "supplier" || show.suppliers));
  const rooms: ScheduleRoomGroup[] = [];
  for (const input of inputs) {
    if (options.roomId && input.roomId !== options.roomId) continue;
    if (options.scheduleType && (input.scheduleType ?? "ffe") !== options.scheduleType) continue;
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
      docCode: input.docCode ?? null,
      specs: (input.specs ?? []).filter((spec) => audience == null || spec.audiences.includes(audience)).map((spec) => `${spec.label}: ${spec.value}`),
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
  // The Specification column is dropped when nothing in this copy has one.
  const anySpecs = rooms.some((r) => r.lines.some((l) => l.specs.length > 0));
  return { copy: options.copy, show, columns: columns.filter((c) => c !== "specs" || anySpecs), scheduleType: options.scheduleType ?? null, rooms, totals: { ...totals, sellExGstCents: split?.exGst ?? null, gstCents: split?.gst ?? null } };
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
