import { boolean, date, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { invoices } from "./accounting";
import { users } from "./auth";
import { clients, projects } from "./projects";
import { studios } from "./studio";

// Cash flow forecasting, payment reminders and margin guardrails. Every table here is new, so reading one before
// its migration has run falls back to the defaults in code and nothing else stops working.

const studioId = () =>
  uuid("studio_id")
    .notNull()
    .references(() => studios.id, { onDelete: "cascade" });
const stamp = (name: string) => timestamp(name, { withTimezone: true });
const by = (name: string) => text(name).references(() => users.id, { onDelete: "set null" });

// The bank balance the forecast starts from, and the day it was read. One row per studio. Optional.
export const studioCashflowSettings = pgTable("studio_cashflow_settings", {
  studioId: uuid("studio_id")
    .primaryKey()
    .references(() => studios.id, { onDelete: "cascade" }),
  openingBalanceCents: integer("opening_balance_cents"),
  openingBalanceDate: date("opening_balance_date"),
  updatedBy: by("updated_by"),
  updatedAt: stamp("updated_at").notNull().defaultNow(),
});

// When the studio expects an overdue client invoice to be paid, or how likely it is to be paid at all.
export const receivableExpectations = pgTable(
  "receivable_expectations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    expectedDate: date("expected_date"),
    // likely, unsure or unlikely. Empty counts as likely.
    likelihood: text("likelihood"),
    updatedBy: by("updated_by"),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("receivable_expectations_invoice_idx").on(t.invoiceId), index("receivable_expectations_studio_idx").on(t.studioId)],
);

// When a project expects to invoice what is left of its selections and its design fee. One row per project.
export const projectCashflowPlans = pgTable("project_cashflow_plans", {
  projectId: uuid("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  studioId: studioId(),
  // The day the amount still to invoice, and any approved variations not yet billed, are expected to be paid.
  stillToInvoiceDate: date("still_to_invoice_date"),
  // The day the balance of the design fee is expected to be paid.
  designFeeBalanceDate: date("design_fee_balance_date"),
  // True when the design fee has been invoiced another way, so it is left out of the forecast.
  designFeeSettled: boolean("design_fee_settled").notNull().default(false),
  updatedBy: by("updated_by"),
  updatedAt: stamp("updated_at").notNull().defaultNow(),
});

/** One step of the reminder schedule as stored. See lib/finance/reminders.ts for the defaults and the rules. */
export type StoredReminderStep = { key: string; enabled: boolean; subject: string; body: string };

// How a studio chases overdue client invoices. One row per studio. Off until the studio turns it on.
export const studioReminderSettings = pgTable("studio_reminder_settings", {
  studioId: uuid("studio_id")
    .primaryKey()
    .references(() => studios.id, { onDelete: "cascade" }),
  enabled: boolean("enabled").notNull().default(false),
  steps: jsonb("steps").$type<StoredReminderStep[]>().notNull(),
  // Email addresses copied on every reminder.
  copyTo: jsonb("copy_to").$type<string[]>().notNull(),
  // The studio's bank details, shown on every reminder for clients who pay by transfer.
  bankDetails: text("bank_details"),
  updatedBy: by("updated_by"),
  updatedAt: stamp("updated_at").notNull().defaultNow(),
});

// Every reminder sent, skipped or failed. The key is unique, so the same reminder is never sent twice.
export const invoiceReminders = pgTable(
  "invoice_reminders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    // before_due, on_due, overdue_7, overdue_14 or final.
    stepKey: text("step_key").notNull(),
    // 1 for the first reminder on the invoice, 2 for the second, and so on. Empty for a skip.
    sequence: integer("sequence"),
    // sending while the email is going out, then sent or failed. skipped when a person chose Skip Once.
    status: text("status").notNull(),
    // The Brisbane day it was sent or skipped.
    sentOn: date("sent_on").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    toEmail: text("to_email"),
    subject: text("subject"),
    // True when a person chose Send Now.
    manual: boolean("manual").notNull().default(false),
    error: text("error"),
    createdBy: by("created_by"),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("invoice_reminders_key_idx").on(t.studioId, t.idempotencyKey), index("invoice_reminders_invoice_idx").on(t.invoiceId, t.createdAt), index("invoice_reminders_studio_idx").on(t.studioId, t.createdAt)],
);

// Reminders the studio has stopped: for one invoice or for every invoice of one client. A dispute is a pause with
// its own label, so the Money page can say why.
export const reminderHolds = pgTable(
  "reminder_holds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    invoiceId: uuid("invoice_id").references(() => invoices.id, { onDelete: "cascade" }),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "cascade" }),
    // paused or disputed.
    kind: text("kind").notNull().default("paused"),
    reason: text("reason"),
    createdBy: by("created_by"),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("reminder_holds_invoice_idx").on(t.studioId, t.invoiceId), uniqueIndex("reminder_holds_client_idx").on(t.studioId, t.clientId)],
);

// The studio's margin guardrails. One row per studio. Empty warn means warn below each project's own target.
// Empty block means nothing is ever blocked.
export const studioMarginSettings = pgTable("studio_margin_settings", {
  studioId: uuid("studio_id")
    .primaryKey()
    .references(() => studios.id, { onDelete: "cascade" }),
  warnBelowBps: integer("warn_below_bps"),
  blockBelowBps: integer("block_below_bps"),
  updatedBy: by("updated_by"),
  updatedAt: stamp("updated_at").notNull().defaultNow(),
});
