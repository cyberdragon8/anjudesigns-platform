"use server";

import { and, eq, inArray, max, ne } from "drizzle-orm";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { productVariants, rooms, roomSlots, savedViews, scheduleCustomFields, slotComponents, slotLocations } from "@/lib/db/schema";
import { parseMilli } from "@/lib/pricing/components";
import { parseMoney } from "@/lib/pricing/money";
import { assignMissingCodes } from "@/lib/selection/codes";
import { customFieldSchema, fieldKey, splitChoices } from "@/lib/selection/custom-fields";
import { fromRoomQuantities } from "@/lib/selection/locations";
import { fail, ids, invalid, log, missing, projectScope, slotScope } from "@/lib/selection/scope";
import { projectCodes } from "@/lib/selection/server";
import { savedViewSchema, viewConfigSchema } from "@/lib/selection/views";
import { componentSchema, makingCostSchema, roomQuantitiesSchema } from "@/lib/validation/schedule-tools";

// ----- Document codes -----

/** Gives a code to every item on the project that has none, numbered on from the highest in use for each prefix. */
export async function numberItems(projectId: string) {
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
  const s = await costScope(projectId, slotId);
  if (!s || !ids(componentId)) return missing;
  await db.delete(slotComponents).where(and(eq(slotComponents.studioId, s.ctx.studio.id), eq(slotComponents.slotId, slotId), eq(slotComponents.id, componentId)));
  return { ok: true as const };
}

export async function saveMakingCost(projectId: string, slotId: string, input: unknown) {
  const parsed = makingCostSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await costScope(projectId, slotId);
  if (!s) return missing;
  await db.update(roomSlots).set({ makingCostCents: parseMoney(parsed.data.makingCost) }).where(and(eq(roomSlots.studioId, s.ctx.studio.id), eq(roomSlots.projectId, projectId), eq(roomSlots.id, slotId)));
  return { ok: true as const };
}
