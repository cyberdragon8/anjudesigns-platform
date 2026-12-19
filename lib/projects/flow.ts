import "server-only";
import { cache } from "react";
import { and, count, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { invoices, presentationDecisions, presentationSections, presentations, renders, roomSchemes, supplierRequests } from "@/lib/db/schema";
import { tallyApprovals, waitingSlotIds, type ApprovalItem } from "./next-step";
import { projectSchedule } from "./workspace";

// What the project page needs to suggest the next step and show spend per room. Read once per request, as the
// project layout (for its approval count) and the overview both use it.
export const loadProjectFlow = cache(async (studioId: string, projectId: string) => {
  const [schedule, chosen, [renderCount], published, [orderCount], [invoiceCount]] = await Promise.all([
    projectSchedule(studioId, projectId),
    db.selectDistinct({ roomId: roomSchemes.roomId }).from(roomSchemes).where(and(eq(roomSchemes.studioId, studioId), eq(roomSchemes.projectId, projectId), eq(roomSchemes.status, "chosen"))),
    // Only renders of a room's chosen products count. Scheme previews are made automatically.
    db.select({ n: count() }).from(renders).where(and(eq(renders.studioId, studioId), eq(renders.projectId, projectId), eq(renders.status, "ready"), isNull(renders.schemeId))),
    db.select({ id: presentations.id }).from(presentations).where(and(eq(presentations.studioId, studioId), eq(presentations.projectId, projectId), eq(presentations.status, "published"))),
    db.select({ n: count() }).from(supplierRequests).where(and(eq(supplierRequests.studioId, studioId), eq(supplierRequests.projectId, projectId), eq(supplierRequests.kind, "order"), isNotNull(supplierRequests.sentAt))),
    db.select({ n: count() }).from(invoices).where(and(eq(invoices.studioId, studioId), eq(invoices.projectId, projectId))),
  ]);

  const publishedIds = published.map((p) => p.id);
  const [sections, decisions] = publishedIds.length
    ? await Promise.all([
        db
          .select({ id: presentationSections.id, presentationId: presentationSections.presentationId, roomId: presentationSections.roomId })
          .from(presentationSections)
          .where(and(eq(presentationSections.studioId, studioId), inArray(presentationSections.presentationId, publishedIds), eq(presentationSections.kind, "items"))),
        db
          .select({ sectionId: presentationDecisions.sectionId, slotId: presentationDecisions.slotId, decision: presentationDecisions.decision, createdAt: presentationDecisions.createdAt })
          .from(presentationDecisions)
          .where(and(eq(presentationDecisions.studioId, studioId), inArray(presentationDecisions.presentationId, publishedIds))),
      ])
    : [[], []];

  // An items section shows the room's selected products, so those are what the client is asked about.
  const items: ApprovalItem[] = sections.flatMap((s) => {
    const room = schedule.rooms.find((r) => r.id === s.roomId);
    return (room?.slots ?? []).filter((slot) => slot.options.some((o) => o.selected)).map((slot) => ({ presentationId: s.presentationId, sectionId: s.id, slotId: slot.id }));
  });

  const chosenRooms = new Set(chosen.map((c) => c.roomId));
  return {
    schedule,
    rooms: schedule.rooms.map((r) => ({ id: r.id, name: r.name, hasChosenScheme: chosenRooms.has(r.id), selectedCount: r.slots.filter((s) => s.options.some((o) => o.selected)).length })),
    itemsWithoutSelection: schedule.rooms.reduce((n, r) => n + r.slots.filter((s) => !s.options.some((o) => o.selected)).length, 0),
    readyRenders: renderCount?.n ?? 0,
    publishedPresentations: publishedIds.length,
    approvals: tallyApprovals(items, decisions),
    // Which items those are, for anything that lists them by name.
    waitingSlotIds: waitingSlotIds(items, decisions),
    ordersSent: orderCount?.n ?? 0,
    invoices: invoiceCount?.n ?? 0,
  };
});
