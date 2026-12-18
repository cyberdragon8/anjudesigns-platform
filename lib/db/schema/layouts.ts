import { index, integer, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";
import { productVariants } from "./catalogue";
import { floorPlans } from "./plans";
import { rooms } from "./projects";
import { slotOptions } from "./selection";
import { studios } from "./studio";

// A product placed on a floor plan by the designer. Positions are the centre of the piece in plan millimetres,
// and rotation is in whole degrees clockwise. The size always comes from the product, so it is never stored here.
export const planPlacements = pgTable(
  "plan_placements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: uuid("studio_id")
      .notNull()
      .references(() => studios.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => floorPlans.id, { onDelete: "cascade" }),
    roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
    // The selection it came from. Kept when the option is removed, since the product itself is still known.
    slotOptionId: uuid("slot_option_id").references(() => slotOptions.id, { onDelete: "set null" }),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "cascade" }),
    x: integer("x").notNull(),
    y: integer("y").notNull(),
    rotation: integer("rotation").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("plan_placements_plan_idx").on(t.planId)],
);
