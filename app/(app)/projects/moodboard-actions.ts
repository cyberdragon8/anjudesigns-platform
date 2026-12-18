"use server";

import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { moodboardLayouts } from "@/lib/db/schema";
import { fitToAspect, normaliseZ } from "@/lib/moodboards/layout";
import { ownedRefs } from "@/lib/moodboards/queries";
import { getProject, getRoom } from "@/lib/projects/queries";
import { moodboardSchema } from "@/lib/validation/moodboard";

const uuid = z.uuid();

// Saves an arranged moodboard. Called by the editor a moment after each change, so it stays quiet:
// no audit entry and no page refresh. One board per project or room; the first save creates it.
export async function saveMoodboard(projectId: string, roomId: string | null, input: unknown): Promise<{ ok: true; savedAt: string } | { ok: false; formError: string }> {
  const ctx = await requirePermission("projects.manage");
  if (!uuid.safeParse(projectId).success || (roomId !== null && !uuid.safeParse(roomId).success)) return { ok: false, formError: "That project or room no longer exists." };
  const parsed = moodboardSchema.safeParse(input);
  if (!parsed.success) return { ok: false, formError: parsed.error.issues[0]?.message ?? "The board could not be saved." };
  const [found, room] = await Promise.all([getProject(ctx.studio.id, projectId), roomId ? getRoom(ctx.studio.id, projectId, roomId) : null]);
  if (!found || (roomId && !room)) return { ok: false, formError: "That project or room no longer exists." };

  const doc = await ownedRefs(ctx.studio.id, projectId, { ...parsed.data, items: normaliseZ(fitToAspect(parsed.data.items, parsed.data.aspect)) });
  const now = new Date();
  const values = { aspect: doc.aspect, background: doc.background, items: doc.items, updatedBy: ctx.user.id, updatedAt: now };
  const scope = and(eq(moodboardLayouts.studioId, ctx.studio.id), eq(moodboardLayouts.projectId, projectId), roomId ? eq(moodboardLayouts.roomId, roomId) : isNull(moodboardLayouts.roomId));

  const updated = await db.update(moodboardLayouts).set(values).where(scope).returning({ id: moodboardLayouts.id });
  if (!updated.length) {
    try {
      await db.insert(moodboardLayouts).values({ studioId: ctx.studio.id, projectId, roomId, name: room ? `${room.name} Moodboard` : "Project Moodboard", ...values });
    } catch {
      // Two saves raced to create the board. The other one won, so update it instead.
      await db.update(moodboardLayouts).set(values).where(scope);
    }
  }
  return { ok: true, savedAt: now.toISOString() };
}
