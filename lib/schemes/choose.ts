import "server-only";
import { and, asc, eq, inArray, max, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { roomSchemes, roomSlots, schemePieces, slotOptions } from "@/lib/db/schema";

// Choosing a scheme copies its pieces into the room's schedule as selected products, so the schedule,
// presentations, approvals, orders and invoices carry on exactly as before. Running it twice changes nothing.
// Items already on the schedule with the same name are reused. Other items on the schedule are left alone.
export async function chooseScheme(studioId: string, schemeId: string): Promise<{ copied: number } | null> {
  const [scheme] = await db.select().from(roomSchemes).where(and(eq(roomSchemes.studioId, studioId), eq(roomSchemes.id, schemeId))).limit(1);
  if (!scheme || (scheme.status !== "ready" && scheme.status !== "chosen")) return null;
  const pieces = await db.select().from(schemePieces).where(and(eq(schemePieces.studioId, studioId), eq(schemePieces.schemeId, schemeId))).orderBy(asc(schemePieces.sortOrder));
  const slots = await db.select().from(roomSlots).where(and(eq(roomSlots.studioId, studioId), eq(roomSlots.roomId, scheme.roomId)));
  const byName = new Map(slots.map((s) => [s.name.trim().toLowerCase(), s]));
  const [{ last }] = await db.select({ last: max(roomSlots.sortOrder) }).from(roomSlots).where(and(eq(roomSlots.studioId, studioId), eq(roomSlots.roomId, scheme.roomId)));
  let order = (last ?? -1) + 1;

  let copied = 0;
  for (const piece of pieces) {
    if (!piece.variantId) continue;
    let slot = byName.get(piece.name.trim().toLowerCase());
    if (!slot) {
      [slot] = await db.insert(roomSlots).values({ studioId, projectId: scheme.projectId, roomId: scheme.roomId, name: piece.name, quantity: piece.quantity, sortOrder: order++ }).returning();
      byName.set(piece.name.trim().toLowerCase(), slot);
    } else if (slot.quantity !== piece.quantity) {
      await db.update(roomSlots).set({ quantity: piece.quantity }).where(eq(roomSlots.id, slot.id));
    }
    const [option] = await db
      .insert(slotOptions)
      .values({ studioId, slotId: slot.id, variantId: piece.variantId, fitScore: 85, source: "ai", reason: piece.reason ?? `From the ${scheme.name} scheme.` })
      .onConflictDoUpdate({ target: [slotOptions.slotId, slotOptions.variantId], set: { reason: sql`excluded.reason` } })
      .returning({ id: slotOptions.id });
    await db.update(slotOptions).set({ selected: false, locked: false }).where(and(eq(slotOptions.studioId, studioId), eq(slotOptions.slotId, slot.id), ne(slotOptions.id, option.id)));
    await db.update(slotOptions).set({ selected: true }).where(eq(slotOptions.id, option.id));
    copied++;
  }

  await db.update(roomSchemes).set({ status: "chosen" }).where(eq(roomSchemes.id, schemeId));
  await db
    .update(roomSchemes)
    .set({ status: "set_aside" })
    .where(and(eq(roomSchemes.studioId, studioId), eq(roomSchemes.roomId, scheme.roomId), ne(roomSchemes.id, schemeId), inArray(roomSchemes.status, ["ready", "chosen"])));
  return { copied };
}
