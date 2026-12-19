import type { SignedDocument } from "@/lib/db/schema/signatures";
import { formatMoney, splitGst } from "@/lib/pricing/money";
import { billableValue, hoursText, plusGst } from "@/lib/time/burn";

// The sums behind a variation: what each line comes to, the totals, and what the change does to the project's
// budget and the studio's margin. Pure functions and integer cents, so tests cover all of it.

export const lineKinds = [
  { value: "item_removed", label: "Item Removed" },
  { value: "item_added", label: "Item Added" },
  { value: "design_hours", label: "Extra Design Hours" },
  { value: "other", label: "Other Amount" },
] as const;
export type LineKind = (typeof lineKinds)[number]["value"];
export const lineKindLabel = (kind: string) => lineKinds.find((k) => k.value === kind)?.label ?? kind;

export type VariationStatus = "draft" | "sent" | "approved" | "declined" | "cancelled";
export const statusLabels: Record<VariationStatus, string> = { draft: "Draft", sent: "Sent", approved: "Approved", declined: "Declined", cancelled: "Cancelled" };
export const statusTones: Record<VariationStatus, "neutral" | "brand" | "good" | "warn"> = { draft: "neutral", sent: "brand", approved: "good", declined: "warn", cancelled: "neutral" };
export const asStatus = (value: string): VariationStatus => (value === "sent" || value === "approved" || value === "declined" || value === "cancelled" ? value : "draft");

export type VariationLine = {
  kind: LineKind;
  description: string;
  quantity: number;
  // Items: the client's price for one, including GST. Other: the amount before GST, negative for a credit.
  unitCents: number;
  // Design hours only.
  minutes: number | null;
  rateCents: number | null;
  // What the studio pays for one, including GST. Used for margin only and never shown to a client.
  unitCostCents: number | null;
};

export type Amounts = { exGst: number; gst: number; incGst: number };
// Subtracting from zero, so nothing is ever a negative zero.
const negate = (a: Amounts): Amounts => ({ exGst: 0 - a.exGst, gst: 0 - a.gst, incGst: 0 - a.incGst });
const isItem = (kind: LineKind) => kind === "item_removed" || kind === "item_added";

// What one line adds to the client's bill. A removed item is a credit, so its amounts are negative.
// Item prices already include GST. Hours and other amounts have GST added on top.
export function lineAmounts(line: VariationLine, gstRegistered: boolean): Amounts {
  if (isItem(line.kind)) {
    const inc = line.quantity * line.unitCents;
    const split = gstRegistered ? splitGst(inc, true) : { exGst: inc, gst: 0, incGst: inc };
    return line.kind === "item_removed" ? negate(split) : split;
  }
  if (line.kind === "design_hours") return plusGst(billableValue(line.minutes ?? 0, line.rateCents ?? 0), gstRegistered);
  const ex = line.unitCents * line.quantity;
  // GST on a credit is a credit too, rounded the same way as on a charge.
  return ex < 0 ? negate(plusGst(-ex, gstRegistered)) : plusGst(ex, gstRegistered);
}

export type VariationTotals = {
  lines: Amounts[];
  subtotalExGstCents: number;
  gstCents: number;
  totalCents: number;
  // The part that changes the selected items, including GST and before it.
  itemsCents: number;
  itemsExGstCents: number;
  // The part that is not a selected item: design hours and other amounts, including GST.
  offScheduleCents: number;
};

// Each line is rounded on its own and the totals are the sums of the lines, so the document always adds up.
export function variationTotals(lines: VariationLine[], gstRegistered: boolean): VariationTotals {
  const amounts = lines.map((l) => lineAmounts(l, gstRegistered));
  const sum = (pick: (a: Amounts) => number, only?: (l: VariationLine) => boolean) => amounts.reduce((n, a, i) => (only && !only(lines[i]) ? n : n + pick(a)), 0);
  return {
    lines: amounts,
    subtotalExGstCents: sum((a) => a.exGst),
    gstCents: sum((a) => a.gst),
    totalCents: sum((a) => a.incGst),
    itemsCents: sum((a) => a.incGst, (l) => isItem(l.kind)),
    itemsExGstCents: sum((a) => a.exGst, (l) => isItem(l.kind)),
    offScheduleCents: sum((a) => a.incGst, (l) => !isItem(l.kind)),
  };
}

