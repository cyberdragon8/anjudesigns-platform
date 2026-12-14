import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { inspirationItems, presentationComments, presentationDecisions, presentationSections, renders, rooms, styleProfiles } from "@/lib/db/schema";
import { loadSchedule } from "@/lib/selection/queries";

// Builds exactly what a viewer is shown. Trade cost, supplier names, discounts and margin are never included here,
// so they cannot reach a client through this path.

export type ClientItem = { slotId: string; name: string; product: string; imageUrl: string | null; quantity: number; priceCents: number | null; totalCents: number | null; decision: Decision | null };
export type Decision = { decision: "approved" | "declined"; by: string; at: string; note: string | null };
export type Comment = { id: string; author: string; fromStudio: boolean; body: string; at: string };

export type Section =
  | { id: string; kind: "note"; title: string; body: string | null; comments: Comment[]; decision: null }
  | { id: string; kind: "moodboard"; title: string; body: string | null; summary: string | null; keywords: string[]; palette: { hex: string; name: string }[]; materials: string[]; imageIds: string[]; comments: Comment[]; decision: Decision | null }
  | { id: string; kind: "render"; title: string; body: string | null; renderId: string | null; roomName: string | null; comments: Comment[]; decision: Decision | null }
  | { id: string; kind: "items"; title: string; body: string | null; roomName: string | null; items: ClientItem[]; totalCents: number; comments: Comment[]; decision: Decision | null };

export async function loadSections(studioId: string, projectId: string, presentationId: string): Promise<Section[]> {
  const sections = await db
    .select()
    .from(presentationSections)
    .where(and(eq(presentationSections.studioId, studioId), eq(presentationSections.presentationId, presentationId)))
    .orderBy(asc(presentationSections.sortOrder));
  if (!sections.length) return [];

  const [roomRows, profiles, images, renderRows, comments, decisions, schedule] = await Promise.all([
    db.select({ id: rooms.id, name: rooms.name }).from(rooms).where(and(eq(rooms.studioId, studioId), eq(rooms.projectId, projectId))),
    db.select().from(styleProfiles).where(and(eq(styleProfiles.studioId, studioId), eq(styleProfiles.projectId, projectId))),
    db
      .select({ id: inspirationItems.id, roomId: inspirationItems.roomId })
      .from(inspirationItems)
      .where(and(eq(inspirationItems.studioId, studioId), eq(inspirationItems.projectId, projectId), eq(inspirationItems.onMoodboard, true), inArray(inspirationItems.source, ["link", "upload", "pinterest", "generated"])))
      .orderBy(desc(inspirationItems.createdAt)),
    db.select({ id: renders.id, status: renders.status }).from(renders).where(and(eq(renders.studioId, studioId), eq(renders.projectId, projectId))),
    db.select().from(presentationComments).where(and(eq(presentationComments.studioId, studioId), eq(presentationComments.presentationId, presentationId))).orderBy(asc(presentationComments.createdAt)),
    db.select().from(presentationDecisions).where(and(eq(presentationDecisions.studioId, studioId), eq(presentationDecisions.presentationId, presentationId))).orderBy(asc(presentationDecisions.createdAt)),
    sections.some((s) => s.kind === "items") ? loadSchedule(studioId, projectId) : null,
  ]);

  // The latest decision for each section and each item wins.
  const latest = new Map<string, Decision>();
  for (const d of decisions) latest.set(`${d.sectionId}:${d.slotId ?? ""}`, { decision: d.decision, by: d.decidedByName, at: d.createdAt.toISOString(), note: d.note });
  const roomName = (id: string | null) => roomRows.find((r) => r.id === id)?.name ?? null;

  return sections.map((s): Section => {
    const base = {
      id: s.id,
      title: s.title,
      body: s.body,
      comments: comments.filter((c) => c.sectionId === s.id).map((c) => ({ id: c.id, author: c.authorName, fromStudio: c.fromStudio === "yes", body: c.body, at: c.createdAt.toISOString() })),
    };
    const decision = latest.get(`${s.id}:`) ?? null;

    if (s.kind === "moodboard") {
      const profile = (profiles.find((p) => p.roomId === s.roomId) ?? profiles.find((p) => p.roomId === null))?.content ?? null;
      return { ...base, kind: "moodboard", summary: profile?.summary ?? null, keywords: profile?.keywords ?? [], palette: profile?.palette ?? [], materials: profile?.materials ?? [], imageIds: images.filter((i) => !s.roomId || i.roomId === s.roomId).slice(0, 12).map((i) => i.id), decision };
    }
    if (s.kind === "render") {
      const ready = renderRows.find((r) => r.id === s.renderId && r.status === "ready");
      return { ...base, kind: "render", renderId: ready?.id ?? null, roomName: roomName(s.roomId), decision };
    }
    if (s.kind === "items") {
      const room = schedule?.rooms.find((r) => r.id === s.roomId);
      const items: ClientItem[] = (room?.slots ?? []).flatMap((slot) => {
        const chosen = slot.options.find((o) => o.selected);
        if (!chosen) return [];
        const price = chosen.figures.sellCents;
        return [{ slotId: slot.id, name: slot.name, product: chosen.variantName === "Standard" ? chosen.productName : `${chosen.productName}, ${chosen.variantName}`, imageUrl: chosen.imageBlobPathname ? `/api/present/${presentationId}/image?product=${chosen.productId}` : chosen.imageUrl, quantity: slot.quantity, priceCents: price, totalCents: price == null ? null : price * slot.quantity, decision: latest.get(`${s.id}:${slot.id}`) ?? null }];
      });
      return { ...base, kind: "items", roomName: roomName(s.roomId), items, totalCents: items.reduce((sum, i) => sum + (i.totalCents ?? 0), 0), decision };
    }
    return { ...base, kind: "note", decision: null };
  });
}

