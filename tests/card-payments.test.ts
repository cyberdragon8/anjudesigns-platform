import { describe, expect, it } from "vitest";
import { amountDueCents, canPayByCard, cardPaymentLabel, checkoutLine, keyMode, providerAmount, xeroRecordLabel } from "@/lib/payments/amounts";
import { afterPayment, checkoutFromEvent, completeCheckout, type CompletedCheckout, type PaymentStore } from "@/lib/payments/complete";
import { formatMoney } from "@/lib/pricing/money";
import { cardPaymentPayload } from "@/lib/xero/payloads";

const studioId = "11111111-1111-4111-8111-111111111111";
const invoiceId = "22222222-2222-4222-8222-222222222222";

const paidEvent = (overrides: Record<string, unknown> = {}) => ({
  type: "checkout.session.completed",
  data: { object: { id: "cs_test_123", mode: "payment", payment_status: "paid", amount_total: 330000, currency: "aud", payment_intent: "pi_123", metadata: { studioId, invoiceId }, ...overrides } },
});

// An in-memory store that behaves like the database one: a session is claimed once.
function memoryStore() {
  const paid = new Map<string, string>();
  const invoice = { totalCents: 660000, amountPaidCents: 0 };
  let n = 0;
  const store: PaymentStore = {
    async findInvoice(s, i) {
      return s === studioId && i === invoiceId ? { id: i } : null;
    },
    async claim(checkout: CompletedCheckout) {
      if (paid.has(checkout.sessionId)) return null;
      const id = `payment-${++n}`;
      paid.set(checkout.sessionId, id);
      return id;
    },
    async applyToInvoice(_s, _i, cents) {
      Object.assign(invoice, afterPayment(invoice, cents));
    },
  };
  return { store, invoice, paid };
}

describe("webhook completion", () => {
  it("reads a paid checkout of ours from the event", () => {
    expect(checkoutFromEvent(paidEvent())).toEqual({ sessionId: "cs_test_123", paymentIntentId: "pi_123", amountCents: 330000, studioId, invoiceId });
    expect(checkoutFromEvent({ ...paidEvent(), type: "checkout.session.async_payment_succeeded" })?.sessionId).toBe("cs_test_123");
  });

  it("ignores unpaid, foreign currency, other events and checkouts without our details", () => {
    expect(checkoutFromEvent(paidEvent({ payment_status: "unpaid" }))).toBeNull();
    expect(checkoutFromEvent(paidEvent({ currency: "usd" }))).toBeNull();
    expect(checkoutFromEvent(paidEvent({ mode: "subscription" }))).toBeNull();
    expect(checkoutFromEvent(paidEvent({ metadata: { studioId: "x", invoiceId } }))).toBeNull();
    expect(checkoutFromEvent(paidEvent({ metadata: null }))).toBeNull();
    expect(checkoutFromEvent({ ...paidEvent(), type: "payment_intent.succeeded" })).toBeNull();
  });

  it("records a payment once, however many times the same event arrives", async () => {
    const { store, invoice } = memoryStore();
    const checkout = checkoutFromEvent(paidEvent());
    expect(await completeCheckout(checkout, store)).toEqual({ outcome: "recorded", paymentId: "payment-1" });
    expect(await completeCheckout(checkout, store)).toEqual({ outcome: "duplicate" });
    expect(await completeCheckout(checkoutFromEvent(paidEvent()), store)).toEqual({ outcome: "duplicate" });
    expect(invoice).toEqual({ totalCents: 660000, amountPaidCents: 330000, status: "part_paid" });
  });

  it("handles two events for the same session arriving together once", async () => {
    const { store, invoice } = memoryStore();
    const checkout = checkoutFromEvent(paidEvent());
    const results = await Promise.all([completeCheckout(checkout, store), completeCheckout(checkout, store)]);
    expect(results.filter((r) => r.outcome === "recorded")).toHaveLength(1);
    expect(invoice.amountPaidCents).toBe(330000);
  });

  it("ignores an invoice that is not the studio's", async () => {
    const { store } = memoryStore();
    expect((await completeCheckout(checkoutFromEvent(paidEvent({ metadata: { studioId, invoiceId: "33333333-3333-4333-8333-333333333333" } })), store)).outcome).toBe("ignored");
    expect((await completeCheckout(null, store)).outcome).toBe("ignored");
  });

  it("marks the invoice paid once covered, never beyond its total", () => {
    expect(afterPayment({ totalCents: 1000, amountPaidCents: 400 }, 600)).toEqual({ amountPaidCents: 1000, status: "paid" });
    expect(afterPayment({ totalCents: 1000, amountPaidCents: 400 }, 900)).toEqual({ amountPaidCents: 1000, status: "paid" });
    expect(afterPayment({ totalCents: 1000, amountPaidCents: 0 }, 250)).toEqual({ amountPaidCents: 250, status: "part_paid" });
  });
});

