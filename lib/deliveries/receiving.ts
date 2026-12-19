// Receiving goods, claims with suppliers, and how "received" rolls up from a line to an order to a project.
// Pure functions, shared by the Receiving, Arriving, Ordering and Overview screens and their tests.

export const conditions = ["good", "damaged", "wrong_item", "missing_parts"] as const;
export type Condition = (typeof conditions)[number];
export const conditionLabels: Record<Condition, string> = { good: "Good", damaged: "Damaged", wrong_item: "Wrong Item", missing_parts: "Missing Parts" };
export const conditionLabel = (value: string) => conditionLabels[value as Condition] ?? "Good";

export const claimStatuses = ["open", "supplier_contacted", "replacement_coming", "credited", "closed"] as const;
export type ClaimStatus = (typeof claimStatuses)[number];
export const claimStatusLabels: Record<ClaimStatus, string> = { open: "Open", supplier_contacted: "Supplier Contacted", replacement_coming: "Replacement Coming", credited: "Credited", closed: "Closed" };
export const claimStatusLabel = (value: string) => claimStatusLabels[value as ClaimStatus] ?? "Open";

/** A claim holds its line as not delivered until the supplier credits it or it is closed. */
export const claimHolds = (status: string) => status === "open" || status === "supplier_contacted" || status === "replacement_coming";

/** Lines that are on order with a supplier, so can arrive. */
export const isReceivable = (line: { status: string }) => line.status === "ordered" || line.status === "backordered" || line.status === "delivered";

export type ReceiptLike = { quantity: number; condition: string };
export type ClaimLike = { quantity: number; status: string };

export type LineProgress = {
  orderedQty: number;
  /** Arrived in good condition. */
  receivedQty: number;
  /** Written off because the supplier gave a credit instead of a replacement. */
  creditedQty: number;
  /** Still to arrive. */
  outstandingQty: number;
  /** An open claim is holding the line. */
  held: boolean;
  /** received: all in and nothing held. claim: held by a claim. part: some in. awaiting: none in. credited: nothing to come, all credited. */
  state: "received" | "claim" | "part" | "awaiting" | "credited";
};

/**
 * Where one order line is up to. Only goods received in good condition count. Damaged or wrong goods open a claim,
 * which holds the line until a replacement is received or the supplier credits it.
 */
export function lineProgress(line: { quantity: number; status: string }, receipts: ReceiptLike[], lineClaims: ClaimLike[]): LineProgress {
  const good = receipts.filter((r) => r.condition === "good").reduce((sum, r) => sum + r.quantity, 0);
  const creditedQty = Math.min(line.quantity, lineClaims.filter((c) => c.status === "credited").reduce((sum, c) => sum + c.quantity, 0));
  const held = lineClaims.some((c) => claimHolds(c.status));
  // A line marked Delivered by hand on the order, with nothing ticked off here, counts as fully received.
  const markedDelivered = line.status === "delivered" && receipts.length === 0;
  const receivedQty = Math.min(line.quantity - creditedQty, markedDelivered ? line.quantity : good);
  const outstandingQty = Math.max(0, line.quantity - creditedQty - receivedQty);
  const state = held ? "claim" : outstandingQty > 0 ? (receivedQty > 0 ? "part" : "awaiting") : receivedQty > 0 ? "received" : "credited";
  return { orderedQty: line.quantity, receivedQty, creditedQty, outstandingQty, held, state };
}

/** The status an order line should carry after a receipt or claim changes. Only moves between Ordered and Delivered. */
export function nextLineStatus(current: string, progress: LineProgress): string {
  if (progress.state === "received") return "delivered";
  return current === "delivered" ? "ordered" : current;
}

export type RollUp = { total: number; received: number; held: number; complete: boolean };

/** Counts items (order lines) received. Lines the supplier credited in full are left out, as nothing is coming. */
export function rollUp(lines: LineProgress[]): RollUp {
  const counted = lines.filter((l) => l.state !== "credited");
  const received = counted.filter((l) => l.state === "received").length;
  return { total: counted.length, received, held: counted.filter((l) => l.held).length, complete: counted.length > 0 && received === counted.length };
}

/** "18 of 24 items received". */
export const rollUpText = (r: RollUp) => (r.total === 0 ? "Nothing on order yet" : `${r.received} of ${r.total} ${r.total === 1 ? "item" : "items"} received`);

/** Time to raise the final balance invoice: everything in the chosen set is in, and there is no final invoice yet. */
export const finalInvoicePrompt = (r: RollUp, hasFinalInvoice: boolean) => r.complete && !hasFinalInvoice;

/**
 * What the client still owes against what was agreed. Agreed is the planned sell, or what has been invoiced when
 * that is more. Drafts and voided invoices are left out.
 */
export function clientBalance(input: { plannedSellCents: number; invoices: { status: string; totalCents: number; amountPaidCents: number }[] }) {
  const live = input.invoices.filter((i) => i.status !== "draft" && i.status !== "voided");
  const invoicedCents = live.reduce((sum, i) => sum + i.totalCents, 0);
  const receivedCents = live.reduce((sum, i) => sum + i.amountPaidCents, 0);
  const agreedCents = Math.max(input.plannedSellCents, invoicedCents);
  return { agreedCents, invoicedCents, receivedCents, owingCents: Math.max(0, agreedCents - receivedCents) };
}

/** The terms ask for the balance before delivery and installation, so a booked delivery to site with money owing is flagged. */
export const deliveryOnHold = (owingCents: number, upcomingSiteDeliveries: number) => owingCents > 0 && upcomingSiteDeliveries > 0;

const kindWords: Record<string, { subject: string; problem: string; ask: string }> = {
  damaged: { subject: "Damaged on Arrival", problem: "arrived damaged", ask: "Could you please arrange a replacement, and let us know how you would like the damaged goods returned or collected?" },
  wrong_item: { subject: "Wrong Item Received", problem: "is not what we ordered", ask: "Could you please send the correct item, and let us know how you would like the wrong one returned or collected?" },
  missing_parts: { subject: "Missing Parts", problem: "arrived with parts missing", ask: "Could you please send the missing parts as soon as you can?" },
};

/** The first draft of a claim email to the supplier. The designer reads and edits it before anything is sent. It never names the client. */
export function claimDraft(input: { kind: string; studioName: string; supplierName: string; contactName: string | null; poNumber: string | null; productName: string; sku: string | null; quantity: number; receivedOnText: string; description: string; senderName: string; photoCount: number }) {
  const words = kindWords[input.kind] ?? kindWords.damaged;
  const order = input.poNumber ? `purchase order ${input.poNumber}` : "our recent order";
  const photos = input.photoCount === 0 ? "" : input.photoCount === 1 ? " A photo is attached." : ` ${input.photoCount} photos are attached.`;
  return {
    subject: `${words.subject}: ${input.productName}${input.poNumber ? `, Purchase Order ${input.poNumber}` : ""} (${input.studioName})`,
    body: `Hi ${input.contactName?.split(" ")[0] ?? `${input.supplierName} team`},\n\nWe received a delivery for ${order} on ${input.receivedOnText}, and the item below ${words.problem}.\n\n${input.productName}${input.sku ? ` (code ${input.sku})` : ""}, quantity ${input.quantity}\n\nWhat we found: ${input.description.trim()}${photos}\n\n${words.ask} Please also confirm the new expected delivery date.\n\nThank you,\n${input.senderName}\n${input.studioName}`,
  };
}
