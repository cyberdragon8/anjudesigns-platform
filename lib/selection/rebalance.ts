import "server-only";
import { and, asc, cosineDistance, eq, inArray, isNotNull, isNull, notIlike, notInArray, sql } from "drizzle-orm";
import { writeSwapReasons } from "@/lib/ai/swap-reasons";
import { productImageSrc } from "@/lib/catalogue/upsert";
import { db } from "@/lib/db";
import { presentationDecisions, presentationSections, presentations, products, productVariants, suppliers } from "@/lib/db/schema";
import { splitGst } from "@/lib/pricing/money";
import { eligibleCandidates, lookMatch, rebalance, sizeCompatible, swapSaving, type RebalanceSettings, type SwapCandidate, type SwapSlot } from "@/lib/pricing/rebalance";
import { sizeText } from "@/lib/presentations/summary";
import { loadPricingRules, type Pricing } from "@/lib/schemes/candidates";
import { againstBudget, optionFigures, type OptionFigures } from "./figures";
import { loadSchedule, type ScheduleOption, type ScheduleRoom, type ScheduleSlot } from "./queries";
import type { SwapAttributes } from "./swap-reason";

// Builds a Budget Rebalancer proposal for a project: finds cheaper products that look like each selected one,
// lets the deterministic optimiser choose the swaps, and has AI write one line on why each keeps the look.
// Nothing is changed here. Every query filters on the studio.

/** How many catalogue products are looked at for each item, and how many alternatives are shown beside a swap. */
const CATALOGUE_LIMIT = 10;
const ALTERNATIVES = 4;

type Project = { id: string; budgetCents: number | null; gstInclusive: boolean };

/** How far the project and each room are over budget, on the budget's own GST basis. Zero when within budget. */
export function overBudget(schedule: { rooms: ScheduleRoom[]; totals: { sellCents: number; sellExGstCents: number } }, project: Pick<Project, "budgetCents" | "gstInclusive">) {
  const spent = project.gstInclusive ? schedule.totals.sellCents : schedule.totals.sellExGstCents;
  const rooms = schedule.rooms.map((room) => {
    const roomSpent = project.gstInclusive ? room.totals.sellCents : room.totals.sellExGstCents;
    return { id: room.id, name: room.name, spentCents: roomSpent, overCents: room.budgetCents == null ? 0 : Math.max(0, roomSpent - room.budgetCents), hasItems: room.slots.some((s) => s.options.some((o) => o.selected)) };
  });
  const projectCents = project.budgetCents == null ? 0 : Math.max(0, spent - project.budgetCents);
  return { projectCents, rooms, suggestedCents: Math.max(projectCents, rooms.reduce((sum, r) => sum + r.overCents, 0)) };
}

/**
 * The items whose selected product the client has approved: the latest answer on the item, or else on its whole
 * section, is an approval of the product selected now. An approval of a product that has since been swapped
 * no longer counts.
 */
export async function clientApprovedSlots(studioId: string, projectId: string, rooms: ScheduleRoom[]): Promise<Set<string>> {
  const rows = await db
    .select({ sectionId: presentationDecisions.sectionId, slotId: presentationDecisions.slotId, decision: presentationDecisions.decision, variantId: presentationDecisions.variantId, createdAt: presentationDecisions.createdAt, roomId: presentationSections.roomId, kind: presentationSections.kind })
    .from(presentationDecisions)
    .innerJoin(presentations, eq(presentationDecisions.presentationId, presentations.id))
    .innerJoin(presentationSections, eq(presentationDecisions.sectionId, presentationSections.id))
    .where(and(eq(presentationDecisions.studioId, studioId), eq(presentations.studioId, studioId), eq(presentations.projectId, projectId)))
    .orderBy(asc(presentationDecisions.createdAt));
  // The latest answer per item, and per items section as a whole.
  const bySlot = new Map<string, (typeof rows)[number]>();
  const byRoom = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    if (row.slotId) bySlot.set(row.slotId, row);
    else if (row.kind === "items" && row.roomId) byRoom.set(row.roomId, row);
  }
  const approved = new Set<string>();
  for (const room of rooms) {
    for (const slot of room.slots) {
      const selected = slot.options.find((o) => o.selected);
      if (!selected) continue;
      const own = bySlot.get(slot.id);
      const section = byRoom.get(room.id);
      const answer = own && section ? (own.createdAt >= section.createdAt ? own : section) : (own ?? section);
      if (answer?.decision === "approved" && (!answer.variantId || answer.variantId === selected.variantId)) approved.add(slot.id);
    }
  }
  return approved;
}

