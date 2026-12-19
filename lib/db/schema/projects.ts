import { boolean, date, index, integer, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { studios } from "./studio";

export const projectStage = pgEnum("project_stage", ["brief", "concept", "selection", "presentation", "approved", "ordering", "complete"]);
export const documentKind = pgEnum("document_kind", ["proposal", "specification", "plan", "photo", "other"]);
export const documentStatus = pgEnum("document_status", ["extracting", "draft", "accepted", "failed", "stored"]);

const studioId = () =>
  uuid("studio_id")
    .notNull()
    .references(() => studios.id, { onDelete: "cascade" });
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const clients = pgTable(
  "clients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    name: text("name").notNull(),
    email: text("email"),
    phone: text("phone"),
    address: text("address"),
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("clients_studio_idx").on(t.studioId, t.name)],
);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    stage: projectStage("stage").notNull().default("brief"),
    siteAddress: text("site_address"),
    brief: text("brief"),
    scope: text("scope"),
    constraints: text("constraints"),
    // Client budget in cents. gstInclusive says whether that figure already includes GST.
    budgetCents: integer("budget_cents"),
    gstInclusive: boolean("gst_inclusive").notNull().default(true),
    // Target studio margin in basis points (2500 = 25%).
    targetMarginBps: integer("target_margin_bps").notNull().default(2500),
    // How the client's price is set: "retail", "markup" (trade cost plus a percentage) or "discount" (retail less a percentage).
    sellPolicy: text("sell_policy").notNull().default("retail"),
    sellAdjustBps: integer("sell_adjust_bps").notNull().default(0),
    startDate: date("start_date"),
    targetDate: date("target_date"),
    // The short reference used on every email about the project, such as AD-0042. Given the first time the
    // project needs one (see lib/mail/settings ensureProjectCode), so projects made anywhere get one.
    code: text("code"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    // The designer who runs this project. Empty means nobody is assigned yet.
    assignedTo: text("assigned_to").references(() => users.id, { onDelete: "set null" }),
    // A made up project for trying things out (the Practice Home). Left out of reports, finance, cash flow, the
    // inbox and the dashboard. See lib/learn/practice.ts.
    isPractice: boolean("is_practice").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("projects_studio_idx").on(t.studioId, t.updatedAt), index("projects_assigned_idx").on(t.studioId, t.assignedTo), uniqueIndex("projects_studio_code_idx").on(t.studioId, t.code)],
);

export const rooms = pgTable(
  "rooms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: text("type"),
    lengthMm: integer("length_mm"),
    widthMm: integer("width_mm"),
    heightMm: integer("height_mm"),
    budgetCents: integer("budget_cents"),
    notes: text("notes"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("rooms_project_idx").on(t.projectId, t.sortOrder)],
);

export const documents = pgTable(
  "documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    kind: documentKind("kind").notNull(),
    filename: text("filename").notNull(),
    // Pathname in the private file store, or null for pasted text.
    blobPathname: text("blob_pathname"),
    contentType: text("content_type"),
    sizeBytes: integer("size_bytes"),
    textContent: text("text_content"),
    extracted: jsonb("extracted"),
    status: documentStatus("status").notNull().default("stored"),
    error: text("error"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("documents_project_idx").on(t.projectId, t.createdAt)],
);

export type ProposalContent = { title: string; sections: { heading: string; body: string }[] };

export const proposals = pgTable(
  "proposals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    content: jsonb("content").$type<ProposalContent>().notNull(),
    designerNotes: text("designer_notes"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("proposals_project_idx").on(t.projectId, t.createdAt)],
);
