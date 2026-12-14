import type { DocumentLine } from "./payloads";

// Works out the lines of a new client invoice. Pure, so the sums are covered by unit tests.

export type ScheduleItem = { slotId: string; description: string; quantity: number; unitCents: number };
export type InvoiceRequest =
  | { kind: "deposit" | "progress"; basis: "percent"; percentBps: number }
  | { kind: "deposit" | "progress"; basis: "amount"; amountCents: number }
  | { kind: "final" };

export type InvoiceDraft = { ok: true; title: string; lines: (DocumentLine & { slotId: string | null })[]; totalCents: number } | { ok: false; problem: string };

const names = { deposit: "Deposit", progress: "Progress Payment", final: "Final Invoice" } as const;

// scheduleTotalCents is the client price of everything selected, including GST.
// alreadyInvoicedCents is every earlier invoice that has not been voided, drafts included.
export function draftInvoice(input: { request: InvoiceRequest; projectName: string; items: ScheduleItem[]; alreadyInvoicedCents: number }): InvoiceDraft {
  const { request, projectName, items, alreadyInvoicedCents } = input;
  const scheduleTotal = items.reduce((sum, item) => sum + item.quantity * item.unitCents, 0);
  if (scheduleTotal <= 0) return { ok: false, problem: "Nothing with a price is selected on this project yet. Select products on the Selections page first." };
  const remaining = scheduleTotal - alreadyInvoicedCents;
  const title = `${names[request.kind]}: ${projectName}`.slice(0, 200);

  if (request.kind === "final") {
    if (remaining <= 0) return { ok: false, problem: "The selected items have already been invoiced in full." };
    const lines: (DocumentLine & { slotId: string | null })[] = items.map((item) => ({ slotId: item.slotId, description: item.description, quantity: item.quantity, unitCents: item.unitCents }));
    if (alreadyInvoicedCents > 0) lines.push({ slotId: null, description: "Less amounts already invoiced", quantity: 1, unitCents: -alreadyInvoicedCents });
    return { ok: true, title, lines, totalCents: remaining };
  }

  const amount = request.basis === "percent" ? Math.round((scheduleTotal * request.percentBps) / 10_000) : request.amountCents;
  if (amount <= 0) return { ok: false, problem: "The invoice amount must be more than zero." };
  if (remaining <= 0) return { ok: false, problem: "The selected items have already been invoiced in full." };
  if (amount > remaining) return { ok: false, problem: "That is more than is left to invoice on this project." };
  const share = request.basis === "percent" ? ` (${Number((request.percentBps / 100).toFixed(2))}% of the furniture and finishes selected)` : "";
  return { ok: true, title, lines: [{ slotId: null, description: `${names[request.kind]} for ${projectName}${share}`, quantity: 1, unitCents: amount }], totalCents: amount };
}

// Today's date in Brisbane, as Xero wants it.
export const todayInBrisbane = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane" }).format(now);
export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export type OrderLine = { description: string; quantity: number; unitCostCents: number | null };

// The lines of a supplier bill for a purchase order. The order's own lines are used when every one has a
// cost, with one more line for any difference from the supplier's total, such as freight. Otherwise the
// bill is a single line for the total.
export function draftBill(input: { poNumber: string | null; lines: OrderLine[]; totalCents: number }): DocumentLine[] {
  const label = input.poNumber ? `Purchase order ${input.poNumber}` : "Purchase order";
  if (!input.lines.length || input.lines.some((l) => l.unitCostCents == null)) return [{ description: label, quantity: 1, unitCents: input.totalCents }];
  const lines: DocumentLine[] = input.lines.map((l) => ({ description: l.description, quantity: l.quantity, unitCents: l.unitCostCents! }));
  const difference = input.totalCents - lines.reduce((sum, l) => sum + l.quantity * l.unitCents, 0);
  if (difference !== 0) lines.push({ description: difference > 0 ? "Freight and other charges" : "Adjustment to match the supplier's invoice", quantity: 1, unitCents: difference });
  return lines;
}
