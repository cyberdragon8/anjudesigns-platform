"use server";

import { and, asc, desc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { addOption, saveSlot } from "@/app/(app)/projects/selection-actions";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { productTypeName } from "@/lib/catalogue/product-types";
import { catalogueSuggestionData, getProduct, listRules } from "@/lib/catalogue/queries";
import { buildCatalogueSuggestions } from "@/lib/catalogue/suggestions";
import type { Suggestion } from "@/lib/search/suggest";
import { productImageSrc } from "@/lib/catalogue/upsert";
import { db } from "@/lib/db";
import { projects, rooms, roomSlots } from "@/lib/db/schema";
import { formatMoney, formatPercent } from "@/lib/pricing/money";
import { marginAtRetail, tradeCost } from "@/lib/pricing/trade";

const uuid = z.uuid();
const fail = (formError: string) => ({ ok: false as const, formError });

export type QuickView = {
  id: string;
  name: string;
  detail: string;
  image: string | null;
  description: string | null;
  look: string | null;
  facts: { label: string; value: string }[];
  url: string | null;
  discontinued: boolean;
  variants: { id: string; name: string; sku: string | null; available: boolean; retail: string; cost: string | null; margin: string | null }[];
};

// What the quick view slide-over shows. Trade cost and margin are only included for people allowed to see costs.
export async function getQuickView(productId: string) {
  const ctx = await requirePermission("suppliers.manage");
  const found = uuid.safeParse(productId).success ? await getProduct(ctx.studio.id, productId) : null;
  if (!found) return fail("That product is no longer in the catalogue.");
  const { product, supplier, variants } = found;
  const showCosts = can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.view_costs");
  const rules = showCosts ? await listRules(ctx.studio.id, supplier.id) : [];
  const mm = (value: number | null, word: string) => (value ? `${value.toLocaleString("en-AU")} mm ${word}` : null);
  const size = [mm(product.widthMm, "wide"), mm(product.depthMm, "deep"), mm(product.heightMm, "high")].filter(Boolean).join(", ");
  const view: QuickView = {
    id: product.id,
    name: product.name,
    detail: [supplier.name, product.brand, product.productType ? productTypeName(product.productType) : product.category].filter(Boolean).join(", "),
    image: productImageSrc(product) ?? null,
    description: product.description,
    look: product.lookDescription,
    facts: [
      size ? { label: "Size", value: size } : null,
      product.colour ? { label: "Colour", value: product.colour } : null,
      product.materials ? { label: "Materials", value: product.materials } : null,
      product.styleTags?.length ? { label: "Style", value: product.styleTags.join(", ") } : null,
    ].filter((f): f is { label: string; value: string } => f !== null),
    url: product.url,
    discontinued: Boolean(product.discontinuedAt),
    variants: variants.map((v) => {
      const cost = showCosts ? tradeCost({ retailCents: v.retailCents, tradeCents: v.tradeCents, brand: product.brand, category: product.category, supplierDiscountBps: supplier.defaultDiscountBps, rules }) : null;
      const margin = cost ? marginAtRetail(v.retailCents, cost.costCents) : null;
      return {
        id: v.id,
        name: v.name,
        sku: v.sku,
        available: v.available,
        retail: v.retailCents == null ? "No price yet" : formatMoney(v.retailCents),
        cost: cost?.costCents != null ? formatMoney(cost.costCents) : null,
        margin: margin ? `${formatMoney(margin.marginCents)} (${formatPercent(margin.marginBps)})` : null,
      };
    }),
  };
  return { ok: true as const, product: view };
}

// Suggestions for the catalogue's search box as you type: product types with counts, suppliers, brands, colours,
// materials and up to five products by name. With only, just colours or just materials, for those filter fields.
export async function catalogueSuggestions(input: unknown, only?: unknown): Promise<Suggestion[]> {
  const ctx = await requirePermission("suppliers.manage");
  if (typeof input !== "string") return [];
  const query = input.replace(/\s+/g, " ").trim().slice(0, 60);
  if (query.length < 2) return [];
  const kind = only === "colour" || only === "material" ? only : undefined;
  const data = await catalogueSuggestionData(ctx.studio.id, query, kind);
  const all = buildCatalogueSuggestions({ ...data, products: data.products.map((p) => ({ ...p, image: productImageSrc(p) ?? null, price: p.price == null ? null : Number(p.price) })) }, query);
  return kind ? all.filter((s) => s.id.startsWith(`${kind}:`)).map((s) => ({ ...s, group: undefined })) : all;
}

// Projects to add a product to, most recently worked on first.
export async function listAddTargets() {
  const ctx = await requirePermission("projects.manage");
  const rows = await db
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(and(eq(projects.studioId, ctx.studio.id), ne(projects.stage, "complete")))
    .orderBy(desc(projects.updatedAt))
    .limit(100);
  return { ok: true as const, projects: rows };
}

// The rooms of a project with the items each already needs.
export async function listProjectRooms(projectId: string) {
  const ctx = await requirePermission("projects.manage");
  if (!uuid.safeParse(projectId).success) return fail("That project no longer exists.");
  const roomRows = await db
    .select({ id: rooms.id, name: rooms.name })
    .from(rooms)
    .where(and(eq(rooms.studioId, ctx.studio.id), eq(rooms.projectId, projectId)))
    .orderBy(asc(rooms.sortOrder), asc(rooms.createdAt));
  const slots = roomRows.length
    ? await db
        .select({ id: roomSlots.id, roomId: roomSlots.roomId, name: roomSlots.name })
        .from(roomSlots)
        .where(and(eq(roomSlots.studioId, ctx.studio.id), eq(roomSlots.projectId, projectId)))
        .orderBy(asc(roomSlots.sortOrder), asc(roomSlots.createdAt))
    : [];
  return { ok: true as const, rooms: roomRows.map((r) => ({ ...r, slots: slots.filter((s) => s.roomId === r.id).map(({ id, name }) => ({ id, name })) })) };
}

const addToRoomSchema = z
  .object({
    projectId: z.uuid("Choose a project"),
    roomId: z.uuid("Choose a room"),
    variantId: z.uuid("Choose an option"),
    slotId: z.union([z.uuid(), z.literal("")]),
    newItemName: z.string().trim().max(80, "Keep the name under 80 characters"),
  })
  .refine((v) => v.slotId || v.newItemName.length >= 2, { path: ["newItemName"], message: "Enter what is needed, like Armchair" });

// Adds a product option to an item in a room, making the item first when it is new. The same steps as
// adding an option by hand on the Selections page, so it shows there as an option to consider.
export async function addToRoom(input: unknown) {
  const parsed = addToRoomSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined> };
  const { projectId, roomId, variantId, newItemName } = parsed.data;
  let slotId = parsed.data.slotId;
  if (!slotId) {
    const created = await saveSlot(projectId, roomId, null, { name: newItemName, searchTerms: "", quantity: "1", notes: "", clientPrice: "" });
    // A new item has no client price yet, so the margin check never stops it.
    if (!created.ok && "marginWarning" in created) return fail("The item could not be added. Try again.");
    if (!created.ok) return "fieldErrors" in created ? { ok: false as const, fieldErrors: { newItemName: created.fieldErrors.name } } : created;
    if (!("id" in created) || !created.id) return fail("The item could not be added. Try again.");
    slotId = created.id;
  } else {
    // The item must belong to the chosen room.
    const ctx = await requirePermission("projects.manage");
    const [slot] = await db
      .select({ id: roomSlots.id })
      .from(roomSlots)
      .where(and(eq(roomSlots.studioId, ctx.studio.id), eq(roomSlots.projectId, projectId), eq(roomSlots.roomId, roomId), eq(roomSlots.id, slotId)))
      .limit(1);
    if (!slot) return fail("That item is no longer in this room.");
  }
  const added = await addOption(projectId, slotId, variantId);
  if (!added.ok) return added;
  return { ok: true as const, slotId };
}
