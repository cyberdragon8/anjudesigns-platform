import { boolean, date, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { bills } from "./accounting";
import { users } from "./auth";
import { supplierRequestLines, supplierRequests } from "./orders";
import { projects } from "./projects";
import { studios } from "./studio";

// Deliveries, installs, receiving, claims and supplier deposits. Everything here hangs off a project and its
// purchase orders. Text columns hold one of a short list of values, checked by lib/validation/deliveries.ts.

const studioId = () =>
  uuid("studio_id")
    .notNull()
    .references(() => studios.id, { onDelete: "cascade" });
const projectId = () =>
  uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" });
const stamp = (name: string) => timestamp(name, { withTimezone: true });
const person = (name: string) => text(name).references(() => users.id, { onDelete: "set null" });

// Where and when one order line is expected. One row per line, made the first time a date is entered.
export const lineDeliveries = pgTable(
  "line_deliveries",
  {
    lineId: uuid("line_id")
      .primaryKey()
      .references(() => supplierRequestLines.id, { onDelete: "cascade" }),
    studioId: studioId(),
    projectId: projectId(),
    expectedShipDate: date("expected_ship_date"),
    // The supplier's estimated arrival. Every change is kept in line_eta_changes.
    expectedDeliveryDate: date("expected_delivery_date"),
    // site, studio, warehouse or receiver.
    destination: text("destination").notNull().default("site"),
    destinationAddress: text("destination_address"),
    // The delivery slot agreed with the carrier, with times as HH:MM in Brisbane time.
    bookedDate: date("booked_date"),
    bookedFrom: text("booked_from"),
    bookedTo: text("booked_to"),
    updatedBy: person("updated_by"),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("line_deliveries_project_idx").on(t.projectId), index("line_deliveries_eta_idx").on(t.studioId, t.expectedDeliveryDate)],
);

// Each time a line's expected delivery date changes: what it was, what it became, who changed it and why.
export const lineEtaChanges = pgTable(
  "line_eta_changes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    lineId: uuid("line_id")
      .notNull()
      .references(() => supplierRequestLines.id, { onDelete: "cascade" }),
    previousDate: date("previous_date"),
    newDate: date("new_date"),
    reason: text("reason"),
    changedBy: person("changed_by"),
    changedAt: stamp("changed_at").notNull().defaultNow(),
  },
  (t) => [index("line_eta_changes_line_idx").on(t.lineId, t.changedAt)],
);

// A dated event on a project: a delivery, an install day, a trade booking, site access or anything else.
export const calendarEvents = pgTable(
  "calendar_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: projectId(),
    // delivery, install, trade, access or other.
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    eventDate: date("event_date").notNull(),
    // HH:MM in Brisbane time. Both empty means all day.
    startTime: text("start_time"),
    endTime: text("end_time"),
    location: text("location"),
    notes: text("notes"),
    responsibleUserId: person("responsible_user_id"),
    // planned, confirmed, done or cancelled.
    status: text("status").notNull().default("planned"),
    // The trade for a trade booking, as plain fields for now.
    tradeName: text("trade_name"),
    tradeCompany: text("trade_company"),
    tradeEmail: text("trade_email"),
    tradePhone: text("trade_phone"),
    // For the trades contact list when it exists. No foreign key yet, as that table is not here.
    tradeContactId: uuid("trade_contact_id"),
    // The purchase order a delivery is for, when it is for one order.
    requestId: uuid("request_id").references(() => supplierRequests.id, { onDelete: "set null" }),
    // When the booking was last emailed to the trade, and the notice to the client.
    tradeNotifiedAt: stamp("trade_notified_at"),
    clientNotifiedAt: stamp("client_notified_at"),
    createdBy: person("created_by"),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("calendar_events_project_idx").on(t.projectId, t.eventDate), index("calendar_events_studio_idx").on(t.studioId, t.eventDate)],
);

// A person's secret address for subscribing to the studio calendar from Google or Outlook. One per person per studio.
export const calendarFeedTokens = pgTable(
  "calendar_feed_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("calendar_feed_tokens_user_idx").on(t.studioId, t.userId)],
);

// Goods arriving against an order line. A line can be received in parts, so it can have several.
export const lineReceipts = pgTable(
  "line_receipts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: projectId(),
    lineId: uuid("line_id")
      .notNull()
      .references(() => supplierRequestLines.id, { onDelete: "cascade" }),
    quantity: integer("quantity").notNull(),
    receivedOn: date("received_on").notNull(),
    // site, studio, warehouse or receiver.
    location: text("location").notNull(),
    // good, damaged, wrong_item or missing_parts. Only good counts as received.
    condition: text("condition").notNull().default("good"),
    notes: text("notes"),
    receivedBy: person("received_by"),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("line_receipts_line_idx").on(t.lineId), index("line_receipts_project_idx").on(t.projectId, t.createdAt)],
);

