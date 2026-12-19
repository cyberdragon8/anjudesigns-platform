"use server";

import { reindexSoon } from "@/lib/knowledge/sync";
import { and, eq, inArray, isNull, max, ne } from "drizzle-orm";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { products, productVariants, rooms, roomSlots, savedViews, scheduleCustomFields, slotComponents, slotLocations, slotOptions, suppliers } from "@/lib/db/schema";
import { parseMilli } from "@/lib/pricing/components";
import { parseMoney } from "@/lib/pricing/money";
import { assignMissingCodes, nextCode } from "@/lib/selection/codes";
import { customFieldSchema, fieldKey, splitChoices } from "@/lib/selection/custom-fields";
import { emptyMapping, importRequestSchema, matchProduct, MAX_IMPORT_ROWS, readRows, roomsInFile } from "@/lib/selection/import";
import { fromRoomQuantities } from "@/lib/selection/locations";
import { codePrefix, defaultCategory } from "@/lib/selection/schedule-types";
import { fail, ids, invalid, log, missing, projectScope, slotScope } from "@/lib/selection/scope";
import { projectCodes } from "@/lib/selection/server";
import { savedViewSchema, viewConfigSchema } from "@/lib/selection/views";
import { componentSchema, makingCostSchema, roomQuantitiesSchema } from "@/lib/validation/schedule-tools";

// ----- Document codes -----

/** Gives a code to every item on the project that has none, numbered on from the highest in use for each prefix. */
export async function numberItems(projectId: string) {
  reindexSoon({ type: "room", projectId });
  const s = await projectScope(projectId);
  if (!s) return missing;
  const given = assignMissingCodes(await projectCodes(s.ctx.studio.id, projectId));
  for (const item of given) await db.update(roomSlots).set({ docCode: item.docCode }).where(and(eq(roomSlots.studioId, s.ctx.studio.id), eq(roomSlots.projectId, projectId), eq(roomSlots.id, item.id)));
  if (given.length) await log(s.ctx, "schedule.items_numbered", projectId, { count: given.length });
  return { ok: true as const, numbered: given.length };
}

// ----- The studio's own fields -----

export async function saveCustomField(fieldId: string | null, input: unknown) {
  const parsed = customFieldSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const ctx = await requirePermission("projects.manage");
  const data = parsed.data;
  const values = {
    label: data.label,
    kind: data.kind,
    choices: data.kind === "choice" ? splitChoices(data.choices) : [],
    audiences: (["client", "supplier", "trade"] as const).filter((a) => data[a]),
    category: data.category || null,
  };
  if (fieldId) {
    if (!ids(fieldId)) return fail("That field no longer exists.");
    const updated = await db.update(scheduleCustomFields).set(values).where(and(eq(scheduleCustomFields.studioId, ctx.studio.id), eq(scheduleCustomFields.id, fieldId))).returning({ id: scheduleCustomFields.id });
    return updated[0] ? { ok: true as const } : fail("That field no longer exists.");
  }
  const existing = await db.select({ key: scheduleCustomFields.key, label: scheduleCustomFields.label, archivedAt: scheduleCustomFields.archivedAt }).from(scheduleCustomFields).where(eq(scheduleCustomFields.studioId, ctx.studio.id));
  if (existing.some((f) => !f.archivedAt && f.label.trim().toLowerCase() === data.label.toLowerCase())) return { ok: false as const, fieldErrors: { label: ["A field with this name already exists"] } as Record<string, string[] | undefined> };
  if (existing.filter((f) => !f.archivedAt).length >= 40) return fail("A studio can have up to 40 fields. Remove one you no longer use first.");
  const [{ last }] = await db.select({ last: max(scheduleCustomFields.sortOrder) }).from(scheduleCustomFields).where(eq(scheduleCustomFields.studioId, ctx.studio.id));
  await db.insert(scheduleCustomFields).values({ studioId: ctx.studio.id, key: fieldKey(data.label, existing.map((f) => f.key)), sortOrder: (last ?? -1) + 1, ...values });
  return { ok: true as const };
}

/** Takes a field out of use. Values already typed on items are kept, in case the field is wanted again. */
export async function removeCustomField(fieldId: string) {
  const ctx = await requirePermission("projects.manage");
  if (!ids(fieldId)) return fail("That field no longer exists.");
  await db.update(scheduleCustomFields).set({ archivedAt: new Date() }).where(and(eq(scheduleCustomFields.studioId, ctx.studio.id), eq(scheduleCustomFields.id, fieldId)));
  return { ok: true as const };
}

