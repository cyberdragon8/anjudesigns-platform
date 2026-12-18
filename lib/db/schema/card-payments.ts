import { index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { invoices } from "./accounting";
import { users } from "./auth";
import { studios } from "./studio";

const stamp = (name: string) => timestamp(name, { withTimezone: true });

// A client paying an invoice by card through the payment provider's hosted checkout. Card numbers never
// reach us. One row per checkout session, so a repeated notice from the provider is recognised.
export const cardPayments = pgTable(
  "card_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: uuid("studio_id")
      .notNull()
      .references(() => studios.id, { onDelete: "cascade" }),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    stripeSessionId: text("stripe_session_id").notNull().unique(),
    paymentIntentId: text("payment_intent_id"),
    amountCents: integer("amount_cents").notNull(),
    // The provider's fee, when it has been read. The bookkeeper reconciles it against the payout.
    feeCents: integer("fee_cents"),
    // pending: checkout opened. paid: money received. expired: checkout closed without paying.
    status: text("status").notNull().default("pending"),
    paidAt: stamp("paid_at"),
    // Recording the payment in Xero. queued until it has been, then recorded, or failed with the reason.
    xeroStatus: text("xero_status").notNull().default("queued"),
    xeroPaymentId: text("xero_payment_id"),
    xeroError: text("xero_error"),
    startedBy: text("started_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("card_payments_invoice_idx").on(t.invoiceId, t.createdAt), index("card_payments_studio_idx").on(t.studioId, t.status)],
);
