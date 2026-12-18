import { boolean, index, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { productVariants } from "./catalogue";
import { projects, rooms } from "./projects";
import { studios } from "./studio";

// A scheme is one complete way to furnish a room, proposed by AI from the project's inspiration and made only
// of real catalogue products. Each Propose makes a batch of three. The designer chooses one, which is then
// copied into the room's schedule (room_slots and slot_options).

export const schemeStatus = pgEnum("scheme_status", ["proposing", "ready", "failed", "chosen", "set_aside"]);

export type SchemeColour = { hex: string; name: string };

const studioId = () =>
  uuid("studio_id")
    .notNull()
    .references(() => studios.id, { onDelete: "cascade" });

export const roomSchemes = pgTable(
  "room_schemes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    // The schemes proposed together share a batch, so they are shown side by side.
    batchId: uuid("batch_id").notNull(),
    // Which of the batch this is, 0 to 2, so each keeps its place while it is being made.
    position: integer("position").notNull().default(0),
    name: text("name").notNull().default("Proposing"),
    description: text("description"),
    palette: jsonb("palette").$type<SchemeColour[]>().notNull().default([]),
    materials: text("materials").array().notNull().default([]),
    // The AI's description of what the pieces should look like. Used to search the catalogue by look.
    lookFor: text("look_for"),
    // What the designer asked for when proposing or re-picking, such as "warmer timber".
    direction: text("direction"),
    status: schemeStatus("status").notNull().default("proposing"),
    error: text("error"),
    // Where the work is up to while proposing, such as "Choosing the sofa", shown live on the page.
    progress: text("progress"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("room_schemes_room_idx").on(t.studioId, t.roomId, t.createdAt), index("room_schemes_batch_idx").on(t.batchId)],
);

export const schemePieces = pgTable(
  "scheme_pieces",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    schemeId: uuid("scheme_id")
      .notNull()
      .references(() => roomSchemes.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    productType: text("product_type").notNull(),
    quantity: integer("quantity").notNull().default(1),
    // The product chosen for this piece. Empty when nothing in the catalogue suits it.
    variantId: uuid("variant_id").references(() => productVariants.id, { onDelete: "set null" }),
    locked: boolean("locked").notNull().default(false),
    reason: text("reason"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("scheme_pieces_scheme_idx").on(t.schemeId, t.sortOrder)],
);

// The other products the AI shortlisted for a piece, offered as swaps.
export const schemePieceOptions = pgTable(
  "scheme_piece_options",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    pieceId: uuid("piece_id")
      .notNull()
      .references(() => schemePieces.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "cascade" }),
    fitScore: integer("fit_score").notNull().default(50),
    reason: text("reason"),
  },
  (t) => [unique("scheme_piece_options_unique").on(t.pieceId, t.variantId), index("scheme_piece_options_piece_idx").on(t.pieceId)],
);
