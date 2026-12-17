import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { chooseWithinBudget, cleanPicks, fitsRoom, type BudgetPiece } from "@/lib/schemes/rules";

describe("fitsRoom", () => {
  it("drops pieces wider or deeper than the room's longest wall and keeps unknown sizes", () => {
    expect(fitsRoom({ widthMm: 2400, depthMm: 900 }, 3000)).toBe(true);
    expect(fitsRoom({ widthMm: 3200, depthMm: 900 }, 3000)).toBe(false);
    expect(fitsRoom({ widthMm: null, depthMm: null }, 3000)).toBe(true);
    expect(fitsRoom({ widthMm: 9000, depthMm: 900 }, null)).toBe(true);
  });
});

describe("cleanPicks", () => {
  it("keeps only candidates that were offered, never the same product twice, and caps alternatives at three", () => {
    const offered = [["a1", "a2", "a3", "a4", "a5"], ["b1", "b2"]];
    const picks = cleanPicks(
      [
        { piece: 1, best: 2, alternatives: [2, 1, 9, 3, 4, 5], fit: 140, reason: " Oak, like the pins. " },
        { piece: 2, best: 7, alternatives: [1], fit: 60, reason: "x" },
        { piece: 5, best: 1, alternatives: [], fit: 50, reason: "not a piece" },
      ],
      offered,
    );
    expect(picks[0]).toEqual({ best: "a2", alternatives: ["a1", "a3", "a4"], fit: 100, reason: "Oak, like the pins." });
    // An invented candidate number is never used. The first real alternative takes its place.
    expect(picks[1]).toEqual({ best: "b1", alternatives: [], fit: 60, reason: "x" });
  });
  it("leaves a piece empty when the AI gave nothing usable", () => {
    expect(cleanPicks([], [["a1"]])[0]).toBeNull();
  });
});

const piece = (id: string, options: [string, number, number, number][], extra: Partial<BudgetPiece> = {}): BudgetPiece => ({
  id,
  quantity: 1,
  lockedVariantId: null,
  bestVariantId: options[0]?.[0] ?? null,
  options: options.map(([variantId, sellCents, marginCents, fit]) => ({ variantId, sellCents, marginCents, fit })),
  ...extra,
});

describe("chooseWithinBudget", () => {
  it("keeps the AI's best picks when they fit the budget", () => {
    const pieces = [piece("bed", [["bed-a", 300000, 90000, 90], ["bed-b", 200000, 60000, 70]]), piece("rug", [["rug-a", 100000, 30000, 85]])];
    expect(chooseWithinBudget(pieces, 500000)).toEqual({ bed: "bed-a", rug: "rug-a" });
    expect(chooseWithinBudget(pieces, null)).toEqual({ bed: "bed-a", rug: "rug-a" });
  });
  it("brings the scheme within budget when the best picks are over it", () => {
    const pieces = [piece("bed", [["bed-a", 300000, 90000, 90], ["bed-b", 200000, 60000, 70]]), piece("rug", [["rug-a", 150000, 30000, 85], ["rug-b", 80000, 20000, 75]])];
    const chosen = chooseWithinBudget(pieces, 300000);
    const spend = pieces.reduce((sum, p) => sum + (p.options.find((o) => o.variantId === chosen[p.id])?.sellCents ?? 0), 0);
    expect(spend).toBeLessThanOrEqual(300000);
    expect(chosen.bed).not.toBeNull();
  });
  it("never changes a locked piece", () => {
    const pieces = [piece("bed", [["bed-a", 300000, 90000, 90], ["bed-b", 200000, 60000, 70]], { lockedVariantId: "bed-a" }), piece("rug", [["rug-a", 150000, 30000, 85], ["rug-b", 80000, 20000, 75]])];
    expect(chooseWithinBudget(pieces, 400000).bed).toBe("bed-a");
  });
  it("counts quantity", () => {
    const pieces = [piece("lamp", [["lamp-a", 60000, 20000, 90], ["lamp-b", 30000, 10000, 80]], { quantity: 2 })];
    expect(chooseWithinBudget(pieces, 100000).lamp).toBe("lamp-b");
  });
});