type Raw = {
  variantId: string;
  productId: string;
  title: string;
  supplierName: string;
  imageUrl: string | null;
  figures: OptionFigures;
  size: { widthMm: number | null; depthMm: number | null; heightMm: number | null };
  look: number;
  attrs: SwapAttributes;
};

type ProductLook = { id: string; name: string; productType: string | null; category: string | null; colour: string | null; materials: string | null; styleTags: string[] | null; lookDescription: string | null; lookEmbedding: number[] | null; embedding: number[] | null };

const attrsOf = (p: ProductLook | undefined, name: string): SwapAttributes => ({ name, productType: p?.productType ?? p?.category ?? null, colour: p?.colour ?? null, materials: p?.materials ?? null, styleTags: p?.styleTags ?? [], lookDescription: p?.lookDescription ?? null });
const titleOf = (name: string, variant: string) => (variant === "Standard" ? name : `${name}, ${variant}`);

// How alike two products look: by their look vectors when both have one, otherwise by their text vectors.
function similarity(a: ProductLook | undefined, b: ProductLook | undefined): number | null {
  if (a?.lookEmbedding && b?.lookEmbedding) return lookMatch(a.lookEmbedding, b.lookEmbedding);
  if (a?.embedding && b?.embedding) return lookMatch(a.embedding, b.embedding);
  return null;
}

// Catalogue products of the same kind as the current one, closest in look first. Only real, buyable products:
// placeable, priced, in stock, not discontinued, from an active supplier, and not a swatch or sample.
async function catalogueCandidates(studioId: string, current: ProductLook, slot: ScheduleSlot, pricing: Pricing, excludeProductIds: string[]): Promise<Raw[]> {
  const useLook = Boolean(current.lookEmbedding);
  const vector = current.lookEmbedding ?? current.embedding;
  if (!vector || (!current.productType && !current.category)) return [];
  const column = useLook ? products.lookEmbedding : products.embedding;
  const distance = cosineDistance(column, vector);
  const rows = await db
    .select({ product: products, supplierId: suppliers.id, supplierName: suppliers.name, supplierDiscountBps: suppliers.defaultDiscountBps, distance })
    .from(products)
    .innerJoin(suppliers, eq(products.supplierId, suppliers.id))
    .where(
      and(
        eq(products.studioId, studioId),
        eq(suppliers.active, true),
        eq(products.placeable, true),
        isNull(products.discontinuedAt),
        isNotNull(column),
        current.productType ? eq(products.productType, current.productType) : sql`lower(${products.category}) = lower(${current.category})`,
        excludeProductIds.length ? notInArray(products.id, excludeProductIds) : undefined,
        notIlike(products.name, "%swatch%"),
        notIlike(products.name, "%sample%"),
        sql`exists (select 1 from ${productVariants} v where v.product_id = ${products.id} and v.retail_cents is not null and v.available)`,
      ),
    )
    .orderBy(sql`${distance} asc`, asc(products.name))
    .limit(CATALOGUE_LIMIT);
  if (!rows.length) return [];

  const variants = await db
    .select({ id: productVariants.id, productId: productVariants.productId, name: productVariants.name, retailCents: productVariants.retailCents, tradeCents: productVariants.tradeCents })
    .from(productVariants)
    .where(and(eq(productVariants.studioId, studioId), inArray(productVariants.productId, rows.map((r) => r.product.id)), isNotNull(productVariants.retailCents), eq(productVariants.available, true)))
    .orderBy(asc(productVariants.retailCents));
  // Each product is offered in its lowest priced option that is in stock.
  const cheapest = new Map<string, (typeof variants)[number]>();
  for (const v of variants) if (!cheapest.has(v.productId)) cheapest.set(v.productId, v);

  return rows.flatMap(({ product: p, supplierId, supplierName, supplierDiscountBps, distance: d }) => {
    const v = cheapest.get(p.id);
    if (!v) return [];
    const figures = optionFigures({ retailCents: v.retailCents, tradeCents: v.tradeCents, brand: p.brand, category: p.category, supplierDiscountBps, rules: pricing.rules.filter((r) => r.supplierId === supplierId), policy: pricing.policy, overrideCents: slot.sellOverrideCents });
    return [
      {
        variantId: v.id,
        productId: p.id,
        title: titleOf(p.name, v.name),
        supplierName,
        imageUrl: productImageSrc(p),
        figures,
        size: { widthMm: p.widthMm, depthMm: p.depthMm, heightMm: p.heightMm },
        look: Math.round(Math.max(0, Math.min(1, 1 - Number(d))) * 100),
        attrs: attrsOf(p, p.name),
      },
    ];
  });
}

