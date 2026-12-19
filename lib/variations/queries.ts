import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, max, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { presentationDecisions, presentations, supplierRequestLines, supplierRequests, variationLines, variations } from "@/lib/db/schema";
import type { LatestDecision } from "./choices";
import { asStatus, variationDocument, type LineKind, type VariationDocument, type VariationLine } from "./totals";

// Every query takes the studio id and filters on it.

export type Variation = typeof variations.$inferSelect;
export type VariationLineRow = typeof variationLines.$inferSelect;

export const asLine = (row: VariationLineRow): VariationLine => ({ kind: row.kind as LineKind, description: row.description, quantity: row.quantity, unitCents: row.unitCents, minutes: row.minutes, rateCents: row.rateCents, unitCostCents: row.unitCostCents });

export function listVariations(studioId: string, projectId: string) {
  return db.select().from(variations).where(and(eq(variations.studioId, studioId), eq(variations.projectId, projectId))).orderBy(desc(variations.number));
}

export async function getVariation(studioId: string, projectId: string, variationId: string): Promise<{ variation: Variation; lines: VariationLineRow[] } | null> {
  const [variation] = await db.select().from(variations).where(and(eq(variations.studioId, studioId), eq(variations.projectId, projectId), eq(variations.id, variationId))).limit(1);
  if (!variation) return null;
  const lines = await db.select().from(variationLines).where(and(eq(variationLines.studioId, studioId), eq(variationLines.variationId, variationId))).orderBy(asc(variationLines.sortOrder));
  return { variation, lines };
}

export async function nextVariationNumber(studioId: string, projectId: string): Promise<number> {
  const [row] = await db.select({ last: max(variations.number) }).from(variations).where(and(eq(variations.studioId, studioId), eq(variations.projectId, projectId)));
  return (row?.last ?? 0) + 1;
}

// The latest decision a client made on each item of a project, across all its presentations.
export async function latestDecisions(studioId: string, projectId: string): Promise<Map<string, LatestDecision>> {
  const rows = await db
    .select({ slotId: presentationDecisions.slotId, decision: presentationDecisions.decision, variantId: presentationDecisions.variantId })
    .from(presentationDecisions)
    .innerJoin(presentations, eq(presentationDecisions.presentationId, presentations.id))
    .where(and(eq(presentationDecisions.studioId, studioId), eq(presentations.projectId, projectId), isNotNull(presentationDecisions.slotId)))
    .orderBy(desc(presentationDecisions.createdAt));
  const latest = new Map<string, LatestDecision>();
  // Newest first, so the first one seen for an item is its current decision.
  for (const r of rows) if (r.slotId && !latest.has(r.slotId)) latest.set(r.slotId, { decision: r.decision, variantId: r.variantId });
  return latest;
}

// Items that are on a purchase order which has been sent to a supplier.
export async function orderedSlots(studioId: string, projectId: string): Promise<Set<string>> {
  const rows = await db
    .select({ slotId: supplierRequestLines.slotId })
    .from(supplierRequestLines)
    .innerJoin(supplierRequests, eq(supplierRequestLines.requestId, supplierRequests.id))
    .where(and(eq(supplierRequestLines.studioId, studioId), eq(supplierRequests.projectId, projectId), eq(supplierRequests.kind, "order"), ne(supplierRequests.status, "draft"), isNotNull(supplierRequestLines.slotId)));
  return new Set(rows.flatMap((r) => (r.slotId ? [r.slotId] : [])));
}

// The document a client signs for a variation, built from what is saved. Returns null when it does not exist.
export async function buildVariationDocument(studioId: string, projectId: string, variationId: string): Promise<{ title: string; document: VariationDocument } | null> {
  const found = await getVariation(studioId, projectId, variationId);
  if (!found) return null;
  const document = variationDocument({ number: found.variation.number, title: found.variation.title, reason: found.variation.reason, lines: found.lines.map(asLine), gstRegistered: found.variation.gstRegistered });
  return { title: document.title, document };
}

// Variations waiting to go on the next invoice, with their lines.
export async function variationsForNextInvoice(studioId: string, projectId: string) {
  const waiting = await db.select().from(variations).where(and(eq(variations.studioId, studioId), eq(variations.projectId, projectId), eq(variations.status, "approved"), eq(variations.billing, "next_invoice"))).orderBy(asc(variations.number));
  if (!waiting.length) return [];
  const lines = await db.select().from(variationLines).where(and(eq(variationLines.studioId, studioId), inArray(variationLines.variationId, waiting.map((v) => v.id)))).orderBy(asc(variationLines.sortOrder));
  return waiting.map((variation) => ({ variation, lines: lines.filter((l) => l.variationId === variation.id) }));
}

export const variationStatus = (v: Pick<Variation, "status">) => asStatus(v.status);
