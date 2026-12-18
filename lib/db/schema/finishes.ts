import { date, index, integer, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { products, suppliers } from "./catalogue";
import { projects, rooms } from "./projects";
import { studios } from "./studio";

const studioId = () =>
  uuid("studio_id")
    .notNull()
    .references(() => studios.id, { onDelete: "cascade" });
const stamp = (name: string) => timestamp(name, { withTimezone: true });

export const finishKind = pgEnum("finish_kind", ["paint", "tile", "flooring", "fabric", "stone", "timber", "wallpaper", "other"]);
// proposed: shown to the client as the intended finish. approved: agreed and ready to specify.
export const projectFinishStatus = pgEnum("project_finish_status", ["proposed", "approved"]);
export const sampleStatus = pgEnum("sample_status", ["requested", "ordered", "arrived", "returned"]);

// The studio's library of surfaces: paints, tiles, floors, fabrics and the like. Shared by every project.
export const finishes = pgTable(
  "finishes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    kind: finishKind("kind").notNull(),
    name: text("name").notNull(),
    brand: text("brand"),
    // The maker's own code or colour reference, such as a paint colour number.
    code: text("code"),
    // A plain colour for the swatch, as #rrggbb. Used when there is no picture.
    colourHex: text("colour_hex"),
    // An uploaded picture in the private store, or a picture address on the supplier's site.
    imagePathname: text("image_pathname"),
    imageContentType: text("image_content_type"),
    imageUrl: text("image_url"),
    supplierId: uuid("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
    // The sheen or surface, such as matte, satin, honed or brushed.
    finish: text("finish"),
    notes: text("notes"),
    // A short price guide in words, such as "$95 per 4 L" or "$120 per m²".
    priceNote: text("price_note"),
    tags: text("tags").array().notNull().default([]),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("finishes_studio_idx").on(t.studioId, t.kind, t.name)],
);

// A finish used on a project, optionally in one room, with where it goes.
export const projectFinishes = pgTable(
  "project_finishes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    roomId: uuid("room_id").references(() => rooms.id, { onDelete: "cascade" }),
    finishId: uuid("finish_id")
      .notNull()
      .references(() => finishes.id, { onDelete: "cascade" }),
    // Where in the room it goes, such as "Feature wall" or "Floor".
    location: text("location").notNull(),
    status: projectFinishStatus("status").notNull().default("proposed"),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("project_finishes_project_idx").on(t.projectId, t.roomId)],
);

// A physical sample asked for from a supplier: a swatch, tile, board or fabric cutting.
export const sampleRequests = pgTable(
  "sample_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    finishId: uuid("finish_id").references(() => finishes.id, { onDelete: "set null" }),
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    supplierId: uuid("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
    description: text("description").notNull(),
    quantity: integer("quantity").notNull().default(1),
    status: sampleStatus("status").notNull().default("requested"),
    requestedBy: text("requested_by").references(() => users.id, { onDelete: "set null" }),
    requestedAt: stamp("requested_at").notNull().defaultNow(),
    arrivedAt: stamp("arrived_at"),
    // When a borrowed sample has to go back to the supplier. Shown as a reminder once it has arrived.
    dueBackOn: date("due_back_on"),
    notes: text("notes"),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("sample_requests_studio_idx").on(t.studioId, t.status, t.requestedAt)],
);