// One catalogue product by variant, for a swap the designer already accepted that is no longer among the candidates.
async function variantCandidate(studioId: string, variantId: string, current: ProductLook | undefined, slot: ScheduleSlot, pricing: Pricing): Promise<Raw | null> {
  const [row] = await db
    .select({ v: productVariants, p: products, s: suppliers })
    .from(productVariants)
    .innerJoin(products, eq(productVariants.productId, products.id))
    .innerJoin(suppliers, eq(products.supplierId, suppliers.id))
    .where(and(eq(productVariants.studioId, studioId), eq(productVariants.id, variantId), eq(productVariants.available, true), isNull(products.discontinuedAt)))
    .limit(1);
  if (!row) return null;
  const { v, p, s } = row;
  const figures = optionFigures({ retailCents: v.retailCents, tradeCents: v.tradeCents, brand: p.brand, category: p.category, supplierDiscountBps: s.defaultDiscountBps, rules: pricing.rules.filter((r) => r.supplierId === s.id), policy: pricing.policy, overrideCents: slot.sellOverrideCents });
  return { variantId: v.id, productId: p.id, title: titleOf(p.name, v.name), supplierName: s.name, imageUrl: productImageSrc(p), figures, size: { widthMm: p.widthMm, depthMm: p.depthMm, heightMm: p.heightMm }, look: similarity(current, p) ?? 0, attrs: attrsOf(p, p.name) };
}

export type RebalanceOption = {
  variantId: string;
  title: string;
  supplierName: string;
  imageUrl: string | null;
  // What the client pays for one, including GST.
  sellCents: number;
  // The saving for the whole quantity, on the budget's GST basis.
  savingCents: number;
  look: number;
  size: string | null;
  reason: string;
  // Studio margin for the whole quantity, before GST. Only present for people who may see costs.
  marginCents?: number | null;
};

export type RebalanceSwap = {
  slotId: string;
  slotName: string;
  roomId: string;
  roomName: string;
  quantity: number;
  approved: boolean;
  // True when the designer accepted this swap before asking again.
  kept: boolean;
  current: { title: string; supplierName: string; imageUrl: string | null; sellCents: number; size: string | null; marginCents?: number | null };
  // The proposed product first, then others to show instead.
  options: RebalanceOption[];
};

export type RebalanceProposal = {
  targetCents: number;
  savingCents: number;
  reachesTarget: boolean;
  swaps: RebalanceSwap[];
  // Items left alone because the client has approved them.
  approvedHeld: number;
  // Items left alone because they are locked.
  lockedHeld: number;
};

export type RebalanceRequest = {
  targetSavingCents: number;
  roomIds: string[];
  minMarginBps: number | null;
  includeApproved: boolean;
  keepRoomBudgets: boolean;
  keep: { slotId: string; variantId: string }[];
  skipSlotIds: string[];
};