// What the variation does to the studio's margin, before GST. Margin on an item is its price less its trade
// cost, both before GST, the same way the schedule works it out. Design hours and other amounts are all margin.
// Returns null when an item's trade cost is not known, because a guess would mislead.
export function marginEffect(lines: VariationLine[], gstRegistered: boolean): number | null {
  let total = 0;
  for (const line of lines) {
    if (isItem(line.kind)) {
      if (line.unitCostCents == null) return null;
      const margin = (splitGst(line.unitCents, true).exGst - splitGst(line.unitCostCents, true).exGst) * line.quantity;
      total += line.kind === "item_removed" ? -margin : margin;
    } else total += lineAmounts(line, gstRegistered).exGst;
  }
  return total;
}

export type BudgetEffect = {
  // The change to what is selected, on the same GST basis as the project budget.
  deltaCents: number;
  selectedAfterCents: number;
  leftAfterCents: number | null;
  overBudget: boolean;
};

// Only items count against the furniture and finishes budget. Design hours are charged on top of it.
export function budgetEffect(input: { totals: VariationTotals; budgetCents: number | null; gstInclusive: boolean; selectedCents: number }): BudgetEffect {
  const deltaCents = input.gstInclusive ? input.totals.itemsCents : input.totals.itemsExGstCents;
  const selectedAfterCents = input.selectedCents + deltaCents;
  const leftAfterCents = input.budgetCents == null ? null : input.budgetCents - selectedAfterCents;
  return { deltaCents, selectedAfterCents, leftAfterCents, overBudget: leftAfterCents != null && leftAfterCents < 0 };
}

// Where an approved variation is up to with billing. A variation whose draft invoice was deleted is unbilled again.
export type BillingState = "invoiced" | "next_invoice" | null;
export const billingState = (v: { billing: string | null; invoiceId: string | null }): BillingState => (v.invoiceId ? "invoiced" : v.billing === "next_invoice" ? "next_invoice" : null);

// The running total of approved variations on a project, and how many are still waiting on the client.
export function variationsSummary(list: { status: string; totalCents: number; subtotalExGstCents: number; billing: string | null; invoiceId: string | null }[]) {
  const approved = list.filter((v) => v.status === "approved");
  return {
    approvedCount: approved.length,
    approvedCents: approved.reduce((n, v) => n + v.totalCents, 0),
    approvedExGstCents: approved.reduce((n, v) => n + v.subtotalExGstCents, 0),
    waitingCount: list.filter((v) => v.status === "sent").length,
    waitingCents: list.filter((v) => v.status === "sent").reduce((n, v) => n + v.totalCents, 0),
    draftCount: list.filter((v) => v.status === "draft").length,
    // Approved, with money in it, and not yet on an invoice or queued for one.
    unbilledCount: approved.filter((v) => v.totalCents !== 0 && !billingState(v)).length,
  };
}

// A signed amount as people read it: "$450" to pay, "$450 credit" back to the client.
export const signedMoney = (cents: number) => (cents < 0 ? `${formatMoney(-cents)} credit` : formatMoney(cents));

// How a line's amount was reached, in words a client can read. Never mentions trade cost.
export function lineDetail(line: VariationLine, gstRegistered: boolean): string | null {
  if (isItem(line.kind)) return line.quantity > 1 ? `${line.quantity} at ${formatMoney(line.unitCents)} each` : null;
  if (line.kind === "design_hours") {
    const minutes = line.minutes ?? 0;
    return `${hoursText(minutes)} ${minutes === 60 ? "hour" : "hours"} at ${formatMoney(line.rateCents ?? 0)} an hour${gstRegistered ? " plus GST" : ""}`;
  }
  return gstRegistered ? `${signedMoney(line.unitCents * line.quantity)} plus GST` : null;
}

