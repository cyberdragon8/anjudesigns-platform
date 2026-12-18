import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { projects, renders, roomSchemes, schemePieceOptions, schemePieces } from "@/lib/db/schema";
import { againstBudget, type OptionFigures } from "@/lib/selection/figures";
import { candidatesByVariant, loadPricingRules, type Pricing, type SchemeCandidate } from "./candidates";

// What the scheme screens show. Every query is scoped to the studio.

export type SchemePieceView = {
  id: string;
  name: string;
  productType: string;
  quantity: number;
  locked: boolean;
  reason: string | null;
  product: SchemeCandidate | null;
  alternatives: (SchemeCandidate & { reason: string | null; fitScore: number })[];
};

export type SchemeTotals = { sellCents: number; costCents: number; marginExGstCents: number; againstBudgetCents: number; empty: number };

export type SchemeView = {
  id: string;
  batchId: string;
  projectId: string;
  roomId: string;
  position: number;
  name: string;
  description: string | null;
  palette: { hex: string; name: string }[];
  materials: string[];
  direction: string | null;
  status: "proposing" | "ready" | "failed" | "chosen" | "set_aside";
  error: string | null;
  createdAt: Date;
  pieces: SchemePieceView[];
  totals: SchemeTotals;
  render: { id: string; status: "generating" | "ready" | "failed" } | null;
};

async function pricingFor(studioId: string, projectId: string): Promise<{ pricing: Pricing; gstInclusive: boolean }> {
  const [[project], rules] = await Promise.all([
    db.select({ sellPolicy: projects.sellPolicy, sellAdjustBps: projects.sellAdjustBps, gstInclusive: projects.gstInclusive }).from(projects).where(and(eq(projects.studioId, studioId), eq(projects.id, projectId))).limit(1),
    loadPricingRules(studioId),
  ]);
  const policy = project?.sellPolicy === "markup" || project?.sellPolicy === "discount" ? project.sellPolicy : "retail";
  return { pricing: { rules, policy: { policy, adjustBps: project?.sellAdjustBps ?? 0 } }, gstInclusive: project?.gstInclusive ?? true };
}

const add = (totals: SchemeTotals, f: OptionFigures, quantity: number, gstInclusive: boolean) => {
  totals.sellCents += (f.sellCents ?? 0) * quantity;
  totals.costCents += (f.costCents ?? 0) * quantity;
  totals.marginExGstCents += (f.marginExGstCents ?? 0) * quantity;
  totals.againstBudgetCents += f.sellCents != null ? againstBudget(f.sellCents, gstInclusive) * quantity : 0;
};

async function build(studioId: string, schemes: (typeof roomSchemes.$inferSelect)[], withAlternatives: boolean): Promise<SchemeView[]> {
  if (!schemes.length) return [];
  const ids = schemes.map((s) => s.id);
  const [pieces, renderRows, { pricing, gstInclusive }] = await Promise.all([
    db.select().from(schemePieces).where(and(eq(schemePieces.studioId, studioId), inArray(schemePieces.schemeId, ids))).orderBy(asc(schemePieces.sortOrder)),
    db
      .select({ id: renders.id, schemeId: renders.schemeId, status: renders.status })
      .from(renders)
      .where(and(eq(renders.studioId, studioId), inArray(renders.schemeId, ids)))
      .orderBy(desc(renders.createdAt)),
    pricingFor(studioId, schemes[0].projectId),
  ]);
  const options = withAlternatives && pieces.length
    ? await db.select().from(schemePieceOptions).where(and(eq(schemePieceOptions.studioId, studioId), inArray(schemePieceOptions.pieceId, pieces.map((p) => p.id)))).orderBy(desc(schemePieceOptions.fitScore))
    : [];
  const products = await candidatesByVariant(studioId, [...pieces.flatMap((p) => (p.variantId ? [p.variantId] : [])), ...options.map((o) => o.variantId)], pricing);

  return schemes.map((s) => {
    const totals: SchemeTotals = { sellCents: 0, costCents: 0, marginExGstCents: 0, againstBudgetCents: 0, empty: 0 };
    const mine = pieces.filter((p) => p.schemeId === s.id).map((p): SchemePieceView => {
      const product = p.variantId ? (products.get(p.variantId) ?? null) : null;
      if (product) add(totals, product.figures, p.quantity, gstInclusive);
      else totals.empty++;
      const alternatives = options
        .filter((o) => o.pieceId === p.id && o.variantId !== p.variantId)
        .flatMap((o) => {
          const c = products.get(o.variantId);
          return c && c.available && !c.discontinued ? [{ ...c, reason: o.reason, fitScore: o.fitScore }] : [];
        });
      return { id: p.id, name: p.name, productType: p.productType, quantity: p.quantity, locked: p.locked, reason: p.reason, product, alternatives };
    });
    const render = renderRows.find((r) => r.schemeId === s.id);
    return {
      id: s.id,
      batchId: s.batchId,
      projectId: s.projectId,
      roomId: s.roomId,
      position: s.position,
      name: s.name,
      description: s.description,
      palette: s.palette,
      materials: s.materials,
      direction: s.direction,
      status: s.status,
      error: s.error,
      createdAt: s.createdAt,
      pieces: mine,
      totals,
      render: render ? { id: render.id, status: render.status } : null,
    };
  });
}

// The room's schemes worth showing: the chosen one, and the most recent batch. Older batches are kept but not shown.
export async function listRoomSchemes(studioId: string, projectId: string, roomId: string): Promise<{ latest: SchemeView[]; chosen: SchemeView | null }> {
  const rows = await db
    .select()
    .from(roomSchemes)
    .where(and(eq(roomSchemes.studioId, studioId), eq(roomSchemes.projectId, projectId), eq(roomSchemes.roomId, roomId)))
    .orderBy(desc(roomSchemes.createdAt), asc(roomSchemes.position));
  const latestBatch = rows[0]?.batchId;
  const latestRows = rows.filter((r) => r.batchId === latestBatch).sort((a, b) => a.position - b.position);
  const chosenRow = rows.find((r) => r.status === "chosen" && r.batchId !== latestBatch) ?? null;
  const views = await build(studioId, chosenRow ? [...latestRows, chosenRow] : latestRows, false);
  return { latest: views.filter((v) => v.batchId === latestBatch), chosen: chosenRow ? (views.find((v) => v.id === chosenRow.id) ?? null) : null };
}

export async function getScheme(studioId: string, projectId: string, schemeId: string): Promise<SchemeView | null> {
  const [row] = await db
    .select()
    .from(roomSchemes)
    .where(and(eq(roomSchemes.studioId, studioId), eq(roomSchemes.projectId, projectId), eq(roomSchemes.id, schemeId)))
    .limit(1);
  if (!row) return null;
  return (await build(studioId, [row], true))[0];
}

// Whether a room has a batch still being proposed, so a second one is not started on top of it.
export async function proposingInRoom(studioId: string, roomId: string) {
  const rows = await db
    .select({ id: roomSchemes.id, createdAt: roomSchemes.createdAt })
    .from(roomSchemes)
    .where(and(eq(roomSchemes.studioId, studioId), eq(roomSchemes.roomId, roomId), eq(roomSchemes.status, "proposing")));
  // One still going after fifteen minutes has stopped. It is closed so it does not block the room.
  const stale = rows.filter((r) => Date.now() - r.createdAt.getTime() > 15 * 60 * 1000);
  for (const r of stale) await db.update(roomSchemes).set({ status: "failed", error: "This stopped responding. Propose again." }).where(eq(roomSchemes.id, r.id));
  return rows.length > stale.length;
}