// Used by the image route: is this stored image part of what the presentation shows?
export async function imageBelongs(studioId: string, projectId: string, presentationId: string, kind: "render" | "inspiration" | "product", id: string): Promise<{ pathname: string; contentType: string } | null> {
  const sections = await db
    .select({ kind: presentationSections.kind, renderId: presentationSections.renderId, roomId: presentationSections.roomId })
    .from(presentationSections)
    .where(and(eq(presentationSections.studioId, studioId), eq(presentationSections.presentationId, presentationId)));
  if (kind === "render") {
    if (!sections.some((s) => s.kind === "render" && s.renderId === id)) return null;
    const [row] = await db.select().from(renders).where(and(eq(renders.studioId, studioId), eq(renders.projectId, projectId), eq(renders.id, id))).limit(1);
    return row?.status === "ready" && row.resultPathname && row.resultContentType ? { pathname: row.resultPathname, contentType: row.resultContentType } : null;
  }
  if (kind === "product") {
    // Only a product that is the selected choice in a room this presentation shows.
    const rooms = new Set(sections.filter((s) => s.kind === "items").map((s) => s.roomId));
    if (!rooms.size) return null;
    const schedule = await loadSchedule(studioId, projectId);
    for (const room of schedule.rooms) {
      if (!rooms.has(room.id)) continue;
      for (const slot of room.slots) {
        const chosen = slot.options.find((o) => o.selected);
        if (chosen?.productId === id && chosen.imageBlobPathname && chosen.imageContentType) return { pathname: chosen.imageBlobPathname, contentType: chosen.imageContentType };
      }
    }
    return null;
  }
  const boards = sections.filter((s) => s.kind === "moodboard");
  if (!boards.length) return null;
  const [item] = await db
    .select()
    .from(inspirationItems)
    .where(and(eq(inspirationItems.studioId, studioId), eq(inspirationItems.projectId, projectId), eq(inspirationItems.id, id)))
    .limit(1);
  // Room photos and images taken off the moodboard are never shown to clients.
  if (!item || !item.onMoodboard || item.source === "photo") return null;
  if (!boards.some((b) => !b.roomId || b.roomId === item.roomId)) return null;
  return { pathname: item.blobPathname, contentType: item.contentType };
}
