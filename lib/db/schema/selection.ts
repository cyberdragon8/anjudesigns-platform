import { boolean, index, integer, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { productVariants } from "./catalogue";
import { projects, rooms } from "./projects";
import { studios } from "./studio";

// A slot is one thing a room needs, such as "Sofa" or "Pendant Light". Options are the products being considered for it.
export const roomSlots = pgTable(
  "room_slots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: uuid("studio_id")
      .notNull()
      .references(() => studios.id, { onDelete: "cascade" }),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // Extra words used when searching the catalogue, for example "3 seater linen".
    searchTerms: text("search_terms"),
    quantity: integer("quantity").notNull().default(1),
    // An exact client price for one of this item, including GST. Overrides the project's pricing when set.
    sellOverrideCents: integer("sell_override_cents"),
    notes: text("notes"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("room_slots_room_idx").on(t.roomId, t.sortOrder)],
);

export const slotOptions = pgTable(
  "slot_options",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: uuid("studio_id")
      .notNull()
      .references(() => studios.id, { onDelete: "cascade" }),
    slotId: uuid("slot_id")
      .notNull()
      .references(() => roomSlots.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "cascade" }),
    // How well the product suits the room's style, 0 to 100.
    fitScore: integer("fit_score").notNull().default(50),
    reason: text("reason"),
    source: text("source").notNull().default("manual"),
    // At most one option per slot is selected. A locked selection is left alone by the optimiser.
    selected: boolean("selected").notNull().default(false),
    locked: boolean("locked").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("slot_options_unique").on(t.slotId, t.variantId), index("slot_options_slot_idx").on(t.slotId)],
);
