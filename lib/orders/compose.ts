import { formatMoney } from "@/lib/pricing/money";

// Wording and helpers for supplier requests. Pure functions.

export type DraftLine = { roomName: string; itemName: string; productName: string; sku: string | null; quantity: number; unitCostCents: number | null };

export const lineStatusLabels = { requested: "Asked", available: "In Stock", backordered: "On Back Order", unavailable: "Not Available", ordered: "Ordered", delivered: "Delivered" } as const;
export type LineStatus = keyof typeof lineStatusLabels;
export const requestStatusLabels = { draft: "Draft, not sent", sent: "Sent, waiting for a reply", replied: "Supplier has replied", closed: "Closed" } as const;

export function itemTable(lines: DraftLine[], withPrices: boolean) {
  return lines
    .map((l, i) => `${i + 1}. ${l.productName}${l.sku ? ` (code ${l.sku})` : ""}, quantity ${l.quantity}${withPrices && l.unitCostCents != null ? `, ${formatMoney(l.unitCostCents)} each` : ""}`)
    .join("\n");
}

// The standard wording, used as the starting draft and whenever AI drafting is unavailable.
export function standardDraft(input: { kind: "availability" | "order"; studioName: string; supplierName: string; contactName: string | null; projectName: string; accountNumber: string | null; poNumber: string | null; senderName: string; lines: DraftLine[] }) {
  const hello = `Hi ${input.contactName?.split(" ")[0] ?? `${input.supplierName} team`},`;
  const account = input.accountNumber ? ` Our trade account number is ${input.accountNumber}.` : "";
  if (input.kind === "availability") {
    return {
      subject: `Stock Check: ${input.projectName} (${input.studioName})`,
      body: `${hello}\n\nCould you please confirm stock and lead times for the items below?${account}\n\n${itemTable(input.lines, false)}\n\nFor each item, could you let us know whether it is in stock, the expected lead time, and our trade price including GST and delivery.\n\nThank you,\n${input.senderName}\n${input.studioName}`,
    };
  }
  return {
    subject: `Purchase Order ${input.poNumber ?? ""}: ${input.projectName} (${input.studioName})`.replace(/\s+:/, ":"),
    body: `${hello}\n\nPlease find our order below${input.poNumber ? `, purchase order ${input.poNumber}` : ""}.${account} A copy is attached as a PDF.\n\n${itemTable(input.lines, true)}\n\nPlease confirm the order, the total including GST and delivery, and the expected delivery date. Let us know before proceeding if any price or lead time has changed.\n\nThank you,\n${input.senderName}\n${input.studioName}`,
  };
}

export function nextPoNumber(existing: (string | null)[], year: number) {
  const prefix = `PO-${year}-`;
  const highest = existing.reduce((max, po) => (po?.startsWith(prefix) ? Math.max(max, Number(po.slice(prefix.length)) || 0) : max), 0);
  return `${prefix}${String(highest + 1).padStart(4, "0")}`;
}

export const orderTotal = (lines: { quantity: number; unitCostCents: number | null }[]) => lines.reduce((sum, l) => sum + (l.unitCostCents ?? 0) * l.quantity, 0);

// Where a supplier's reply should go: a tagged address on the inbound mail domain when one is set up,
// otherwise straight back to the designer.
export function replyAddress(token: string, inboundDomain: string | undefined, fallback: string) {
  return inboundDomain ? `orders+${token}@${inboundDomain}` : fallback;
}

export function tokenFromAddress(address: string): string | null {
  return address.match(/orders\+([a-z0-9]{24})@/i)?.[1]?.toLowerCase() ?? null;
}

// Reads the part a person wrote from a reply, leaving off the quoted earlier message underneath.
export function stripQuotedReply(text: string) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const cut = lines.findIndex((line) => /^On .{5,200} wrote:\s*$/.test(line.trim()) || /^-{2,}\s*Original Message\s*-{2,}$/i.test(line.trim()) || /^From:\s.+/.test(line.trim()) && lines.indexOf(line) > 2);
  const kept = (cut > 0 ? lines.slice(0, cut) : lines).filter((line) => !line.trim().startsWith(">"));
  return kept.join("\n").trim().slice(0, 20000);
}