// ----- Saved views -----

export async function saveView(projectId: string, viewId: string | null, input: unknown, config: unknown) {
  const parsed = savedViewSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const shape = viewConfigSchema.safeParse(config);
  if (!shape.success) return fail("That view could not be saved. Reload the page and try again.");
  const s = await projectScope(projectId);
  if (!s) return missing;
  const { studio, user } = s.ctx;
  const data = parsed.data;
  const mine = and(eq(savedViews.studioId, studio.id), eq(savedViews.projectId, projectId));

  let id = viewId;
  if (viewId) {
    if (!ids(viewId)) return fail("That view no longer exists.");
    const [row] = await db.select({ ownerId: savedViews.ownerId, scope: savedViews.scope }).from(savedViews).where(and(mine, eq(savedViews.id, viewId))).limit(1);
    // A person's own view is theirs alone. A team view can be changed by anyone who runs the project.
    if (!row || (row.scope !== "team" && row.ownerId !== user.id)) return fail("That view no longer exists.");
    await db.update(savedViews).set({ name: data.name, scope: data.scope, config: shape.data, isDefault: data.isDefault, updatedAt: new Date() }).where(and(mine, eq(savedViews.id, viewId)));
  } else {
    const [created] = await db.insert(savedViews).values({ studioId: studio.id, projectId, ownerId: user.id, name: data.name, scope: data.scope, config: shape.data, isDefault: data.isDefault }).returning({ id: savedViews.id });
    id = created.id;
  }
  // One default each: the team has one, and each person has one of their own.
  if (data.isDefault && id) {
    const others = data.scope === "team" ? and(mine, eq(savedViews.scope, "team"), ne(savedViews.id, id)) : and(mine, eq(savedViews.scope, "personal"), eq(savedViews.ownerId, user.id), ne(savedViews.id, id));
    await db.update(savedViews).set({ isDefault: false }).where(others);
  }
  return { ok: true as const, id: id! };
}

export async function deleteView(projectId: string, viewId: string) {
  const s = await projectScope(projectId);
  if (!s || !ids(viewId)) return missing;
  const where = and(eq(savedViews.studioId, s.ctx.studio.id), eq(savedViews.projectId, projectId), eq(savedViews.id, viewId));
  const [row] = await db.select({ ownerId: savedViews.ownerId, scope: savedViews.scope }).from(savedViews).where(where).limit(1);
  if (!row || (row.scope !== "team" && row.ownerId !== s.ctx.user.id)) return fail("That view no longer exists.");
  await db.delete(savedViews).where(where);
  return { ok: true as const };
}

// ----- One item in several rooms -----

/** Saves how many of an item are in each room. The item's quantity becomes the total, so orders and budgets count it once. */
export async function saveRoomQuantities(projectId: string, slotId: string, input: unknown) {
  reindexSoon({ type: "room", projectId });
  const parsed = roomQuantitiesSchema.safeParse(input);
  if (!parsed.success) return fail("Enter a whole number from 0 to 200 for each room");
  const s = await slotScope(projectId, slotId);
  if (!s) return missing;
  const studioId = s.ctx.studio.id;
  const result = fromRoomQuantities(s.slot.roomId, parsed.data);
  if (!result.ok) return fail(result.error);
  const roomIds = result.placements.map((p) => p.roomId);
  if (roomIds.length) {
    const found = await db.select({ id: rooms.id }).from(rooms).where(and(eq(rooms.studioId, studioId), eq(rooms.projectId, projectId), inArray(rooms.id, roomIds)));
    if (found.length !== roomIds.length) return fail("One of those rooms is no longer on the project.");
  }
  await db.delete(slotLocations).where(and(eq(slotLocations.studioId, studioId), eq(slotLocations.slotId, slotId)));
  if (result.placements.length) await db.insert(slotLocations).values(result.placements.map((p) => ({ studioId, projectId, slotId, roomId: p.roomId, quantity: p.quantity })));
  await db.update(roomSlots).set({ quantity: result.total }).where(and(eq(roomSlots.studioId, studioId), eq(roomSlots.projectId, projectId), eq(roomSlots.id, slotId)));
  await log(s.ctx, "schedule.quantity_changed", projectId, { slot: s.slot.name, from: s.slot.quantity, to: result.total, rooms: result.placements.length + 1 });
  return { ok: true as const, total: result.total };
}

// ----- Components of a finished item -----

