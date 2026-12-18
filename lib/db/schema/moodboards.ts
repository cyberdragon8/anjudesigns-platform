import { index, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { projects, rooms } from "./projects";
import { studios } from "./studio";

// One thing placed on an arranged moodboard. Positions and sizes are in board units: the board is always
// 1000 units wide and its height follows the chosen aspect, so a board scales to any screen or page.
// refId points at an inspiration item (inspiration) or a product (product). Swatches and text carry their own content.
export type MoodboardItem = {
  id: string;
  kind: "inspiration" | "product" | "swatch" | "text";
  refId: string | null;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  z: number;
  text?: string;
  colour?: string;
};

// landscape: A3 on its side. portrait: A4 upright. square: equal sides.
export type MoodboardAspect = "landscape" | "portrait" | "square";

// An arranged moodboard for a whole project (roomId null) or one room. At most one board per scope.
export const moodboardLayouts = pgTable(
  "moodboard_layouts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: uuid("studio_id")
      .notNull()
      .references(() => studios.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    roomId: uuid("room_id").references(() => rooms.id, { onDelete: "cascade" }),
    name: text("name").notNull().default("Moodboard"),
    aspect: text("aspect").$type<MoodboardAspect>().notNull().default("landscape"),
    items: jsonb("items").$type<MoodboardItem[]>().notNull().default([]),
    background: text("background").notNull().default("#f6f2ec"),
    updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("moodboard_layouts_scope").on(t.projectId, t.roomId).nullsNotDistinct(), index("moodboard_layouts_project_idx").on(t.projectId)],
);
