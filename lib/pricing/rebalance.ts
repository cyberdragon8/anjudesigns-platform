// Budget Rebalancer: chooses which selected products to swap for cheaper ones so that a target saving is
// reached with the least change in look. Pure and deterministic. All money is integer cents, and nothing here
// is ever worked out by a model.
//
// Each item (slot) either keeps its current product or takes one cheaper candidate. Every candidate carries a
// look match from 0 to 100 against the product it would replace. This is a multiple choice knapsack solved
// exactly on a grid of saving levels: first per room, then across rooms. Savings are rounded DOWN to the grid
// and targets rounded UP, so a plan can save slightly more than was asked but never less than it claims.

export type SwapCandidate = {
  id: string;
  // What one costs the client, on the same GST basis as the budget.
  sellCents: number;
  // Studio margin on the candidate as a share of its sale price, in basis points. Null when it cannot be worked out.
  marginBps: number | null;
  // How closely it looks like the current product, 0 to 100.
  look: number;
};

export type SwapSlot = {
  id: string;
  roomId: string;
  quantity: number;
  // What one of the current product costs the client, on the same GST basis as the budget.
  currentSellCents: number;
  // A locked selection is never changed.
  locked: boolean;
  // The client has approved the current product. Left alone unless the designer chooses to include approved items.
  approved: boolean;
  candidates: SwapCandidate[];
};

export type RebalanceSettings = {
  targetSavingCents: number;
  // Rooms whose items may change. Null means every room.
  roomIds?: string[] | null;
  // A saving each room must reach on its own, for rooms that are over their own budget.
  roomMinSavingCents?: Record<string, number>;
  // Candidates earning less than this share of their sale price are never proposed.
  minMarginBps?: number | null;
  includeApproved?: boolean;
  // Swaps already accepted by the designer: slot id to candidate id. Kept as they are and counted towards the target.
  forced?: Record<string, string>;
  // Items the designer has skipped. Left alone.
  excludeSlotIds?: string[];
};

export type ProposedSwap = { slotId: string; candidateId: string; savingCents: number; look: number };

export type RebalanceResult = {
  swaps: ProposedSwap[];
  savingCents: number;
  // False when even the largest possible saving falls short. The swaps are then the ones that save the most.
  reachesTarget: boolean;
};

const INF = Number.POSITIVE_INFINITY;
// Number of saving levels. A $20 target is tracked to the cent, a $20,000 target in $10 steps.
const GRID = 2000;

/** The saving from one swap, for the whole quantity. */
export const swapSaving = (slot: Pick<SwapSlot, "currentSellCents" | "quantity">, candidate: Pick<SwapCandidate, "sellCents">) => (slot.currentSellCents - candidate.sellCents) * slot.quantity;

// The cost of a swap is how far its look is from the current product. One extra point per swap means that of
// two plans with the same look, the one that changes fewer items wins.
const lookLoss = (candidate: SwapCandidate) => Math.round((100 - Math.max(0, Math.min(100, candidate.look))) * 100) + 1;

/** May this item be changed at all under the settings? Locked items never. Approved items only when asked. */
export function slotInPlay(slot: SwapSlot, settings: RebalanceSettings): boolean {
  if (slot.locked) return false;
  if (slot.approved && !settings.includeApproved) return false;
  if (settings.roomIds && !settings.roomIds.includes(slot.roomId)) return false;
  if (settings.excludeSlotIds?.includes(slot.id)) return false;
  return true;
}

/**
 * The candidates that may be proposed for an item: cheaper than the current product, and earning at least the
 * minimum margin when one is set. Best look first, then the larger saving, then by id so the order never varies.
 */
export function eligibleCandidates(slot: SwapSlot, settings: RebalanceSettings): SwapCandidate[] {
  if (!slotInPlay(slot, settings)) return [];
  const min = settings.minMarginBps ?? null;
  return slot.candidates
    .filter((c) => c.sellCents < slot.currentSellCents && (min == null || (c.marginBps != null && c.marginBps >= min)))
    .sort((a, b) => b.look - a.look || a.sellCents - b.sellCents || a.id.localeCompare(b.id));
}

