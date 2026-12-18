import { date, index, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { products, productVariants, suppliers } from "./catalogue";
import { finishes, sampleRequests } from "./finishes";
import { clients, projects, rooms } from "./projects";
import { roomSlots } from "./selection";
import { siteVisits } from "./site-visits";
import { studios } from "./studio";

// Sourcing helpers: access sizes for Will It Fit, favourites and collections, room templates,
// price and stock alerts, and the library of physical samples.

const studioId = () =>
  uuid("studio_id")
    .notNull()
    .references(() => studios.id, { onDelete: "cascade" });
const stamp = (name: string) => timestamp(name, { withTimezone: true });

// ----- Will It Fit -----

export const accessKind = pgEnum("access_kind", ["door", "hallway", "stair", "lift", "ceiling"]);

// One opening or tight spot a delivery has to get through. With no room it is on the way into the home
// (front door, hallway, stairs, lift). With a room it is that room's own door or ceiling.
export const accessPoints = pgTable(
  "access_points",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    roomId: uuid("room_id").references(() => rooms.id, { onDelete: "cascade" }),
    // The site visit it was measured on, when it was recorded there.
    siteVisitId: uuid("site_visit_id").references(() => siteVisits.id, { onDelete: "set null" }),
    kind: accessKind("kind").notNull(),
    label: text("label").notNull(),
    // Door, hallway, stair and lift door width.
    widthMm: integer("width_mm"),
    // Door and lift door height, hallway and stair headroom, or the ceiling height.
    heightMm: integer("height_mm"),
    // How deep a lift car is, front to back.
    depthMm: integer("depth_mm"),
    // The longest straight line inside a lift car, floor corner to opposite top corner.
    diagonalMm: integer("diagonal_mm"),
    // The depth of the landing where a stair turns. Empty for a straight stair.
    turnMm: integer("turn_mm"),
    notes: text("notes"),
    // Private file store pathnames of photos of the opening.
    photos: jsonb("photos").$type<string[]>().notNull().default([]),
    sortOrder: integer("sort_order").notNull().default(0),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("access_points_project_idx").on(t.studioId, t.projectId, t.roomId)],
);

// ----- Favourites and collections -----

// A product the studio has starred. Shared by the whole studio.
export const productFavourites = pgTable(
  "product_favourites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [unique("product_favourites_unique").on(t.studioId, t.productId)],
);

// A named group of favourites, such as "Go-To Sofas".
export const favouriteCollections = pgTable(
  "favourite_collections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    name: text("name").notNull(),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("favourite_collections_studio_idx").on(t.studioId, t.name)],
);

export const favouriteCollectionProducts = pgTable(
  "favourite_collection_products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    collectionId: uuid("collection_id")
      .notNull()
      .references(() => favouriteCollections.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [unique("favourite_collection_products_unique").on(t.collectionId, t.productId)],
);

// ----- Room templates -----

// A room's items saved under a name, such as "Coastal Master Bedroom", to start another room from.
export const roomTemplates = pgTable(
  "room_templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    name: text("name").notNull(),
    description: text("description"),
    // The kind of room it suits, such as "Bedroom".
    roomType: text("room_type"),
    styleTags: text("style_tags").array().notNull().default([]),
    // "room" when saved from a room's selections, "scheme" when saved from a chosen scheme.
    source: text("source").notNull().default("room"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("room_templates_studio_idx").on(t.studioId, t.name)],
);

export const roomTemplateItems = pgTable(
  "room_template_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    templateId: uuid("template_id")
      .notNull()
      .references(() => roomTemplates.id, { onDelete: "cascade" }),
    // What the room needs, such as "Sofa".
    name: text("name").notNull(),
    searchTerms: text("search_terms"),
    quantity: integer("quantity").notNull().default(1),
    notes: text("notes"),
    // The product chosen for it. Empty when the item had nothing selected, or the product has since been removed.
    variantId: uuid("variant_id").references(() => productVariants.id, { onDelete: "set null" }),
    // The product's name when the template was saved, so it can still be named if the product is removed.
    productName: text("product_name"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("room_template_items_template_idx").on(t.templateId, t.sortOrder)],
);

// ----- Price and stock alerts -----

export const sourcingAlertKind = pgEnum("sourcing_alert_kind", ["price", "discontinued", "out_of_stock"]);
export const sourcingAlertStatus = pgEnum("sourcing_alert_status", ["open", "accepted", "swapped", "dismissed"]);

// Raised when a supplier import changes something about a product that is selected on a project and not yet ordered.
export const sourcingAlerts = pgTable(
  "sourcing_alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    slotId: uuid("slot_id")
      .notNull()
      .references(() => roomSlots.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "cascade" }),
    kind: sourcingAlertKind("kind").notNull(),
    status: sourcingAlertStatus("status").notNull().default("open"),
    // Prices before and after the import, including GST, in cents. Kept so the alert reads the same later.
    oldRetailCents: integer("old_retail_cents"),
    newRetailCents: integer("new_retail_cents"),
    oldTradeCents: integer("old_trade_cents"),
    newTradeCents: integer("new_trade_cents"),
    // The product chosen instead, when the alert was settled by a swap.
    swappedToVariantId: uuid("swapped_to_variant_id").references(() => productVariants.id, { onDelete: "set null" }),
    resolvedBy: text("resolved_by").references(() => users.id, { onDelete: "set null" }),
    resolvedAt: stamp("resolved_at"),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("sourcing_alerts_studio_idx").on(t.studioId, t.status, t.createdAt), index("sourcing_alerts_slot_idx").on(t.slotId, t.variantId, t.kind)],
);

// ----- Sample library -----

export const sampleLocation = pgEnum("sample_location", ["in_studio", "with_client", "with_supplier", "lost"]);

// A physical sample the studio holds: a swatch, tile, board or cutting. Tracks where it is and who has it.
export const librarySamples = pgTable(
  "library_samples",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    // What it is, in the studio's own words. Filled from the finish or product when it is linked to one.
    name: text("name").notNull(),
    // A short code written on the sample itself, such as S-014.
    label: text("label"),
    finishId: uuid("finish_id").references(() => finishes.id, { onDelete: "set null" }),
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    supplierId: uuid("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
    // The request on the Samples board it arrived from, if any.
    requestId: uuid("request_id").references(() => sampleRequests.id, { onDelete: "set null" }),
    location: sampleLocation("location").notNull().default("in_studio"),
    // Who has it while it is with a client.
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    checkedOutAt: stamp("checked_out_at"),
    dueBackOn: date("due_back_on"),
    notes: text("notes"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("library_samples_studio_idx").on(t.studioId, t.location, t.dueBackOn), index("library_samples_project_idx").on(t.projectId)],
);

// Every move of a sample, newest last, so its history can be read back.
export const librarySampleEvents = pgTable(
  "library_sample_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    sampleId: uuid("sample_id")
      .notNull()
      .references(() => librarySamples.id, { onDelete: "cascade" }),
    // added, check_out, check_in, to_supplier, lost or found.
    action: text("action").notNull(),
    location: sampleLocation("location").notNull(),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    dueBackOn: date("due_back_on"),
    note: text("note"),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("library_sample_events_sample_idx").on(t.sampleId, t.createdAt)],
);
