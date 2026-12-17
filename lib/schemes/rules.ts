import { optimise } from "@/lib/pricing/optimise";

// Pure rules for building a scheme. Kept apart from the database and the AI so they can be tested.

// A piece wider or deeper than the room's longest wall cannot fit. Unknown sizes are kept.
export const fitsRoom = (p: { widthMm: number | null; depthMm: number | null }, maxSizeMm: number | null) => !maxSizeMm || ((p.widthMm ?? 0) <= maxSizeMm && (p.depthMm ?? 0) <= maxSizeMm);

export type RawPick = { piece: number; best: number; alternatives: number[]; fit: number; reason: string };
export type CleanPick = { best: string; alternatives: string[]; fit: number; reason: string } | null;

// Turns the AI's numbered answer into product variant ids. Numbers are 1 based, as shown to the AI.
// Anything that was not offered is dropped, so the AI can only ever choose a real catalogue product.
export function cleanPicks(raw: RawPick[], offered: string[][]): CleanPick[] {
  return offered.map((candidates, i) => {
    const pick = raw.find((p) => p.piece === i + 1);
    if (!pick) return null;
    const at = (n: number) => (Number.isInteger(n) && n >= 1 && n <= candidates.length ? candidates[n - 1] : null);
    const order = [...new Set([pick.best, ...pick.alternatives].map(at).filter((v): v is string => v != null))];
    if (!order.length) return null;
    return { best: order[0], alternatives: order.slice(1, 4), fit: Math.max(0, Math.min(100, Math.round(pick.fit))), reason: pick.reason.trim().slice(0, 300) };
  });
}

export type BudgetPiece = {
  id: string;
  quantity: number;
  lockedVariantId: string | null;
  bestVariantId: string | null;
  // sellCents is what counts against the budget for one.
  options: { variantId: string; sellCents: number; marginCents: number; fit: number }[];
};

// Chooses a product for each piece. The AI's best pick wins whenever the whole scheme fits the budget.
// If it does not, the deterministic optimiser chooses among the shortlisted products to fit the budget,
// earning the most margin, and never changes a locked piece. A piece may end up empty if nothing fits.
export function chooseWithinBudget(pieces: BudgetPiece[], budgetCents: number | null): Record<string, string | null> {
  const preferred = Object.fromEntries(pieces.map((p) => [p.id, p.lockedVariantId ?? p.bestVariantId]));
  const spend = pieces.reduce((sum, p) => sum + (p.options.find((o) => o.variantId === preferred[p.id])?.sellCents ?? 0) * p.quantity, 0);
  if (budgetCents == null || spend <= budgetCents) return preferred;

  const result = optimise(
    [
      {
        id: "room",
        budgetCents,
        slots: pieces.map((p) => ({ id: p.id, quantity: p.quantity, lockedOptionId: p.lockedVariantId, options: p.options.map((o) => ({ id: o.variantId, sellCents: o.sellCents, marginCents: o.marginCents, fit: o.fit })) })),
      },
    ],
    budgetCents,
    0,
  );
  return Object.fromEntries(pieces.map((p) => [p.id, result.choices[p.id] ?? null]));
}
