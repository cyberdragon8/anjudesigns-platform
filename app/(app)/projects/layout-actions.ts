"use server";

import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { planPlacements, productVariants, rooms, roomSlots, slotOptions } from "@/lib/db/schema";
import { placementsSchema } from "@/lib/plans/layout";
import { getPlan } from "@/lib/plans/queries";
import { getProject } from "@/lib/projects/queries";

const fail = (formError: string) => ({ ok: false as const, formError });
const uuid = z.uuid();

// Saves where every piece of furniture sits on a plan. Called a moment after each change in the editor,
// so it replaces the plan's whole layout in one go rather than tracking single moves.
export async function savePlacements(projectId: string, planId: string, input: unknown) {
  const ctx = await requirePermission("projects.manage");
  const parsed = placementsSchema.safeParse(input);
  if (!parsed.success) return fail("A piece is outside the plan. Move it back and try again.");
  if (!uuid.safeParse(projectId).success || !uuid.safeParse(planId).success) return fail("That plan no longer exists.");
  const [project, plan] = await Promise.all([getProject(ctx.studio.id, projectId), getPlan(ctx.studio.id, planId)]);
  if (!project || !plan || plan.projectId !== projectId) return fail("That plan no longer exists.");
  const studioId = ctx.studio.id;
  const list = parsed.data;
  if (new Set(list.map((p) => p.id)).size !== list.length) return fail("The layout could not be saved. Reload the page and try again.");

  // Every product, selection and room named must belong to this studio and project.
  const variantIds = [...new Set(list.map((p) => p.variantId))];
  const optionIds = [...new Set(list.flatMap((p) => (p.slotOptionId ? [p.slotOptionId] : [])))];
  const roomIds = [...new Set(list.flatMap((p) => (p.roomId ? [p.roomId] : [])))];
  const [variants, options, projectRooms] = await Promise.all([
    variantIds.length ? db.select({ id: productVariants.id }).from(productVariants).where(and(eq(productVariants.studioId, studioId), inArray(productVariants.id, variantIds))) : [],
    optionIds.length
      ? db
          .select({ id: slotOptions.id })
          .from(slotOptions)
          .innerJoin(roomSlots, eq(slotOptions.slotId, roomSlots.id))
          .where(and(eq(slotOptions.studioId, studioId), eq(roomSlots.projectId, projectId), inArray(slotOptions.id, optionIds)))
      : [],
    roomIds.length ? db.select({ id: rooms.id }).from(rooms).where(and(eq(rooms.studioId, studioId), eq(rooms.projectId, projectId), inArray(rooms.id, roomIds))) : [],
  ]);
  const okVariants = new Set(variants.map((v) => v.id));
  const okOptions = new Set(options.map((o) => o.id));
  const okRooms = new Set(projectRooms.map((r) => r.id));
  if (list.some((p) => !okVariants.has(p.variantId))) return fail("A product on the plan is no longer in the catalogue. Reload the page.");

  const now = new Date();
  const rows = list.map((p) => ({ id: p.id, studioId, planId, roomId: p.roomId && okRooms.has(p.roomId) ? p.roomId : null, slotOptionId: p.slotOptionId && okOptions.has(p.slotOptionId) ? p.slotOptionId : null, variantId: p.variantId, x: p.x, y: p.y, rotation: p.rotation, updatedAt: now }));
  const clear = db.delete(planPlacements).where(and(eq(planPlacements.studioId, studioId), eq(planPlacements.planId, planId)));
  // One batch runs as a single transaction, so a failed save leaves the previous layout in place.
  if (rows.length) await db.batch([clear, db.insert(planPlacements).values(rows)]);
  else await clear;
  return { ok: true as const, savedAt: now.toISOString() };
}
