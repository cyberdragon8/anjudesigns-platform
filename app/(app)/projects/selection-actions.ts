"use server";

import { and, eq, max } from "drizzle-orm";
import { z } from "zod";
import { embedText } from "@/lib/ai/embed";
import { rankProducts } from "@/lib/ai/rank-products";
import { suggestSlots } from "@/lib/ai/suggest-slots";
import { can } from "@/lib/auth/permissions";
import { requirePermission, type StudioContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { productVariants, roomSlots, slotOptions, styleProfiles } from "@/lib/db/schema";
import { formatDimensions } from "@/lib/format";
import { optimise, type OptRoom } from "@/lib/pricing/optimise";
import { getProject, getRoom } from "@/lib/projects/queries";
import { parseMoney } from "@/lib/pricing/money";
import { againstBudget } from "@/lib/selection/figures";
import { findCandidates, getSlot, loadSchedule, type ScheduleOption } from "@/lib/selection/queries";
import { buyable } from "@/lib/renders/readiness";
import { catalogueSearchSchema, minFitSchema, slotSchema, suggestedSlotsSchema } from "@/lib/validation/selection";
import { blank } from "@/lib/validation/projects";

const invalid = (error: z.ZodError) => ({ ok: false as const, fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[] | undefined> });
const fail = (formError: string) => ({ ok: false as const, formError });
const missing = fail("That project, room or item no longer exists.");
const uuid = z.uuid();
const ids = (...values: string[]) => values.every((v) => uuid.safeParse(v).success);
const log = (ctx: StudioContext, action: string, projectId: string, meta?: Record<string, unknown>) => audit({ studioId: ctx.studio.id, userId: ctx.user.id, action, targetType: "project", targetId: projectId, meta });

async function projectScope(projectId: string) {
  const ctx = await requirePermission("projects.manage");
  const found = ids(projectId) ? await getProject(ctx.studio.id, projectId) : null;
  return found ? { ctx, project: found.project } : null;
}

async function slotScope(projectId: string, slotId: string) {
  const s = await projectScope(projectId);
  const found = s && ids(slotId) ? await getSlot(s.ctx.studio.id, projectId, slotId) : null;
  return s && found ? { ...s, slot: found.slot, room: found.room } : null;
}

// ----- Items a room needs -----

export async function saveSlot(projectId: string, roomId: string, slotId: string | null, input: unknown) {
  const parsed = slotSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await projectScope(projectId);
  if (!s || !ids(roomId) || !(await getRoom(s.ctx.studio.id, projectId, roomId))) return missing;
  // Setting an exact client price is a pricing decision, so it needs the right to see costs.
  const mayPrice = can({ platformRole: s.ctx.user.platformRole, role: s.ctx.role }, "projects.view_costs");
  const values = { name: parsed.data.name, searchTerms: blank(parsed.data.searchTerms), quantity: Number(parsed.data.quantity), notes: blank(parsed.data.notes), ...(mayPrice ? { sellOverrideCents: parseMoney(parsed.data.clientPrice) } : {}) };
  if (slotId) {
    if (!ids(slotId)) return missing;
    const updated = await db
      .update(roomSlots)
      .set(values)
      .where(and(eq(roomSlots.studioId, s.ctx.studio.id), eq(roomSlots.projectId, projectId), eq(roomSlots.id, slotId)))
      .returning({ id: roomSlots.id });
    return updated[0] ? { ok: true as const } : missing;
  }
  const [{ last }] = await db.select({ last: max(roomSlots.sortOrder) }).from(roomSlots).where(and(eq(roomSlots.studioId, s.ctx.studio.id), eq(roomSlots.roomId, roomId)));
  await db.insert(roomSlots).values({ studioId: s.ctx.studio.id, projectId, roomId, sortOrder: (last ?? -1) + 1, ...values });
  await log(s.ctx, "schedule.item_added", projectId, { name: values.name });
  return { ok: true as const };
}

export async function deleteSlot(projectId: string, slotId: string) {
  const s = await slotScope(projectId, slotId);
  if (!s) return missing;
  await db.delete(roomSlots).where(and(eq(roomSlots.studioId, s.ctx.studio.id), eq(roomSlots.id, slotId)));
  await log(s.ctx, "schedule.item_removed", projectId, { name: s.slot.name });
  return { ok: true as const };
}

async function profileFor(ctx: StudioContext, projectId: string, roomId: string) {
  const rows = await db
    .select({ roomId: styleProfiles.roomId, content: styleProfiles.content, embedding: styleProfiles.embedding })
    .from(styleProfiles)
    .where(and(eq(styleProfiles.studioId, ctx.studio.id), eq(styleProfiles.projectId, projectId)));
  // The room's own profile if it has one, otherwise the project's.
  return rows.find((r) => r.roomId === roomId) ?? rows.find((r) => r.roomId === null) ?? null;
}

// Returns ideas for the designer to tick. Nothing is added here.
export async function suggestRoomSlots(projectId: string, roomId: string) {
  const s = await projectScope(projectId);
  const room = s && ids(roomId) ? await getRoom(s.ctx.studio.id, projectId, roomId) : null;
  if (!s || !room) return missing;
  const existing = await db.select({ name: roomSlots.name }).from(roomSlots).where(and(eq(roomSlots.studioId, s.ctx.studio.id), eq(roomSlots.roomId, roomId)));
  const profile = await profileFor(s.ctx, projectId, roomId);
  try {
    const suggestions = await suggestSlots({
      roomName: room.name,
      roomType: room.type,
      dimensions: formatDimensions(room.lengthMm, room.widthMm, room.heightMm),
      brief: s.project.brief,
      scope: s.project.scope,
      constraints: s.project.constraints,
      style: profile?.content.summary ?? null,
      existing: existing.map((e) => e.name),
    });
    return { ok: true as const, suggestions };
  } catch (error) {
    console.error("Slot suggestion failed", error);
    return fail("Suggestions could not be made just now. Try again in a moment.");
  }
}

export async function addSuggestedSlots(projectId: string, roomId: string, input: unknown) {
  const parsed = suggestedSlotsSchema.safeParse(input);
  if (!parsed.success) return fail("Tick at least one item to add.");
  const s = await projectScope(projectId);
  if (!s || !ids(roomId) || !(await getRoom(s.ctx.studio.id, projectId, roomId))) return missing;
  const [{ last }] = await db.select({ last: max(roomSlots.sortOrder) }).from(roomSlots).where(and(eq(roomSlots.studioId, s.ctx.studio.id), eq(roomSlots.roomId, roomId)));
  await db.insert(roomSlots).values(parsed.data.map((item, i) => ({ studioId: s.ctx.studio.id, projectId, roomId, name: item.name, quantity: item.quantity, searchTerms: blank(item.searchTerms), sortOrder: (last ?? -1) + 1 + i })));
  await log(s.ctx, "schedule.items_added", projectId, { count: parsed.data.length });
  return { ok: true as const, added: parsed.data.length };
}

// ----- Product options for an item -----

const words = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

type FindContext = { ctx: StudioContext; project: { brief: string | null }; room: { id: string; name: string; lengthMm: number | null; widthMm: number | null; heightMm: number | null }; slot: { id: string; name: string; searchTerms: string | null; quantity: number; notes: string | null } };

// Searches the catalogue for products that suit the item and the room's style, and saves them as options to consider.
async function findOptionsFor({ ctx, project, room, slot }: FindContext, profile: Awaited<ReturnType<typeof profileFor>>) {
  const embedding = profile?.embedding ?? (await embedText([slot.name, slot.searchTerms, project.brief].filter(Boolean).join(". ")));
  const longestWall = Math.max(room.lengthMm ?? 0, room.widthMm ?? 0) || null;
  // Match on the item's name first, so "Sofa" finds sofas rather than everything made of linen.
  // The search words are the fallback for when the name finds nothing.
  const search = (list: string[]) => findCandidates(ctx.studio.id, { words: list, embedding, maxSizeMm: longestWall, limit: 24 });
  let candidates = await search(words(slot.name));
  if (!candidates.length && slot.searchTerms) candidates = await search(words(slot.searchTerms));
  if (!candidates.length) return { added: 0, message: `Nothing in the catalogue matches "${slot.name}". Try different search words on the item, or add products from more suppliers.` };

  const picks = await rankProducts({ item: slot.name, quantity: slot.quantity, roomName: room.name, roomSize: formatDimensions(room.lengthMm, room.widthMm, room.heightMm), notes: slot.notes, profile: profile?.content ?? null, brief: project.brief, candidates });
  if (!picks.length) return { added: 0, message: `The catalogue has products matching those words, but none are a good "${slot.name}" for this room. Try different search words.` };

  for (const pick of picks) {
    await db
      .insert(slotOptions)
      .values({ studioId: ctx.studio.id, slotId: slot.id, variantId: pick.variantId, fitScore: pick.fitScore, reason: pick.reason, source: "ai" })
      .onConflictDoUpdate({ target: [slotOptions.slotId, slotOptions.variantId], set: { fitScore: pick.fitScore, reason: pick.reason } });
  }
  return { added: picks.length, message: null };
}

// Nothing is selected for the designer.
export async function findOptions(projectId: string, slotId: string) {
  const s = await slotScope(projectId, slotId);
  if (!s) return missing;
  const profile = await profileFor(s.ctx, projectId, s.room.id);
  try {
    const found = await findOptionsFor(s, profile);
    if (found.added) await log(s.ctx, "schedule.options_found", projectId, { slot: s.slot.name, count: found.added, usedProfile: Boolean(profile) });
    return { ok: true as const, added: found.added, message: found.message ?? (profile ? null : "No style profile is saved yet, so these were matched on the brief alone. Save a style profile for better matches.") };
  } catch (error) {
    console.error("Finding options failed", error);
    return fail("Options could not be found just now. Try again in a moment.");
  }
}

// Gives every item in a room that has no buyable product the best match from the catalogue, so the room can be rendered
// with real products. Items the designer already chose are left alone. The designer can change any pick afterwards.
export async function fillRoomFromCatalogue(projectId: string, roomId: string) {
  const s = await projectScope(projectId);
  const room = s && ids(roomId) ? await getRoom(s.ctx.studio.id, projectId, roomId) : null;
  if (!s || !room) return missing;
  const schedule = await loadSchedule(s.ctx.studio.id, projectId);
  const slots = schedule.rooms.find((r) => r.id === roomId)?.slots ?? [];
  const usable = (o: ScheduleOption) => buyable(o) && o.figures.sellCents != null;
  const open = slots.filter((slot) => !slot.options.some((o) => o.selected && buyable(o)));
  if (!open.length) return { ok: true as const, filled: [], notFound: [] };

  const profile = await profileFor(s.ctx, projectId, roomId);
  try {
    // Items with nothing worth choosing yet get options from the catalogue first. Done side by side to save time.
    await Promise.all(open.filter((slot) => !slot.options.some(usable)).map((slot) => findOptionsFor({ ctx: s.ctx, project: s.project, room, slot }, profile)));
  } catch (error) {
    console.error("Filling a room failed", error);
    return fail("Products could not be found just now. Try again in a moment.");
  }

  const fresh = (await loadSchedule(s.ctx.studio.id, projectId)).rooms.find((r) => r.id === roomId)?.slots ?? [];
  const filled: { item: string; product: string; supplier: string }[] = [];
  const notFound: string[] = [];
  for (const slot of fresh.filter((x) => open.some((o) => o.id === x.id))) {
    // The best fit wins. Between equal fits, the lower client price.
    const best = slot.options.filter(usable).sort((a, b) => b.fitScore - a.fitScore || a.figures.sellCents! - b.figures.sellCents!)[0];
    if (!best) {
      notFound.push(slot.name);
      continue;
    }
    await setSelection(s.ctx, slot.id, best.id, false);
    filled.push({ item: slot.name, product: best.productName, supplier: best.supplierName });
  }
  await log(s.ctx, "schedule.room_filled", projectId, { room: room.name, filled: filled.length, notFound: notFound.length });
  return { ok: true as const, filled, notFound };
}

export async function searchCatalogue(projectId: string, input: unknown) {
  const parsed = catalogueSearchSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await projectScope(projectId);
  if (!s) return missing;
  const results = await findCandidates(s.ctx.studio.id, { words: words(parsed.data.q), embedding: null, maxSizeMm: null, limit: 8 });
  return { ok: true as const, results: results.map((r) => ({ variantId: r.variantId, name: r.name, detail: [r.brand, r.category].filter(Boolean).join(", "), retailCents: r.retailCents })) };
}

export async function addOption(projectId: string, slotId: string, variantId: string) {
  const s = await slotScope(projectId, slotId);
  if (!s || !ids(variantId)) return missing;
  const variant = await db.select({ id: productVariants.id }).from(productVariants).where(and(eq(productVariants.studioId, s.ctx.studio.id), eq(productVariants.id, variantId))).limit(1);
  if (!variant[0]) return fail("That product is no longer in the catalogue.");
  // A product the designer picked by hand is taken to be a strong fit.
  await db.insert(slotOptions).values({ studioId: s.ctx.studio.id, slotId, variantId, fitScore: 85, source: "manual", reason: "Added by the designer." }).onConflictDoNothing();
  return { ok: true as const };
}

async function setSelection(ctx: StudioContext, slotId: string, optionId: string | null, locked: boolean) {
  await db.update(slotOptions).set({ selected: false, locked: false }).where(and(eq(slotOptions.studioId, ctx.studio.id), eq(slotOptions.slotId, slotId)));
  if (optionId) await db.update(slotOptions).set({ selected: true, locked }).where(and(eq(slotOptions.studioId, ctx.studio.id), eq(slotOptions.slotId, slotId), eq(slotOptions.id, optionId)));
}

// Selects one option for an item (or none), optionally locking it so the optimiser leaves it alone.
export async function chooseOption(projectId: string, slotId: string, optionId: string | null, locked: boolean) {
  const s = await slotScope(projectId, slotId);
  if (!s || (optionId !== null && !ids(optionId))) return missing;
  await setSelection(s.ctx, slotId, optionId, locked);
  await log(s.ctx, optionId ? "schedule.option_chosen" : "schedule.option_cleared", projectId, { slot: s.slot.name, locked });
  return { ok: true as const };
}

export async function removeOption(projectId: string, slotId: string, optionId: string) {
  const s = await slotScope(projectId, slotId);
  if (!s || !ids(optionId)) return missing;
  await db.delete(slotOptions).where(and(eq(slotOptions.studioId, s.ctx.studio.id), eq(slotOptions.slotId, slotId), eq(slotOptions.id, optionId)));
  return { ok: true as const };
}

// ----- Optimiser -----

async function runOptimiser(ctx: StudioContext, projectId: string, project: { budgetCents: number | null; gstInclusive: boolean }, minFit: number) {
  const schedule = await loadSchedule(ctx.studio.id, projectId);
  const rooms: OptRoom[] = schedule.rooms.map((room) => ({
    id: room.id,
    budgetCents: room.budgetCents,
    slots: room.slots.map((slot) => ({
      id: slot.id,
      quantity: slot.quantity,
      lockedOptionId: slot.options.find((o) => o.locked && o.selected)?.id ?? null,
      options: slot.options
        // Only products that can actually be bought are considered. A locked choice is always kept.
        .filter((o) => o.figures.sellCents != null && o.figures.marginExGstCents != null && ((o.locked && o.selected) || (!o.discontinued && o.available)))
        .map((o) => ({ id: o.id, sellCents: againstBudget(o.figures.sellCents!, project.gstInclusive), marginCents: o.figures.marginExGstCents!, fit: o.fitScore })),
    })),
  }));
  const result = optimise(rooms, project.budgetCents, minFit);

  const changes: { room: string; slot: string; slotId: string; from: string | null; to: string | null; toOptionId: string | null }[] = [];
  for (const room of schedule.rooms) {
    for (const slot of room.slots) {
      if (!slot.options.length) continue;
      const current = slot.options.find((o) => o.selected);
      if (current?.locked) continue;
      const nextId = result.choices[slot.id] ?? null;
      if ((current?.id ?? null) === nextId) continue;
      changes.push({ room: room.name, slot: slot.name, slotId: slot.id, from: current?.productName ?? null, to: slot.options.find((o) => o.id === nextId)?.productName ?? null, toOptionId: nextId });
    }
  }
  const unfilled = schedule.rooms.flatMap((room) => room.slots.filter((slot) => slot.options.length && result.unfilled.includes(slot.id)).map((slot) => `${slot.name} (${room.name})`));
  return { result, changes, unfilled, before: schedule.totals };
}

// Shows what the optimiser would change. Nothing is applied until the designer confirms.
export async function previewOptimise(projectId: string, minFitInput: unknown) {
  const minFit = minFitSchema.safeParse(minFitInput);
  const s = await projectScope(projectId);
  if (!s || !minFit.success) return missing;
  const { result, changes, unfilled, before } = await runOptimiser(s.ctx, projectId, s.project, Number(minFit.data));
  if (!result.feasible) return fail("The items you have locked already cost more than the budget. Unlock one, or raise the budget, then try again.");
  return {
    ok: true as const,
    changes: changes.map(({ room, slot, from, to }) => ({ room, slot, from, to })),
    unfilled,
    marginCents: result.marginCents,
    marginBeforeCents: before.marginExGstCents,
    spendCents: result.sellCents,
    hasBudget: s.project.budgetCents != null,
  };
}

export async function applyOptimise(projectId: string, minFitInput: unknown) {
  const minFit = minFitSchema.safeParse(minFitInput);
  const s = await projectScope(projectId);
  if (!s || !minFit.success) return missing;
  // Worked out again from current data, so what is applied is always correct even if prices changed since the preview.
  const { result, changes } = await runOptimiser(s.ctx, projectId, s.project, Number(minFit.data));
  if (!result.feasible) return fail("The items you have locked already cost more than the budget.");
  for (const change of changes) await setSelection(s.ctx, change.slotId, change.toOptionId, false);
  await log(s.ctx, "schedule.optimised", projectId, { minFit: Number(minFit.data), changes: changes.length, marginCents: result.marginCents });
  return { ok: true as const, changed: changes.length };
}