async function costScope(projectId: string, slotId: string) {
  const s = await slotScope(projectId, slotId);
  // Components carry trade costs, so they are for people who may see costs.
  if (!s || !can({ platformRole: s.ctx.user.platformRole, role: s.ctx.role }, "projects.view_costs")) return null;
  return s;
}

export async function saveComponent(projectId: string, slotId: string, componentId: string | null, input: unknown) {
  reindexSoon({ type: "room", projectId });
  const parsed = componentSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await costScope(projectId, slotId);
  if (!s) return missing;
  const studioId = s.ctx.studio.id;
  const data = parsed.data;
  if (data.variantId) {
    const [variant] = await db.select({ id: productVariants.id }).from(productVariants).where(and(eq(productVariants.studioId, studioId), eq(productVariants.id, data.variantId))).limit(1);
    if (!variant) return { ok: false as const, fieldErrors: { variantId: ["That product is no longer in the catalogue"] } as Record<string, string[] | undefined> };
  }
  const values = { name: data.name, kind: data.kind, quantityMilli: parseMilli(data.quantity)!, unit: data.unit, unitCostCents: parseMoney(data.unitCost), variantId: data.variantId || null };
  if (componentId) {
    if (!ids(componentId)) return missing;
    const updated = await db.update(slotComponents).set(values).where(and(eq(slotComponents.studioId, studioId), eq(slotComponents.slotId, slotId), eq(slotComponents.id, componentId))).returning({ id: slotComponents.id });
    return updated[0] ? { ok: true as const } : missing;
  }
  const [{ last }] = await db.select({ last: max(slotComponents.sortOrder) }).from(slotComponents).where(and(eq(slotComponents.studioId, studioId), eq(slotComponents.slotId, slotId)));
  if ((last ?? -1) >= 39) return fail("An item can have up to 40 components.");
  await db.insert(slotComponents).values({ studioId, projectId, slotId, sortOrder: (last ?? -1) + 1, ...values });
  await log(s.ctx, "schedule.component_added", projectId, { slot: s.slot.name, name: data.name });
  return { ok: true as const };
}

export async function removeComponent(projectId: string, slotId: string, componentId: string) {
  reindexSoon({ type: "room", projectId });
  const s = await costScope(projectId, slotId);
  if (!s || !ids(componentId)) return missing;
  await db.delete(slotComponents).where(and(eq(slotComponents.studioId, s.ctx.studio.id), eq(slotComponents.slotId, slotId), eq(slotComponents.id, componentId)));
  return { ok: true as const };
}

export async function saveMakingCost(projectId: string, slotId: string, input: unknown) {
  reindexSoon({ type: "room", projectId });
  const parsed = makingCostSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await costScope(projectId, slotId);
  if (!s) return missing;
  await db.update(roomSlots).set({ makingCostCents: parseMoney(parsed.data.makingCost) }).where(and(eq(roomSlots.studioId, s.ctx.studio.id), eq(roomSlots.projectId, projectId), eq(roomSlots.id, slotId)));
  return { ok: true as const };
}

// ----- Import from a spreadsheet -----

/**
 * Imports a schedule read from a spreadsheet. The rows are read again here with the same rules the preview used, so
 * what is saved is what was shown. Rows that cannot be imported are skipped, new rooms are made only when asked for,
 * and products are matched to the catalogue by supplier code or name when that is switched on.
 */