// The lines of a draft invoice for a variation. Amounts include GST like every other invoice. Lines that are not
// selected items are marked, so they do not count against what is left to invoice for the selections.
export function variationInvoiceLines(input: { number: number; lines: VariationLine[]; gstRegistered: boolean; only?: "off_schedule" }): { description: string; quantity: number; unitCents: number; offSchedule: boolean }[] {
  return input.lines.flatMap((line): { description: string; quantity: number; unitCents: number; offSchedule: boolean }[] => {
    const item = isItem(line.kind);
    if (input.only === "off_schedule" && item) return [];
    const amount = lineAmounts(line, input.gstRegistered).incGst;
    if (amount === 0) return [];
    const detail = lineDetail(line, input.gstRegistered);
    const description = `Variation ${input.number}, ${lineKindLabel(line.kind)}: ${line.description}${detail && !item ? `, ${detail}` : ""}`.slice(0, 500);
    return [item ? { description, quantity: line.quantity, unitCents: line.kind === "item_removed" ? -line.unitCents : line.unitCents, offSchedule: false } : { description, quantity: 1, unitCents: amount, offSchedule: true }];
  });
}

// ----- Spotting a change to something the client approved -----

export type ApprovedChange =
  | { change: "swap"; slotId: string; roomId: string; slotName: string; roomName: string; quantity: number; from: SlotProduct; to: SlotProduct }
  | { change: "remove"; slotId: string; roomId: string; slotName: string; roomName: string; quantity: number; from: SlotProduct };
export type SlotProduct = { variantId: string; product: string; sellCents: number | null; costCents: number | null };
export type PrefilledLine = VariationLine & { slotId: string | null; roomId: string | null; variantId: string | null };

// The lines a variation starts with when an approved item is swapped or removed: a credit for what the client
// approved, and a charge for what replaces it.
export function linesForChange(c: ApprovedChange): PrefilledLine[] {
  const base = { quantity: c.quantity, minutes: null, rateCents: null, slotId: c.slotId, roomId: c.roomId };
  const removed: PrefilledLine = { ...base, kind: "item_removed", description: `${c.roomName}: ${c.slotName}, ${c.from.product}`.slice(0, 300), unitCents: c.from.sellCents ?? 0, unitCostCents: c.from.costCents, variantId: c.from.variantId };
  if (c.change === "remove") return [removed];
  return [removed, { ...base, kind: "item_added", description: `${c.roomName}: ${c.slotName}, ${c.to.product}`.slice(0, 300), unitCents: c.to.sellCents ?? 0, unitCostCents: c.to.costCents, variantId: c.to.variantId }];
}

export const titleForChange = (c: ApprovedChange) => (c.change === "swap" ? `Swap ${c.slotName} in ${c.roomName}` : `Remove ${c.slotName} From ${c.roomName}`).slice(0, 120);

// Is this slot's current selection something the client approved? The latest decision on the slot has to be an
// approval, and of the product that is selected now.
export function isApprovedSelection(latest: { decision: string; variantId: string | null } | null | undefined, selectedVariantId: string | null): boolean {
  if (!latest || latest.decision !== "approved" || !selectedVariantId) return false;
  // Approvals recorded before products were kept with decisions carry no product, so they count for whatever is selected.
  return latest.variantId == null || latest.variantId === selectedVariantId;
}

// ----- What the client signs -----

export const VARIATION_TERMS = [
  "By signing you approve this change to your project at the amounts shown.",
  "Items that have already been ordered cannot be substituted or returned.",
  "Design work beyond the agreed scope is charged at the hourly rate shown, plus GST.",
];

export type VariationDocument = Extract<SignedDocument, { kind: "variation" }>;

// The document a client is asked to sign. Only what a client may see goes in: descriptions, client prices and
// totals. Trade cost and margin are never part of it.
export function variationDocument(input: { number: number; title: string; reason: string; lines: VariationLine[]; gstRegistered: boolean }): VariationDocument {
  const totals = variationTotals(input.lines, input.gstRegistered);
  return {
    kind: "variation",
    title: `Variation ${input.number}: ${input.title}`,
    reason: input.reason,
    lines: input.lines.map((line, i) => ({ label: lineKindLabel(line.kind), description: line.description, detail: lineDetail(line, input.gstRegistered), amountCents: totals.lines[i].incGst })),
    subtotalExGstCents: totals.subtotalExGstCents,
    gstCents: totals.gstCents,
    totalCents: totals.totalCents,
    gstRegistered: input.gstRegistered,
    terms: VARIATION_TERMS,
  };
}
