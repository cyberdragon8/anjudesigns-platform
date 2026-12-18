import "server-only";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { inspirationItems, renders, rooms } from "@/lib/db/schema";

/** For each project, a cover picture (its latest render, else its latest inspiration image) and its room count. */
export async function projectCovers(studioId: string, ids: string[]) {
  if (!ids.length) return new Map<string, { cover: string | null; rooms: number }>();
  const [roomCounts, latestRenders, latestInspiration] = await Promise.all([
    db.select({ projectId: rooms.projectId, n: count() }).from(rooms).where(and(eq(rooms.studioId, studioId), inArray(rooms.projectId, ids))).groupBy(rooms.projectId),
    db
      .selectDistinctOn([renders.projectId], { projectId: renders.projectId, id: renders.id })
      .from(renders)
      .where(and(eq(renders.studioId, studioId), inArray(renders.projectId, ids), eq(renders.status, "ready")))
      .orderBy(renders.projectId, desc(renders.createdAt)),
    db
      .selectDistinctOn([inspirationItems.projectId], { projectId: inspirationItems.projectId, id: inspirationItems.id })
      .from(inspirationItems)
      .where(and(eq(inspirationItems.studioId, studioId), inArray(inspirationItems.projectId, ids)))
      .orderBy(inspirationItems.projectId, desc(inspirationItems.createdAt)),
  ]);
  return new Map(
    ids.map((id) => {
      const render = latestRenders.find((r) => r.projectId === id);
      const pin = latestInspiration.find((i) => i.projectId === id);
      return [id, { cover: render ? `/api/renders/${render.id}/image` : pin ? `/api/inspiration/${pin.id}/image` : null, rooms: roomCounts.find((r) => r.projectId === id)?.n ?? 0 }];
    }),
  );
}
