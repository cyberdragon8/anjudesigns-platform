import { sql } from "drizzle-orm";
import { index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { AgreementContent, FeeRules, LibraryClause, ProposalType, StudioParty, TermValues, TypeDefaults } from "@/lib/proposals/types";
import { users } from "./auth";
import { clients, projects } from "./projects";
import { studios } from "./studio";

const studioId = () =>
  uuid("studio_id")
    .notNull()
    .references(() => studios.id, { onDelete: "cascade" });
const stamp = (name: string) => timestamp(name, { withTimezone: true });

// Someone who has asked about working with the studio, before there is a project. Only the studio sees leads.
export const leads = pgTable(
  "leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    // Who the agreement is with: a person, a couple or a company.
    clientName: text("client_name").notNull(),
    // The person to talk to, when that is not obvious from the client name.
    contactName: text("contact_name"),
    email: text("email"),
    phone: text("phone"),
    siteAddress: text("site_address"),
    // referral, website, instagram, repeat_client or other.
    source: text("source").notNull().default("other"),
    // The kind of proposal they are after: furniture_styling, interiors_finishes or full_interior_design.
    proposalType: text("proposal_type").$type<ProposalType>(),
    rooms: text("rooms").array().notNull().default(sql`'{}'::text[]`),
    // Their rough budget, in cents, including GST.
    budgetCents: integer("budget_cents"),
    notes: text("notes"),
    // new, proposal_drafted, proposal_sent, signed or lost.
    status: text("status").notNull().default("new"),
    lostReason: text("lost_reason"),
    // Filled in once the lead becomes a client and a project.
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    convertedAt: stamp("converted_at"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("leads_studio_idx").on(t.studioId, t.updatedAt), index("leads_status_idx").on(t.studioId, t.status), index("leads_client_idx").on(t.clientId)],
);

// An interior design agreement: the proposal a client signs. It belongs to a lead before there is a project,
// to a project when written for an existing client, or to both once a signed lead has become a project.
export const agreements = pgTable(
  "agreements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    leadId: uuid("lead_id").references(() => leads.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    type: text("type").$type<ProposalType>().notNull(),
    content: jsonb("content").$type<AgreementContent>().notNull(),
    // draft, sent, signed or declined. While sent or signed it cannot be edited.
    status: text("status").notNull().default("draft"),
    // 1 for the first proposal to this lead or project, 2 for the next, and so on.
    version: integer("version").notNull().default(1),
    // The AI's suggested fee and why, shown beside the fee field.
    feeBasis: text("fee_basis"),
    signedAt: stamp("signed_at"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("agreements_lead_idx").on(t.leadId, t.version), index("agreements_project_idx").on(t.projectId, t.version), index("agreements_studio_idx").on(t.studioId, t.updatedAt)],
);

// The studio's details and standard wording for proposals. One row per studio. Until a studio saves this, the
// defaults in lib/proposals/defaults.ts apply.
export const studioProposalSettings = pgTable("studio_proposal_settings", {
  studioId: uuid("studio_id")
    .primaryKey()
    .references(() => studios.id, { onDelete: "cascade" }),
  // Legal name, ABN, address, phone, email, website, contact lines and who signs.
  studio: jsonb("studio").$type<StudioParty>().notNull(),
  hourlyRateCents: integer("hourly_rate_cents").notNull().default(20000),
  revisionRounds: integer("revision_rounds").notNull().default(2),
  expiryDays: integer("expiry_days").notNull().default(14),
  // The fee rules, and under terms the numbers the terms use (payment days, interest rate, notice periods).
  feeRules: jsonb("fee_rules").$type<FeeRules & { terms?: TermValues }>().notNull(),
  projectText: text("project_text").notNull(),
  feeText: text("fee_text").notNull(),
  // The clause library, with a marker for each standard clause the studio removed: { key, removed: true }.
  clauses: jsonb("clauses").$type<(LibraryClause | { key: string; removed: true })[]>().notNull(),
  types: jsonb("types").$type<Record<ProposalType, TypeDefaults>>().notNull(),
  updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: stamp("updated_at").notNull().defaultNow(),
});
