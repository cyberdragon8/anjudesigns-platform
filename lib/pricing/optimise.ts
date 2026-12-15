// Chooses one product per slot to earn the most margin without going over budget. Pure and deterministic.
//
// Each room may have its own budget, and the project has one overall. This is a multiple choice knapsack
// solved exactly on a grid of spend levels: first per room, then across rooms. Spend is rounded UP to the
// grid, so a plan can come in slightly under what was possible but never over budget.

export type OptOption = { id: string; sellCents: number; marginCents: number; fit: number };
export type OptSlot = { id: string; quantity: number; lockedOptionId: string | null; options: OptOption[] };
export type OptRoom = { id: string; budgetCents: number | null; slots: OptSlot[] };

export type OptResult = {
  // slot id to chosen option id. A slot is absent when nothing suitable fits.
  choices: Record<string, string>;
  unfilled: string[];
  sellCents: number;
  marginCents: number;
  feasible: boolean;
};

const NEG = -Infinity;
// Fit breaks ties between plans with equal margin. Kept far smaller than one cent of margin.
const value = (o: OptOption, qty: number) => o.marginCents * qty * 1000 + o.fit;

type Curve = { best: Float64Array; pick: Int32Array[] };

// best[b] is the highest value achievable in this room spending at most b grid units.
function roomCurve(room: OptRoom, unit: number, cap: number, minFit: number): { curve: Curve; candidates: OptOption[][]; skippable: boolean[] } {
  const limit = Math.min(cap, room.budgetCents == null ? cap : Math.floor(room.budgetCents / unit));
  let best = new Float64Array(limit + 1).fill(0);
  const pick: Int32Array[] = [];
  const candidates: OptOption[][] = [];
  const skippable: boolean[] = [];

  for (const slot of room.slots) {
    const locked = slot.lockedOptionId ? slot.options.find((o) => o.id === slot.lockedOptionId) : undefined;
    const options = locked ? [locked] : slot.options.filter((o) => o.fit >= minFit);
    // A locked slot must be bought. Any other slot may be left empty when nothing fits the budget.
    const canSkip = !locked;
    candidates.push(options);
    skippable.push(canSkip);

    const next = new Float64Array(limit + 1).fill(NEG);
    const chosen = new Int32Array(limit + 1).fill(-2);
    for (let b = 0; b <= limit; b++) {
      if (canSkip && best[b] > next[b]) {
        next[b] = best[b];
        chosen[b] = -1;
      }
      for (let i = 0; i < options.length; i++) {
        const cost = Math.ceil((options[i].sellCents * slot.quantity) / unit);
        if (cost > b || best[b - cost] === NEG) continue;
        // Filling a slot is always preferred to leaving it empty, so a large bonus is added per filled slot.
        const v = best[b - cost] + value(options[i], slot.quantity) + FILL_BONUS;
        if (v > next[b]) {
          next[b] = v;
          chosen[b] = i;
        }
      }
    }
    best = next;
    pick.push(chosen);
  }
  return { curve: { best, pick }, candidates, skippable };
}

// Larger than any realistic total margin value, so plans are compared first by how many slots they fill.
const FILL_BONUS = 1e15;
// Number of spend levels. A $100,000 budget is tracked in $5 steps.
const GRID = 20000;

export function optimise(rooms: OptRoom[], projectBudgetCents: number | null, minFit = 0): OptResult {
  const allOptions = rooms.flatMap((r) => r.slots.flatMap((s) => s.options.map((o) => o.sellCents * s.quantity)));
  const ceiling = projectBudgetCents ?? rooms.reduce((sum, r) => sum + (r.budgetCents ?? 0), 0) + allOptions.reduce((a, b) => a + b, 0);
  const unit = Math.max(1, Math.ceil(ceiling / GRID));
  const cap = Math.floor(ceiling / unit);

  const perRoom = rooms.map((room) => roomCurve(room, unit, cap, minFit));

  // Combine rooms: total[b] is the best value across the rooms seen so far with total spend at most b.
  let total = new Float64Array(cap + 1).fill(0);
  const split: Int32Array[] = [];
  for (const { curve } of perRoom) {
    const next = new Float64Array(cap + 1).fill(NEG);
    const used = new Int32Array(cap + 1).fill(-1);
    // Only spend levels where the room's best plan actually improves are worth trying.
    const steps: number[] = [];
    for (let spend = 0; spend < curve.best.length; spend++) {
      if (curve.best[spend] !== NEG && (spend === 0 || curve.best[spend] > curve.best[spend - 1])) steps.push(spend);
    }
    for (let b = 0; b <= cap; b++) {
      for (const spend of steps) {
        if (spend > b) break;
        if (total[b - spend] === NEG) continue;
        const v = total[b - spend] + curve.best[spend];
        if (v > next[b]) {
          next[b] = v;
          used[b] = spend;
        }
      }
    }
    total = next;
    split.push(used);
  }

  const result: OptResult = { choices: {}, unfilled: [], sellCents: 0, marginCents: 0, feasible: total[cap] !== NEG };
  if (!result.feasible) return result;

  // Walk back through the tables to recover the choices.
  let remaining = cap;
  for (let r = rooms.length - 1; r >= 0; r--) {
    let b = split[r][remaining];
    remaining -= b;
    const { curve, candidates } = perRoom[r];
    for (let s = rooms[r].slots.length - 1; s >= 0; s--) {
      const slot = rooms[r].slots[s];
      const index = curve.pick[s][b];
      if (index < 0) {
        result.unfilled.push(slot.id);
        continue;
      }
      const option = candidates[s][index];
      result.choices[slot.id] = option.id;
      result.sellCents += option.sellCents * slot.quantity;
      result.marginCents += option.marginCents * slot.quantity;
      b -= Math.ceil((option.sellCents * slot.quantity) / unit);
    }
  }
  result.unfilled.reverse();
  return result;
}
