import { index, integer, pgEnum, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { projects, rooms } from "./projects";
import { renders } from "./renders";
import { roomSlots } from "./selection";
import { studios } from "./studio";

const studioId = () =>
  uuid("studio_id")
    .notNull()
    .references(() => studios.id, { onDelete: "cascade" });
const stamp = (name: string) => timestamp(name, { withTimezone: true });

// Clients are invited to individual projects. A client sees only the projects listed here.
export const projectMembers = pgTable(
  "project_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    phone: text("phone"),
    invitedBy: text("invited_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [unique("project_members_unique").on(t.projectId, t.userId), index("project_members_user_idx").on(t.userId)],
);

export const presentationStatus = pgEnum("presentation_status", ["draft", "published"]);
// note: text from the designer. moodboard: style summary and images. render: one room render. items: a room's selected products with client prices.
export const sectionKind = pgEnum("section_kind", ["note", "moodboard", "render", "items"]);

export const presentations = pgTable(
  "presentations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    intro: text("intro"),
    status: presentationStatus("status").notNull().default("draft"),
    publishedAt: stamp("published_at"),
    reminderSentAt: stamp("reminder_sent_at"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("presentations_project_idx").on(t.projectId, t.createdAt)],
);

export const presentationSections = pgTable(
  "presentation_sections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    presentationId: uuid("presentation_id")
      .notNull()
      .references(() => presentations.id, { onDelete: "cascade" }),
    kind: sectionKind("kind").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    roomId: uuid("room_id").references(() => rooms.id, { onDelete: "cascade" }),
    renderId: uuid("render_id").references(() => renders.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("presentation_sections_idx").on(t.presentationId, t.sortOrder)],
);

// A link that opens a presentation once, without an account. Only a hash of the token is stored.
export const shareLinks = pgTable(
  "share_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    presentationId: uuid("presentation_id")
      .notNull()
      .references(() => presentations.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    // Who the link was made for. Shown beside their comments and decisions.
    recipient: text("recipient").notNull(),
    expiresAt: stamp("expires_at").notNull(),
    usedAt: stamp("used_at"),
    revokedAt: stamp("revoked_at"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("share_links_presentation_idx").on(t.presentationId)],
);

// The viewing session a one time link is exchanged for. It can open one presentation and nothing else.
export const presentationSessions = pgTable("presentation_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  studioId: studioId(),
  shareLinkId: uuid("share_link_id")
    .notNull()
    .references(() => shareLinks.id, { onDelete: "cascade" }),
  presentationId: uuid("presentation_id")
    .notNull()
    .references(() => presentations.id, { onDelete: "cascade" }),
  sessionHash: text("session_hash").notNull().unique(),
  expiresAt: stamp("expires_at").notNull(),
  createdAt: stamp("created_at").notNull().defaultNow(),
});

export const presentationEvents = pgTable(
  "presentation_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    presentationId: uuid("presentation_id")
      .notNull()
      .references(() => presentations.id, { onDelete: "cascade" }),
    // opened, commented, approved, declined
    kind: text("kind").notNull(),
    viewerName: text("viewer_name").notNull(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    shareLinkId: uuid("share_link_id").references(() => shareLinks.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("presentation_events_idx").on(t.presentationId, t.createdAt)],
);

export const presentationComments = pgTable(
  "presentation_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    presentationId: uuid("presentation_id")
      .notNull()
      .references(() => presentations.id, { onDelete: "cascade" }),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => presentationSections.id, { onDelete: "cascade" }),
    authorName: text("author_name").notNull(),
    // True when written by the studio rather than the client.
    fromStudio: text("from_studio").notNull().default("no"),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    shareLinkId: uuid("share_link_id").references(() => shareLinks.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("presentation_comments_idx").on(t.sectionId, t.createdAt)],
);

export const decisionKind = pgEnum("decision_kind", ["approved", "declined"]);

// A client's decision on a section, or on one item within an items section. Every decision is kept.
// The current decision for a target is the most recent one.
export const presentationDecisions = pgTable(
  "presentation_decisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    presentationId: uuid("presentation_id")
      .notNull()
      .references(() => presentations.id, { onDelete: "cascade" }),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => presentationSections.id, { onDelete: "cascade" }),
    slotId: uuid("slot_id").references(() => roomSlots.id, { onDelete: "cascade" }),
    decision: decisionKind("decision").notNull(),
    note: text("note"),
    decidedByName: text("decided_by_name").notNull(),
    // What the client was shown when they decided, so a later swap or price change can be flagged.
    variantId: uuid("variant_id"),
    productName: text("product_name"),
    clientPriceCents: integer("client_price_cents"),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    shareLinkId: uuid("share_link_id").references(() => shareLinks.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("presentation_decisions_idx").on(t.presentationId, t.createdAt)],
);
