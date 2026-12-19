import { sql } from "drizzle-orm";
import { boolean, date, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { invoices } from "./accounting";
import { users } from "./auth";
import { projects, rooms } from "./projects";
import { roomSlots } from "./selection";
import { studios } from "./studio";

const studioId = () =>
  uuid("studio_id")
    .notNull()
    .references(() => studios.id, { onDelete: "cascade" });
const stamp = (name: string) => timestamp(name, { withTimezone: true });

// The studio's defaults for design work charged by the hour. One row per studio. Until a studio saves this,
// the defaults below apply: $200 an hour before GST, and two revision rounds included in the design fee.
export const studioTimeSettings = pgTable("studio_time_settings", {
  studioId: uuid("studio_id")
    .primaryKey()
    .references(() => studios.id, { onDelete: "cascade" }),
  // For one hour of extra work, before GST.
  hourlyRateCents: integer("hourly_rate_cents").notNull().default(20_000),
  revisionRoundsIncluded: integer("revision_rounds_included").notNull().default(2),
  updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: stamp("updated_at").notNull().defaultNow(),
});

// What a project's design fee covers. One row per project. A project without a row uses the studio defaults.
export const projectFeeSettings = pgTable("project_fee_settings", {
  projectId: uuid("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  studioId: studioId(),
  // The fixed design fee, before GST. Empty until it is entered.
  designFeeCents: integer("design_fee_cents"),
  // The time the fee is meant to cover, in minutes. Empty when the studio has not set a limit.
  hoursAllowedMinutes: integer("hours_allowed_minutes"),
  // For one hour of work outside the fee, before GST.
  hourlyRateCents: integer("hourly_rate_cents").notNull().default(20_000),
  revisionRoundsIncluded: integer("revision_rounds_included").notNull().default(2),
  updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: stamp("updated_at").notNull().defaultNow(),
});

// Time someone in the studio spent on a project. A row with timerStartedAt set is a running timer: its minutes
// are worked out when it is stopped. Each person has at most one running timer.
export const timeEntries = pgTable(
  "time_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    entryDate: date("entry_date").notNull(),
    minutes: integer("minutes").notNull().default(0),
    // design, sourcing, client_meeting, site_visit, admin, revision or additional_work.
    category: text("category").notNull(),
    note: text("note"),
    // True when the work is outside what the design fee covers, so it is charged at the hourly rate.
    billable: boolean("billable").notNull().default(false),
    timerStartedAt: stamp("timer_started_at"),
    // The invoice this time was charged on. Deleting the draft invoice clears it, so the time can be invoiced again.
    invoiceId: uuid("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("time_entries_project_idx").on(t.projectId, t.entryDate),
    index("time_entries_user_idx").on(t.studioId, t.userId, t.entryDate),
    uniqueIndex("time_entries_running_idx").on(t.studioId, t.userId).where(sql`${t.timerStartedAt} is not null`),
  ],
);

// A revision round the studio recorded by hand. Rounds are also counted from presentations: every presentation
// published after a project's first one is a round.
export const revisionRounds = pgTable(
  "revision_rounds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    roundDate: date("round_date").notNull(),
    note: text("note").notNull(),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("revision_rounds_project_idx").on(t.projectId, t.roundDate)],
);

// A change to what the client approved: an item swapped, removed or added, or more design work. The client
// approves it by signing, and only then is the schedule changed.
export const variations = pgTable(
  "variations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    // Counts up from 1 within a project.
    number: integer("number").notNull(),
    title: text("title").notNull(),
    reason: text("reason").notNull(),
    // draft, sent, approved, declined or cancelled.
    status: text("status").notNull().default("draft"),
    // Whether GST was charged when the variation was written, kept so its totals never change later.
    gstRegistered: boolean("gst_registered").notNull().default(true),
    subtotalExGstCents: integer("subtotal_ex_gst_cents").notNull().default(0),
    gstCents: integer("gst_cents").notNull().default(0),
    totalCents: integer("total_cents").notNull().default(0),
    // How an approval that was not signed online was recorded, such as "Approved by phone".
    decisionNote: text("decision_note"),
    sentAt: stamp("sent_at"),
    decidedAt: stamp("decided_at"),
    // Set once the schedule has been changed to match.
    appliedAt: stamp("applied_at"),
    // What could not be applied to the schedule, in plain words, for the designer to fix by hand.
    applyNote: text("apply_note"),
    // next_invoice: waiting to go on the next invoice. invoiced: on the invoice below. Empty: not billed yet.
    billing: text("billing"),
    invoiceId: uuid("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("variations_project_idx").on(t.projectId, t.createdAt), uniqueIndex("variations_number_idx").on(t.projectId, t.number)],
);

export const variationLines = pgTable(
  "variation_lines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    variationId: uuid("variation_id")
      .notNull()
      .references(() => variations.id, { onDelete: "cascade" }),
    // item_removed, item_added, design_hours or other.
    kind: text("kind").notNull(),
    description: text("description").notNull(),
    quantity: integer("quantity").notNull().default(1),
    // Items: the client's price for one, including GST. Other: the amount before GST, negative for a credit.
    // Design hours: not used, the amount comes from minutes and rateCents.
    unitCents: integer("unit_cents").notNull().default(0),
    minutes: integer("minutes"),
    // For one hour, before GST.
    rateCents: integer("rate_cents"),
    // What the studio pays for one, including GST. Never shown to a client.
    unitCostCents: integer("unit_cost_cents"),
    // Where the change lands on the schedule when the variation is approved.
    slotId: uuid("slot_id").references(() => roomSlots.id, { onDelete: "set null" }),
    roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
    variantId: uuid("variant_id"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("variation_lines_idx").on(t.variationId, t.sortOrder)],
);
