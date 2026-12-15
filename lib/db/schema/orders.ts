import { index, integer, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { suppliers } from "./catalogue";
import { projects } from "./projects";
import { roomSlots } from "./selection";
import { studios } from "./studio";

// availability: asking a supplier what is in stock. order: asking them to supply it.
export const requestKind = pgEnum("request_kind", ["availability", "order"]);
export const requestStatus = pgEnum("request_status", ["draft", "sent", "replied", "closed"]);
export const lineStatus = pgEnum("line_status", ["requested", "available", "backordered", "unavailable", "ordered", "delivered"]);

const studioId = () =>
  uuid("studio_id")
    .notNull()
    .references(() => studios.id, { onDelete: "cascade" });
const stamp = (name: string) => timestamp(name, { withTimezone: true });

export const supplierRequests = pgTable(
  "supplier_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "cascade" }),
    kind: requestKind("kind").notNull(),
    status: requestStatus("status").notNull().default("draft"),
    // Purchase order number, for orders only. Unique within a studio.
    poNumber: text("po_number"),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    toEmail: text("to_email"),
    // Part of the reply address, so a supplier's reply can be matched back to this request.
    replyToken: text("reply_token").notNull().unique(),
    sentAt: stamp("sent_at"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("supplier_requests_project_idx").on(t.projectId, t.createdAt)],
);

// A copy of each item as it was when the request was written, so later changes to the project do not rewrite history.
export const supplierRequestLines = pgTable(
  "supplier_request_lines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => supplierRequests.id, { onDelete: "cascade" }),
    slotId: uuid("slot_id").references(() => roomSlots.id, { onDelete: "set null" }),
    roomName: text("room_name").notNull(),
    itemName: text("item_name").notNull(),
    productName: text("product_name").notNull(),
    sku: text("sku"),
    quantity: integer("quantity").notNull(),
    // What the studio expects to pay for one, including GST, at the time of the request.
    unitCostCents: integer("unit_cost_cents"),
    status: lineStatus("status").notNull().default("requested"),
    note: text("note"),
  },
  (t) => [index("supplier_request_lines_idx").on(t.requestId)],
);

export const emailMessages = pgTable(
  "email_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => supplierRequests.id, { onDelete: "cascade" }),
    direction: text("direction").notNull(),
    fromAddress: text("from_address").notNull(),
    toAddress: text("to_address").notNull(),
    subject: text("subject").notNull(),
    bodyText: text("body_text").notNull(),
    // The mail provider's id for the message, used to ignore a delivery that arrives twice.
    providerId: text("provider_id").unique(),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("email_messages_request_idx").on(t.requestId, t.createdAt)],
);
