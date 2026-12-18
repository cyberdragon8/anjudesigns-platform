import "server-only";
import { and, count, desc, eq, inArray, isNotNull, isNull, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { clients, inspirationItems, products, projects, renders, rooms, roomSchemes, suppliers } from "@/lib/db/schema";

// What the studio dashboard shows: the projects in progress with a picture for each, and a few figures.
// Every query is scoped to the studio.

export type ProjectCard = { id: string; name: string; clientName: string | null; stage: string; budgetCents: number | null; rooms: number; cover: string | null; updatedAt: Date };

export async function studioOverview(studioId: string) {
  const projectRows = await db
    .select({ id: projects.id, name: projects.name, stage: projects.stage, budgetCents: projects.budgetCents, updatedAt: projects.updatedAt, clientName: clients.name })
    .from(projects)
    .leftJoin(clients, eq(projects.clientId, clients.id))
    .where(and(eq(projects.studioId, studioId), ne(projects.stage, "complete")))
    .orderBy(desc(projects.updatedAt))
    .limit(6);
  const [{ n: inProgress }] = await db.select({ n: count() }).from(projects).where(and(eq(projects.studioId, studioId), ne(projects.stage, "complete")));
  const ids = projectRows.map((p) => p.id);

  const [roomCounts, latestRenders, latestInspiration, [proposable], [supplierCount], [chosen]] = await Promise.all([
    ids.length ? db.select({ projectId: rooms.projectId, n: count() }).from(rooms).where(and(eq(rooms.studioId, studioId), inArray(rooms.projectId, ids))).groupBy(rooms.projectId) : [],
    ids.length
      ? db
          .selectDistinctOn([renders.projectId], { projectId: renders.projectId, id: renders.id })
          .from(renders)
          .where(and(eq(renders.studioId, studioId), inArray(renders.projectId, ids), eq(renders.status, "ready")))
          .orderBy(renders.projectId, desc(renders.createdAt))
      : [],
    ids.length
      ? db
          .selectDistinctOn([inspirationItems.projectId], { projectId: inspirationItems.projectId, id: inspirationItems.id })
          .from(inspirationItems)
          .where(and(eq(inspirationItems.studioId, studioId), inArray(inspirationItems.projectId, ids)))
          .orderBy(inspirationItems.projectId, desc(inspirationItems.createdAt))
      : [],
    db
      .select({ n: count() })
      .from(products)
      .where(and(eq(products.studioId, studioId), isNotNull(products.lookedAt), eq(products.placeable, true), isNull(products.discontinuedAt))),
    db.select({ n: count() }).from(suppliers).where(and(eq(suppliers.studioId, studioId), eq(suppliers.active, true))),
    db.select({ n: count() }).from(roomSchemes).where(and(eq(roomSchemes.studioId, studioId), eq(roomSchemes.status, "chosen"))),
  ]);

  const cards: ProjectCard[] = projectRows.map((p) => {
    const render = latestRenders.find((r) => r.projectId === p.id);
    const pin = latestInspiration.find((i) => i.projectId === p.id);
    return {
      id: p.id,
      name: p.name,
      clientName: p.clientName,
      stage: p.stage,
      budgetCents: p.budgetCents,
      rooms: roomCounts.find((r) => r.projectId === p.id)?.n ?? 0,
      cover: render ? `/api/renders/${render.id}/image` : pin ? `/api/inspiration/${pin.id}/image` : null,
      updatedAt: p.updatedAt,
    };
  });

  return { inProgress, projects: cards, proposableProducts: proposable.n, suppliers: supplierCount.n, chosenSchemes: chosen.n };
}