type Choice = { candidate: SwapCandidate; saving: number; units: number; loss: number };
type SlotPlan = { slot: SwapSlot; choices: Choice[]; mustSwap: boolean };

// For one room: least look loss for each saving level, where the level is capped at `cap` ("at least this much").
function roomTable(plans: SlotPlan[], cap: number) {
  let best = new Float64Array(cap + 1).fill(INF);
  best[0] = 0;
  const from: Int32Array[] = [];
  const pick: Int32Array[] = [];
  for (const plan of plans) {
    const next = new Float64Array(cap + 1).fill(INF);
    const cameFrom = new Int32Array(cap + 1).fill(-1);
    const chose = new Int32Array(cap + 1).fill(-1);
    for (let s = 0; s <= cap; s++) {
      if (best[s] === INF) continue;
      // Keep the current product, unless this swap was already accepted.
      if (!plan.mustSwap && best[s] < next[s]) {
        next[s] = best[s];
        cameFrom[s] = s;
        chose[s] = -1;
      }
      for (let i = 0; i < plan.choices.length; i++) {
        const to = Math.min(cap, s + plan.choices[i].units);
        const loss = best[s] + plan.choices[i].loss;
        if (loss < next[to]) {
          next[to] = loss;
          cameFrom[to] = s;
          chose[to] = i;
        }
      }
    }
    best = next;
    from.push(cameFrom);
    pick.push(chose);
  }
  return { best, from, pick };
}

/**
 * Picks the set of swaps that reaches the target saving with the least change in look.
 *
 * Never changes a locked item, an approved item (unless included), an item outside the rooms in play or a
 * skipped item, and never proposes a candidate under the minimum margin. When the target cannot be reached,
 * returns the swaps that save the most and says so.
 */