const marginBps = (figures: OptionFigures) => {
  if (figures.sellCents == null || figures.marginExGstCents == null) return null;
  const exGst = splitGst(figures.sellCents, true).exGst;
  return exGst > 0 ? Math.round((figures.marginExGstCents * 10000) / exGst) : null;
};

async function inBatches<T, R>(items: T[], size: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(work))));
  return out;
}

export async function buildRebalance(studioId: string, project: Project, request: RebalanceRequest, canSeeCosts: boolean): Promise<RebalanceProposal> {
  const [schedule, rules] = await Promise.all([loadSchedule(studioId, project.id), loadPricingRules(studioId)]);
  const pricing: Pricing = { rules, policy: schedule.policy };
  const approved = await clientApprovedSlots(studioId, project.id, schedule.rooms);
  const forced = Object.fromEntries(request.keep.map((k) => [k.slotId, k.variantId]));
  const roomIds = request.roomIds.length ? request.roomIds : null;
  // A minimum margin is only honoured for people who may see costs, so it cannot be used to probe for them.
  const minMarginBps = canSeeCosts ? request.minMarginBps : null;

  const over = overBudget(schedule, project);
  const settings: RebalanceSettings = {
    targetSavingCents: request.targetSavingCents,
    roomIds,
    minMarginBps,
    includeApproved: request.includeApproved,
    forced,
    excludeSlotIds: request.skipSlotIds,
    roomMinSavingCents: request.keepRoomBudgets ? Object.fromEntries(over.rooms.filter((r) => r.overCents > 0 && (!roomIds || roomIds.includes(r.id))).map((r) => [r.id, r.overCents])) : {},
  };

  type Entry = { room: ScheduleRoom; slot: ScheduleSlot; selected: ScheduleOption; base: SwapSlot };
  const entries: Entry[] = schedule.rooms.flatMap((room) =>
    room.slots.flatMap((slot) => {
      const selected = slot.options.find((o) => o.selected);
      if (!selected || selected.figures.sellCents == null) return [];
      const base: SwapSlot = { id: slot.id, roomId: room.id, quantity: slot.quantity, currentSellCents: againstBudget(selected.figures.sellCents, project.gstInclusive), locked: selected.locked, approved: approved.has(slot.id), candidates: [] };
      return [{ room, slot, selected, base }];
    }),
  );
  // Only items that may change, or that carry an accepted swap, are worth finding candidates for.
  const open = entries.filter((e) => !e.base.locked && (forced[e.slot.id] || ((!roomIds || roomIds.includes(e.room.id)) && !request.skipSlotIds.includes(e.slot.id) && (request.includeApproved || !e.base.approved))));

  const productIds = [...new Set(open.flatMap((e) => e.slot.options.map((o) => o.productId)))];
  const lookRows: ProductLook[] = productIds.length
    ? await db
        .select({ id: products.id, name: products.name, productType: products.productType, category: products.category, colour: products.colour, materials: products.materials, styleTags: products.styleTags, lookDescription: products.lookDescription, lookEmbedding: products.lookEmbedding, embedding: products.embedding })
        .from(products)
        .where(and(eq(products.studioId, studioId), inArray(products.id, productIds)))
    : [];
  const looks = new Map(lookRows.map((p) => [p.id, p]));

  const raws = new Map<string, Raw[]>();
  await inBatches(open, 6, async (e) => {
    const current = looks.get(e.selected.productId);
    const longestWall = Math.max(e.room.lengthMm ?? 0, e.room.widthMm ?? 0) || null;
    // Products already being considered for the item. The designer put them there, so they are not size checked again.
    const existing: Raw[] = e.slot.options
      .filter((o) => !o.selected && o.available && !o.discontinued && o.figures.sellCents != null)
      .map((o) => ({
        variantId: o.variantId,
        productId: o.productId,
        title: titleOf(o.productName, o.variantName),
        supplierName: o.supplierName,
        imageUrl: o.imageUrl,
        figures: o.figures,
        size: { widthMm: o.widthMm, depthMm: o.depthMm, heightMm: o.heightMm },
        // With no vectors to compare, the nearest thing known is how close the two style fit scores are.
        look: similarity(current, looks.get(o.productId)) ?? Math.max(0, 100 - Math.abs(e.selected.fitScore - o.fitScore)),
        attrs: attrsOf(looks.get(o.productId), o.productName),
      }));
    const found = current ? await catalogueCandidates(studioId, current, e.slot, pricing, e.slot.options.map((o) => o.productId)) : [];
    const list = [...existing, ...found.filter((c) => sizeCompatible(e.selected, c.size, longestWall))];
    const kept = forced[e.slot.id];
    if (kept && !list.some((c) => c.variantId === kept)) {
      const extra = await variantCandidate(studioId, kept, current, e.slot, pricing);
      if (extra) list.push(extra);
    }
    raws.set(e.slot.id, list.filter((c) => c.figures.sellCents != null));
  });

  const toCandidate = (raw: Raw): SwapCandidate => ({ id: raw.variantId, sellCents: againstBudget(raw.figures.sellCents!, project.gstInclusive), marginBps: marginBps(raw.figures), look: raw.look });
  const swapSlots: SwapSlot[] = entries.map((e) => ({ ...e.base, candidates: (raws.get(e.slot.id) ?? []).map(toCandidate) }));
  const result = rebalance(swapSlots, settings);

  const swaps = result.swaps.flatMap((swap) => {
    const entry = entries.find((e) => e.slot.id === swap.slotId);
    const slot = swapSlots.find((s) => s.id === swap.slotId);
    const list = raws.get(swap.slotId) ?? [];
    const chosen = list.find((c) => c.variantId === swap.candidateId);
    if (!entry || !slot || !chosen) return [];
    const others = eligibleCandidates(slot, { ...settings, forced: {} })
      .filter((c) => c.id !== swap.candidateId)
      .slice(0, ALTERNATIVES)
      .flatMap((c) => list.find((r) => r.variantId === c.id) ?? []);
    return [{ entry, slot, options: [chosen, ...others] }];
  });

  const currentAttrs = (e: Entry) => attrsOf(looks.get(e.selected.productId), e.selected.productName);
  const pairs = swaps.flatMap((s) => s.options.map((o) => ({ item: s.entry.slot.name, current: currentAttrs(s.entry), proposed: o.attrs })));
  const reasons = await writeSwapReasons(pairs);
  let at = 0;

  const margin = (figures: OptionFigures, quantity: number) => (canSeeCosts ? { marginCents: figures.marginExGstCents == null ? null : figures.marginExGstCents * quantity } : {});
  return {
    targetCents: request.targetSavingCents,
    savingCents: result.savingCents,
    reachesTarget: result.reachesTarget,
    approvedHeld: request.includeApproved ? 0 : entries.filter((e) => e.base.approved && !e.base.locked && (!roomIds || roomIds.includes(e.room.id))).length,
    lockedHeld: entries.filter((e) => e.base.locked && (!roomIds || roomIds.includes(e.room.id))).length,
    swaps: swaps.map(({ entry, slot, options }) => ({
      slotId: entry.slot.id,
      slotName: entry.slot.name,
      roomId: entry.room.id,
      roomName: entry.room.name,
      quantity: entry.slot.quantity,
      approved: entry.base.approved,
      kept: Boolean(forced[entry.slot.id]),
      current: {
        title: titleOf(entry.selected.productName, entry.selected.variantName),
        supplierName: entry.selected.supplierName,
        imageUrl: entry.selected.imageUrl,
        sellCents: entry.selected.figures.sellCents!,
        size: sizeText(entry.selected),
        ...margin(entry.selected.figures, entry.slot.quantity),
      },
      options: options.map((o) => ({
        variantId: o.variantId,
        title: o.title,
        supplierName: o.supplierName,
        imageUrl: o.imageUrl,
        sellCents: o.figures.sellCents!,
        savingCents: swapSaving(slot, { sellCents: againstBudget(o.figures.sellCents!, project.gstInclusive) }),
        look: o.look,
        size: sizeText(o.size),
        reason: reasons[at++] ?? "A close match in style to the current piece, for less.",
        ...margin(o.figures, entry.slot.quantity),
      })),
    })),
  };
}