describe("amounts", () => {
  const issued = { status: "in_xero", xeroStatus: "AUTHORISED", totalCents: 330000, amountPaidCents: 0 };
  it("works out what is owing and whether it can be paid by card", () => {
    expect(amountDueCents({ totalCents: 330000, amountPaidCents: 100050 })).toBe(229950);
    expect(amountDueCents({ totalCents: 100, amountPaidCents: 500 })).toBe(0);
    expect(canPayByCard(issued)).toBe(true);
    expect(canPayByCard({ ...issued, status: "part_paid", amountPaidCents: 1000 })).toBe(true);
    expect(canPayByCard({ ...issued, xeroStatus: "DRAFT" })).toBe(false);
    expect(canPayByCard({ ...issued, status: "paid", amountPaidCents: 330000 })).toBe(false);
    expect(canPayByCard({ ...issued, status: "draft" })).toBe(false);
    expect(canPayByCard({ ...issued, amountPaidCents: 329960 })).toBe(false);
  });

  it("sends whole cents to the provider and refuses tiny or broken amounts", () => {
    expect(providerAmount(229950)).toBe(229950);
    expect(() => providerAmount(49)).toThrow();
    expect(() => providerAmount(12.5)).toThrow();
  });

  it("formats amounts for people in Australian dollars", () => {
    expect(formatMoney(330000)).toBe("$3,300");
    expect(formatMoney(229950)).toBe("$2,299.50");
    expect(formatMoney(5)).toBe("$0.05");
  });

  it("sends Xero the payment in dollars against the chosen account", () => {
    expect(cardPaymentPayload({ xeroInvoiceId: "inv-1", accountId: "acc-615", date: "2026-12-18", amountCents: 229950, reference: "Card pi_123" })).toEqual({ Invoice: { InvoiceID: "inv-1" }, Account: { AccountID: "acc-615" }, Date: "2026-12-18", Amount: 2299.5, Reference: "Card pi_123" });
  });

  it("names the checkout line and tells test keys from live ones", () => {
    expect(checkoutLine({ studioName: "Example Studio", invoiceTitle: "Deposit", invoiceNumber: "INV-0001" })).toEqual({ name: "Deposit, INV-0001", description: "Payment to Example Studio" });
    expect(keyMode("sk_test_abc")).toBe("test");
    expect(keyMode("rk_live_abc")).toBe("live");
    expect(keyMode("")).toBe("none");
    expect(keyMode("nonsense")).toBe("none");
  });

  it("labels payment and Xero states", () => {
    const now = new Date("2026-12-18T12:00:00Z");
    expect(cardPaymentLabel({ status: "paid", createdAt: now }, now).label).toBe("Paid");
    expect(cardPaymentLabel({ status: "pending", createdAt: new Date("2026-12-18T11:00:00Z") }, now).label).toBe("In Progress");
    expect(cardPaymentLabel({ status: "pending", createdAt: new Date("2026-12-16T11:00:00Z") }, now).label).toBe("Not Completed");
    expect(xeroRecordLabel({ status: "paid", xeroStatus: "queued" })?.label).toBe("Waiting for Xero");
    expect(xeroRecordLabel({ status: "paid", xeroStatus: "recorded" })?.label).toBe("Recorded in Xero");
    expect(xeroRecordLabel({ status: "pending", xeroStatus: "queued" })).toBeNull();
  });
});