export async function importSchedule(projectId: string, input: unknown) {
  reindexSoon({ type: "room", projectId });
  const parsed = importRequestSchema.safeParse(input);
  if (!parsed.success) return fail("That import could not be read. Start again from the file.");
  const s = await projectScope(projectId);
  if (!s) return missing;
  const studioId = s.ctx.studio.id;
  const data = parsed.data;
  const mapping = { ...emptyMapping(), ...data.mapping };
  if (mapping.item == null) return fail("Choose which column holds the item.");

  const existingRooms = await db.select({ id: rooms.id, name: rooms.name, sortOrder: rooms.sortOrder }).from(rooms).where(and(eq(rooms.studioId, studioId), eq(rooms.projectId, projectId)));
  const read = readRows(data.rows, mapping, { headerRow: data.headerRow, defaultRoom: data.defaultRoom, defaultType: data.defaultType });
  const rows = read.filter((r) => r.errors.length === 0);
  if (rows.length > MAX_IMPORT_ROWS) return fail(`A file can bring in up to ${MAX_IMPORT_ROWS.toLocaleString("en-AU")} items at once. Split it and import each part.`);

  // Rooms: ones already on the project are used as they are. New ones are made only if they were ticked.
  const wanted = new Set(data.createRooms.map((n) => n.trim().toLowerCase()));
  const roomIds = new Map<string, string>();
  let nextOrder = existingRooms.reduce((n, r) => Math.max(n, r.sortOrder), -1) + 1;
  let roomsCreated = 0;
  for (const found of roomsInFile(rows, existingRooms)) {
    const key = found.name.trim().toLowerCase();
    if (found.existingId) roomIds.set(key, found.existingId);
    else if (wanted.has(key)) {
      const [created] = await db.insert(rooms).values({ studioId, projectId, name: found.name, sortOrder: nextOrder++ }).returning({ id: rooms.id });
      roomIds.set(key, created.id);
      roomsCreated += 1;
    }
  }
  const ready = rows.filter((r) => roomIds.has(r.room.trim().toLowerCase()));
  if (!ready.length) return fail("None of the rows can be imported. Tick the rooms to create, or check the column choices.");

  const codes = await projectCodes(studioId, projectId);
  const used = codes.map((c) => c.docCode);
  const catalogue = data.matchProducts ? await catalogueEntries(studioId) : [];
  const lastOrder = new Map<string, number>();
  for (const roomId of new Set(roomIds.values())) {
    const [{ last }] = await db.select({ last: max(roomSlots.sortOrder) }).from(roomSlots).where(and(eq(roomSlots.studioId, studioId), eq(roomSlots.roomId, roomId)));
    lastOrder.set(roomId, last ?? -1);
  }

  let matched = 0;
  const values = ready.map((row) => {
    const roomId = roomIds.get(row.room.trim().toLowerCase())!;
    const order = lastOrder.get(roomId)! + 1;
    lastOrder.set(roomId, order);
    const category = row.category ?? defaultCategory[row.scheduleType];
    // A code from the file is kept. A row without one takes the next for its prefix.
    const docCode = row.code ?? nextCode(codePrefix({ scheduleType: row.scheduleType, category }), used);
    used.push(docCode);
    const product = [row.product, row.supplier].filter(Boolean).join(", ");
    return {
      row,
      slot: { studioId, projectId, roomId, name: row.item, quantity: row.quantity, sortOrder: order, scheduleType: row.scheduleType, category, docCode, revision: row.revision, sellOverrideCents: row.clientPriceCents, searchTerms: row.product ? row.product.slice(0, 120) : null, notes: [row.notes, product && !data.matchProducts ? `Specified: ${product}` : ""].filter(Boolean).join(". ").slice(0, 500) || null },
    };
  });
  // A client price in the file is a pricing decision, so it is only kept for people who may see costs.
  const mayPrice = can({ platformRole: s.ctx.user.platformRole, role: s.ctx.role }, "projects.view_costs");
  for (let i = 0; i < values.length; i += 100) {
    const batch = values.slice(i, i + 100);
    const created = await db.insert(roomSlots).values(batch.map((v) => (mayPrice ? v.slot : { ...v.slot, sellOverrideCents: null }))).returning({ id: roomSlots.id });
    const options = batch.flatMap((v, j) => {
      const match = data.matchProducts ? matchProduct(v.row, catalogue) : null;
      if (!match) return [];
      matched += 1;
      return [{ studioId, slotId: created[j].id, variantId: match.variantId, fitScore: 85, source: "import", reason: match.by === "sku" ? "Matched on supplier code from the imported schedule." : "Matched on product name from the imported schedule.", selected: data.selectMatched }];
    });
    if (options.length) await db.insert(slotOptions).values(options).onConflictDoNothing();
  }
  await log(s.ctx, "schedule.imported", projectId, { count: values.length, rooms: roomsCreated, matched });
  return { ok: true as const, imported: values.length, roomsCreated, matched, skipped: read.length - values.length };
}

// Current products with a price, for matching imported rows by supplier code or name.
async function catalogueEntries(studioId: string) {
  return db
    .select({ variantId: productVariants.id, sku: productVariants.sku, name: products.name, supplier: suppliers.name })
    .from(productVariants)
    .innerJoin(products, eq(productVariants.productId, products.id))
    .innerJoin(suppliers, eq(products.supplierId, suppliers.id))
    .where(and(eq(productVariants.studioId, studioId), isNull(products.discontinuedAt), eq(suppliers.active, true)))
    .limit(20000);
}