// A problem with what arrived, raised with the supplier. While it is open the line is held as not delivered.
export const claims = pgTable(
  "claims",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: projectId(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => supplierRequests.id, { onDelete: "cascade" }),
    lineId: uuid("line_id")
      .notNull()
      .references(() => supplierRequestLines.id, { onDelete: "cascade" }),
    receiptId: uuid("receipt_id").references(() => lineReceipts.id, { onDelete: "set null" }),
    // damaged, wrong_item or missing_parts.
    kind: text("kind").notNull(),
    quantity: integer("quantity").notNull(),
    description: text("description").notNull(),
    // open, supplier_contacted, replacement_coming, credited or closed.
    status: text("status").notNull().default("open"),
    // The email to the supplier, drafted when the claim opens and edited by the designer before sending.
    emailTo: text("email_to"),
    emailSubject: text("email_subject").notNull(),
    emailBody: text("email_body").notNull(),
    emailedAt: stamp("emailed_at"),
    createdBy: person("created_by"),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("claims_project_idx").on(t.projectId, t.createdAt), index("claims_line_idx").on(t.lineId)],
);

// Photos taken when goods arrive, kept in the private file store. Each belongs to a receipt, and to its claim if one opened.
export const receiptPhotos = pgTable(
  "receipt_photos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: projectId(),
    receiptId: uuid("receipt_id").references(() => lineReceipts.id, { onDelete: "cascade" }),
    claimId: uuid("claim_id").references(() => claims.id, { onDelete: "cascade" }),
    blobPathname: text("blob_pathname").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("receipt_photos_receipt_idx").on(t.receiptId), index("receipt_photos_claim_idx").on(t.claimId)],
);

// What a supplier needs paid on a purchase order, and what has been paid. One row per order, made when first saved.
export const orderDeposits = pgTable(
  "order_deposits",
  {
    requestId: uuid("request_id")
      .primaryKey()
      .references(() => supplierRequests.id, { onDelete: "cascade" }),
    studioId: studioId(),
    projectId: projectId(),
    // Custom or made to order goods, which suppliers want a deposit for.
    customOrder: boolean("custom_order").notNull().default(false),
    // percent or amount.
    depositKind: text("deposit_kind").notNull().default("percent"),
    depositBps: integer("deposit_bps").notNull().default(0),
    depositAmountCents: integer("deposit_amount_cents").notNull().default(0),
    depositPaidCents: integer("deposit_paid_cents").notNull().default(0),
    depositPaidOn: date("deposit_paid_on"),
    depositReference: text("deposit_reference"),
    depositBillId: uuid("deposit_bill_id").references(() => bills.id, { onDelete: "set null" }),
    // before_dispatch or on_delivery.
    balanceDueWhen: text("balance_due_when").notNull().default("before_dispatch"),
    // A date agreed with the supplier. Empty means it is worked out from the order's ship or delivery dates.
    balanceDueDate: date("balance_due_date"),
    balancePaidCents: integer("balance_paid_cents").notNull().default(0),
    balancePaidOn: date("balance_paid_on"),
    balanceReference: text("balance_reference"),
    updatedBy: person("updated_by"),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("order_deposits_studio_idx").on(t.studioId)],
);

// An order placed before the client had paid their share: who allowed it and why.
export const orderPaymentOverrides = pgTable(
  "order_payment_overrides",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: projectId(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => supplierRequests.id, { onDelete: "cascade" }),
    requiredCents: integer("required_cents").notNull(),
    receivedCents: integer("received_cents").notNull(),
    reason: text("reason").notNull(),
    overriddenBy: person("overridden_by"),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("order_payment_overrides_request_idx").on(t.requestId)],
);

// The studio's defaults for deposits. One row per studio. Until saved, the defaults below apply.
export const deliverySettings = pgTable("delivery_settings", {
  studioId: uuid("studio_id")
    .primaryKey()
    .references(() => studios.id, { onDelete: "cascade" }),
  // The supplier deposit assumed on custom and made to order goods, in basis points (5000 = 50%).
  customDepositBps: integer("custom_deposit_bps").notNull().default(5000),
  // The supplier deposit assumed on everything else.
  standardDepositBps: integer("standard_deposit_bps").notNull().default(0),
  // The share of the client's price that must be paid before their items are ordered.
  clientShareBps: integer("client_share_bps").notNull().default(5000),
  updatedBy: person("updated_by"),
  updatedAt: stamp("updated_at").notNull().defaultNow(),
});
