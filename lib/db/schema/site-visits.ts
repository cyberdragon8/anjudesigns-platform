import { index, integer, jsonb, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { inspirationItems } from "./inspiration";
import { projects, rooms } from "./projects";
import { studios } from "./studio";

// capturing: the designer is on site adding items. processing: AI is reading the visit.
// ready: a draft is waiting for review. applied: the draft was applied to the project. failed: AI could not read it.
export const siteVisitStatus = pgEnum("site_visit_status", ["capturing", "processing", "ready", "applied", "failed"]);
export const siteVisitItemKind = pgEnum("site_visit_item_kind", ["photo", "voice", "note", "measurement"]);

export type SiteVisitMeasurement = { label: string; valueMm: number };

export const siteVisits = pgTable(
  "site_visits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: uuid("studio_id")
      .notNull()
      .references(() => studios.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    startedBy: text("started_by").references(() => users.id, { onDelete: "set null" }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    title: text("title").notNull(),
    // A short AI summary of the visit, editable on review.
    summary: text("summary"),
    status: siteVisitStatus("status").notNull().default("capturing"),
    // The AI draft waiting for review (see lib/ai/site-visit.ts). Never applied to the project without review.
    draft: jsonb("draft"),
    error: text("error"),
  },
  (t) => [index("site_visits_project_idx").on(t.projectId, t.startedAt)],
);

export const siteVisitItems = pgTable(
  "site_visit_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    visitId: uuid("visit_id")
      .notNull()
      .references(() => siteVisits.id, { onDelete: "cascade" }),
    studioId: uuid("studio_id")
      .notNull()
      .references(() => studios.id, { onDelete: "cascade" }),
    kind: siteVisitItemKind("kind").notNull(),
    // Tagged to an existing room, or to a room named on site that does not exist yet.
    roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
    roomName: text("room_name"),
    // Private file store pathname for photos and voice notes.
    blobPathname: text("blob_pathname"),
    contentType: text("content_type"),
    sizeBytes: integer("size_bytes"),
    // The note, or the voice note's transcript once transcribed.
    text: text("text"),
    measurement: jsonb("measurement").$type<SiteVisitMeasurement>(),
    // Set when a photo was copied to the project's Inspiration as an existing room photo.
    inspirationItemId: uuid("inspiration_item_id").references(() => inspirationItems.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    transcribedAt: timestamp("transcribed_at", { withTimezone: true }),
  },
  (t) => [index("site_visit_items_visit_idx").on(t.visitId, t.createdAt)],
);
