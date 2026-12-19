import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { emailMessages, supplierRequestLines, supplierRequests, suppliers } from "@/lib/db/schema";
import { loadSchedule } from "@/lib/selection/queries";
import type { DraftLine } from "./compose";

// Every query takes the studio id and filters on it.

export type SupplierGroup = { supplierId: string; supplierName: string; lines: (DraftLine & { slotId: string; locked: boolean })[] };

// The products selected on a project, grouped by the supplier they come from.
export async function selectedBySupplier(studioId: string, projectId: string): Promise<SupplierGroup[]> {
  const schedule = await loadSchedule(studioId, projectId);
  const groups = new Map<string, SupplierGroup>();
  for (const room of schedule.rooms) {
    for (const slot of room.slots) {
      const chosen = slot.options.find((o) => o.selected);
      if (!chosen) continue;
      const group = groups.get(chosen.supplierId) ?? { supplierId: chosen.supplierId, supplierName: chosen.supplierName, lines: [] };
      group.lines.push({ slotId: slot.id, roomName: room.name, itemName: slot.name, productName: chosen.variantName === "Standard" ? chosen.productName : `${chosen.productName}, ${chosen.variantName}`, sku: chosen.sku, quantity: slot.quantity, unitCostCents: chosen.figures.productCostCents, locked: chosen.locked });
      groups.set(chosen.supplierId, group);
    }
  }
  return [...groups.values()].sort((a, b) => a.supplierName.localeCompare(b.supplierName));
}

export function listRequests(studioId: string, projectId: string) {
  return db
    .select({ request: supplierRequests, supplierName: suppliers.name })
    .from(supplierRequests)
    .innerJoin(suppliers, eq(supplierRequests.supplierId, suppliers.id))
    .where(and(eq(supplierRequests.studioId, studioId), eq(supplierRequests.projectId, projectId)))
    .orderBy(desc(supplierRequests.createdAt));
}

export async function getRequest(studioId: string, requestId: string) {
  const rows = await db
    .select({ request: supplierRequests, supplier: suppliers })
    .from(supplierRequests)
    .innerJoin(suppliers, eq(supplierRequests.supplierId, suppliers.id))
    .where(and(eq(supplierRequests.studioId, studioId), eq(supplierRequests.id, requestId)))
    .limit(1);
  if (!rows[0]) return null;
  const [lines, messages] = await Promise.all([
    db.select().from(supplierRequestLines).where(and(eq(supplierRequestLines.studioId, studioId), eq(supplierRequestLines.requestId, requestId))).orderBy(asc(supplierRequestLines.roomName), asc(supplierRequestLines.itemName)),
    db.select().from(emailMessages).where(and(eq(emailMessages.studioId, studioId), eq(emailMessages.requestId, requestId))).orderBy(asc(emailMessages.createdAt)),
  ]);
  return { ...rows[0], lines, messages };
}

export type RequestLine = typeof supplierRequestLines.$inferSelect;
export type Supplier = typeof suppliers.$inferSelect;

// The lines of many requests in one query, by request id. Every id asked for is in the result.
export async function listRequestLines(studioId: string, requestIds: string[]): Promise<Map<string, RequestLine[]>> {
  const byRequest = new Map<string, RequestLine[]>(requestIds.map((id) => [id, []]));
  if (!requestIds.length) return byRequest;
  const rows = await db
    .select()
    .from(supplierRequestLines)
    .where(and(eq(supplierRequestLines.studioId, studioId), inArray(supplierRequestLines.requestId, requestIds)))
    .orderBy(asc(supplierRequestLines.roomName), asc(supplierRequestLines.itemName));
  for (const row of rows) byRequest.get(row.requestId)?.push(row);
  return byRequest;
}

// Many suppliers in one query, by id. Ids from another studio are simply not found.
export async function listSuppliersById(studioId: string, ids: string[]): Promise<Map<string, Supplier>> {
  if (!ids.length) return new Map();
  const rows = await db.select().from(suppliers).where(and(eq(suppliers.studioId, studioId), inArray(suppliers.id, [...new Set(ids)])));
  return new Map(rows.map((r) => [r.id, r]));
}
