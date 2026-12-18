// What happens when the payment provider says a checkout has been paid. The steps are written against a small
// store so the rules can be tested without a database: the same notice twice records the payment once.

export type CompletedCheckout = {
  sessionId: string;
  paymentIntentId: string | null;
  amountCents: number;
  studioId: string;
  invoiceId: string;
};

const PAID_EVENTS = new Set(["checkout.session.completed", "checkout.session.async_payment_succeeded"]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Reads a paid checkout out of a provider event. Anything else, or anything not ours, gives null.
export function checkoutFromEvent(event: { type: string; data: { object: unknown } }): CompletedCheckout | null {
  if (!PAID_EVENTS.has(event.type)) return null;
  const s = (event.data.object ?? {}) as {
    id?: unknown;
    mode?: unknown;
    payment_status?: unknown;
    amount_total?: unknown;
    currency?: unknown;
    payment_intent?: unknown;
    metadata?: Record<string, unknown> | null;
  };
  if (typeof s.id !== "string" || s.mode !== "payment" || s.payment_status !== "paid") return null;
  if (typeof s.currency !== "string" || s.currency.toLowerCase() !== "aud") return null;
  if (typeof s.amount_total !== "number" || !Number.isSafeInteger(s.amount_total) || s.amount_total <= 0) return null;
  const studioId = s.metadata?.studioId;
  const invoiceId = s.metadata?.invoiceId;
  if (typeof studioId !== "string" || typeof invoiceId !== "string" || !uuid.test(studioId) || !uuid.test(invoiceId)) return null;
  const intent = typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent && typeof (s.payment_intent as { id?: unknown }).id === "string" ? (s.payment_intent as { id: string }).id : null;
  return { sessionId: s.id, paymentIntentId: intent, amountCents: s.amount_total, studioId, invoiceId };
}

export type PaymentStore = {
  // The invoice, only if it belongs to that studio.
  findInvoice(studioId: string, invoiceId: string): Promise<{ id: string } | null>;
  // Marks the checkout paid. Returns the payment's id the first time, and null if it was already paid.
  // Must be a single atomic step, so two notices at once cannot both succeed.
  claim(checkout: CompletedCheckout, paidAt: Date): Promise<string | null>;
  // Adds the amount to what has been paid on the invoice.
  applyToInvoice(studioId: string, invoiceId: string, amountCents: number): Promise<void>;
};

export type CompletionOutcome = { outcome: "recorded"; paymentId: string } | { outcome: "duplicate" } | { outcome: "ignored"; reason: string };

export async function completeCheckout(checkout: CompletedCheckout | null, store: PaymentStore, now = new Date()): Promise<CompletionOutcome> {
  if (!checkout) return { outcome: "ignored", reason: "not a paid checkout of ours" };
  const invoice = await store.findInvoice(checkout.studioId, checkout.invoiceId);
  if (!invoice) return { outcome: "ignored", reason: "invoice not found" };
  const paymentId = await store.claim(checkout, now);
  if (!paymentId) return { outcome: "duplicate" };
  await store.applyToInvoice(checkout.studioId, checkout.invoiceId, checkout.amountCents);
  return { outcome: "recorded", paymentId };
}

// What the invoice looks like after a payment: never more than the total, and paid once it is covered.
export function afterPayment(invoice: { totalCents: number; amountPaidCents: number }, amountCents: number): { amountPaidCents: number; status: "paid" | "part_paid" } {
  const amountPaidCents = Math.min(invoice.totalCents, invoice.amountPaidCents + amountCents);
  return { amountPaidCents, status: amountPaidCents >= invoice.totalCents ? "paid" : "part_paid" };
}
