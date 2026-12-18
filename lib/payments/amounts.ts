// The pure parts of card payments: what can be paid, how much, and how states are shown. Unit tested.

// The smallest card payment the payment provider takes in Australian dollars.
export const MIN_CARD_CENTS = 50;

export type PayableInvoice = { status: string; xeroStatus: string | null; totalCents: number; amountPaidCents: number };

export const amountDueCents = (invoice: Pick<PayableInvoice, "totalCents" | "amountPaidCents">) => Math.max(0, invoice.totalCents - invoice.amountPaidCents);

// Only an invoice approved in Xero and still owing can be paid by card. Drafts and voided invoices cannot.
export function canPayByCard(invoice: PayableInvoice): boolean {
  return (invoice.status === "in_xero" || invoice.status === "part_paid") && invoice.xeroStatus === "AUTHORISED" && amountDueCents(invoice) >= MIN_CARD_CENTS;
}

// Whole cents for the provider, which takes the smallest currency unit as an integer.
export function providerAmount(cents: number): number {
  if (!Number.isSafeInteger(cents) || cents < MIN_CARD_CENTS) throw new Error("That amount cannot be paid by card");
  return cents;
}

// The line the client sees on the checkout page and their card statement description.
export function checkoutLine(input: { studioName: string; invoiceTitle: string; invoiceNumber: string | null }) {
  const name = `${input.invoiceTitle}${input.invoiceNumber ? `, ${input.invoiceNumber}` : ""}`.slice(0, 250);
  return { name, description: `Payment to ${input.studioName}`.slice(0, 250) };
}

// What kind of key is set: live keys take real money, test keys never do.
export function keyMode(key: string | null | undefined): "live" | "test" | "none" {
  if (!key) return "none";
  if (/^(sk|rk)_test_/.test(key)) return "test";
  if (/^(sk|rk)_live_/.test(key)) return "live";
  return "none";
}

export type CardPaymentStatus = "pending" | "paid" | "expired";

export function cardPaymentLabel(payment: { status: string; createdAt: Date }, now = new Date()): { label: string; tone: "neutral" | "good" | "warn" | "brand" } {
  if (payment.status === "paid") return { label: "Paid", tone: "good" };
  if (payment.status === "expired") return { label: "Not Completed", tone: "neutral" };
  // A checkout page stays open for a day at most, so anything older was abandoned.
  return now.getTime() - payment.createdAt.getTime() > 24 * 60 * 60 * 1000 ? { label: "Not Completed", tone: "neutral" } : { label: "In Progress", tone: "brand" };
}

export function xeroRecordLabel(payment: { status: string; xeroStatus: string }): { label: string; tone: "neutral" | "good" | "warn" } | null {
  if (payment.status !== "paid") return null;
  if (payment.xeroStatus === "recorded") return { label: "Recorded in Xero", tone: "good" };
  if (payment.xeroStatus === "failed") return { label: "Xero Problem", tone: "warn" };
  return { label: "Waiting for Xero", tone: "neutral" };
}
