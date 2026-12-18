import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { projects, renders, roomSchemes, schemePieceOptions, schemePieces } from "@/lib/db/schema";
import { againstBudget, type OptionFigures } from "@/lib/selection/figures";
import { candidatesByVariant, loadPricingRules, type Pricing, type SchemeCandidate } from "./candidates";
import { renderIsStale } from "./compare";

// What the scheme screens show. Every query is scoped to the studio.

export type SchemePieceView = {
  id: string;
  variantId: string | null;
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
  // Where the work is up to while proposing, re-picking or rendering. Empty once it is done.
  progress: string | null;
  createdAt: Date;
  pieces: SchemePieceView[];
  totals: SchemeTotals;
  // The latest render. stale is set when it was made from different pieces than the scheme has now.
  render: { id: string; status: "generating" | "ready" | "failed"; stale: boolean } | null;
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
      .select({ id: renders.id, schemeId: renders.schemeId, status: renders.status, references: renders.references })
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
      return { id: p.id, variantId: p.variantId, name: p.name, productType: p.productType, quantity: p.quantity, locked: p.locked, reason: p.reason, product, alternatives };
    });
    const render = renderRows.find((r) => r.schemeId === s.id);
    const currentPieces = pieces.filter((p) => p.schemeId === s.id).map((p) => ({ variantId: p.variantId, productName: p.variantId ? (products.get(p.variantId)?.name ?? null) : null }));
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
      progress: s.progress,
      createdAt: s.createdAt,
      pieces: mine,
      totals,
      render: render ? { id: render.id, status: render.status, stale: render.status === "ready" && renderIsStale(render.references, currentPieces) } : null,
    };
  });
}

export type EarlierBatch = { batchId: string; createdAt: Date; direction: string | null; schemes: SchemeView[] };

// How many earlier proposals a room page lists. Older ones are kept but not shown.
const EARLIER_BATCHES = 12;

// The room's schemes: the most recent batch, the chosen one if it came from an earlier batch, and the earlier
// batches, newest first.
export async function listRoomSchemes(studioId: string, projectId: string, roomId: string): Promise<{ latest: SchemeView[]; chosen: SchemeView | null; earlier: EarlierBatch[] }> {
  const rows = await db
    .select()
    .from(roomSchemes)
    .where(and(eq(roomSchemes.studioId, studioId), eq(roomSchemes.projectId, projectId), eq(roomSchemes.roomId, roomId)))
    .orderBy(desc(roomSchemes.createdAt), asc(roomSchemes.position));
  const latestBatch = rows[0]?.batchId;
  const batchOrder = [...new Set(rows.map((r) => r.batchId))];
  const earlierBatches = batchOrder.slice(1, 1 + EARLIER_BATCHES);
  const shown = rows.filter((r) => r.batchId === latestBatch || earlierBatches.includes(r.batchId) || r.status === "chosen").sort((a, b) => a.position - b.position);
  const views = await build(studioId, shown, false);
  const chosen = views.find((v) => v.status === "chosen" && v.batchId !== latestBatch) ?? null;
  const earlier = earlierBatches.map((batchId) => {
    const schemes = views.filter((v) => v.batchId === batchId);
    return { batchId, createdAt: schemes[0]?.createdAt ?? new Date(0), direction: schemes.find((v) => v.direction)?.direction ?? null, schemes };
  });
  return { latest: views.filter((v) => v.batchId === latestBatch), chosen, earlier };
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
  for (const r of stale) await db.update(roomSchemes).set({ status: "failed", progress: null, error: "This stopped responding. Propose again." }).where(eq(roomSchemes.id, r.id));
  return rows.length > stale.length;
}