export function rebalance(slots: SwapSlot[], settings: RebalanceSettings): RebalanceResult {
  const forced = settings.forced ?? {};
  const plans: SlotPlan[] = [];
  for (const slot of slots) {
    const forcedId = forced[slot.id];
    // An accepted swap is kept exactly, whatever the other settings now say. It was the designer's decision.
    const forcedCandidate = forcedId ? slot.candidates.find((c) => c.id === forcedId && c.sellCents < slot.currentSellCents) : undefined;
    const candidates = forcedCandidate && !slot.locked ? [forcedCandidate] : eligibleCandidates(slot, settings);
    if (!candidates.length) continue;
    plans.push({ slot, mustSwap: Boolean(forcedCandidate && !slot.locked), choices: candidates.map((candidate) => ({ candidate, saving: swapSaving(slot, candidate), units: 0, loss: lookLoss(candidate) })) });
  }

  const roomIds = [...new Set(plans.map((p) => p.slot.roomId))];
  const roomMin = (roomId: string) => Math.max(0, settings.roomMinSavingCents?.[roomId] ?? 0);
  // A room with a minimum but nothing that can change makes the target unreachable.
  const stuckRooms = Object.entries(settings.roomMinSavingCents ?? {}).some(([roomId, min]) => min > 0 && !roomIds.includes(roomId) && (!settings.roomIds || settings.roomIds.includes(roomId)));
  const target = Math.max(0, settings.targetSavingCents, roomIds.reduce((sum, id) => sum + roomMin(id), 0));

  const finish = (chosen: Map<string, Choice>, reachesTarget: boolean): RebalanceResult => {
    const swaps = plans.flatMap((p) => {
      const c = chosen.get(p.slot.id);
      return c ? [{ slotId: p.slot.id, candidateId: c.candidate.id, savingCents: c.saving, look: c.candidate.look }] : [];
    });
    return { swaps, savingCents: swaps.reduce((sum, s) => sum + s.savingCents, 0), reachesTarget };
  };

  // The most that could be saved: every item takes its cheapest candidate.
  const mostSaving = () => {
    const chosen = new Map<string, Choice>();
    for (const plan of plans) chosen.set(plan.slot.id, plan.choices.reduce((a, b) => (b.saving > a.saving || (b.saving === a.saving && b.loss < a.loss) ? b : a)));
    return chosen;
  };

  if (target === 0) {
    const chosen = new Map<string, Choice>();
    for (const plan of plans) if (plan.mustSwap) chosen.set(plan.slot.id, plan.choices[0]);
    return finish(chosen, !stuckRooms);
  }

  const unit = Math.max(1, Math.ceil(target / GRID));
  const cap = Math.ceil(target / unit);
  for (const plan of plans) for (const choice of plan.choices) choice.units = Math.floor(choice.saving / unit);

  const tables = roomIds.map((roomId) => {
    const roomPlans = plans.filter((p) => p.slot.roomId === roomId);
    return { roomId, roomPlans, minUnits: Math.min(cap, Math.ceil(roomMin(roomId) / unit)), ...roomTable(roomPlans, cap) };
  });

  // Across rooms: least look loss for each total saving level, with every room meeting its own minimum.
  let total = new Float64Array(cap + 1).fill(INF);
  total[0] = 0;
  const totalFrom: Int32Array[] = [];
  const roomLevel: Int32Array[] = [];
  for (const table of tables) {
    const next = new Float64Array(cap + 1).fill(INF);
    const cameFrom = new Int32Array(cap + 1).fill(-1);
    const level = new Int32Array(cap + 1).fill(-1);
    for (let s = table.minUnits; s <= cap; s++) {
      if (table.best[s] === INF) continue;
      for (let a = 0; a <= cap; a++) {
        if (total[a] === INF) continue;
        const to = Math.min(cap, a + s);
        const loss = total[a] + table.best[s];
        if (loss < next[to]) {
          next[to] = loss;
          cameFrom[to] = a;
          level[to] = s;
        }
      }
    }
    total = next;
    totalFrom.push(cameFrom);
    roomLevel.push(level);
  }

  if (stuckRooms || total[cap] === INF) return finish(mostSaving(), false);

  // Walk back through the tables to recover the choices.
  const chosen = new Map<string, Choice>();
  let at = cap;
  for (let r = tables.length - 1; r >= 0; r--) {
    const table = tables[r];
    let s = roomLevel[r][at];
    at = totalFrom[r][at];
    for (let i = table.roomPlans.length - 1; i >= 0; i--) {
      const index = table.pick[i][s];
      if (index >= 0) chosen.set(table.roomPlans[i].slot.id, table.roomPlans[i].choices[index]);
      s = table.from[i][s];
    }
  }
  return finish(chosen, true);
}

/**
 * Can the candidate take the place of the current product by size? It must fit the room's longest wall, be no
 * more than a tenth wider or deeper than the current product, and be at least three fifths of its width, so a
 * sofa is not swapped for an armchair. A size that is not listed is not held against it.
 */
export function sizeCompatible(current: { widthMm: number | null; depthMm: number | null }, candidate: { widthMm: number | null; depthMm: number | null }, longestWallMm: number | null): boolean {
  if (longestWallMm && ((candidate.widthMm ?? 0) > longestWallMm || (candidate.depthMm ?? 0) > longestWallMm)) return false;
  if (current.widthMm && candidate.widthMm) {
    if (candidate.widthMm * 10 > current.widthMm * 11) return false;
    if (candidate.widthMm * 5 < current.widthMm * 3) return false;
  }
  if (current.depthMm && candidate.depthMm && candidate.depthMm * 10 > current.depthMm * 11) return false;
  return true;
}

/** How alike two style vectors are, from 0 to 100. Zero when either is missing or they differ in length. */
export function lookMatch(a: number[] | null | undefined, b: number[] | null | undefined): number {
  if (!a || !b || a.length !== b.length || !a.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (!na || !nb) return 0;
  return Math.round(Math.max(0, Math.min(1, dot / Math.sqrt(na * nb))) * 100);
}
