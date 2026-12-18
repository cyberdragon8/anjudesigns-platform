import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { chooseWithinBudget, cleanPicks, fitsRoom, type BudgetPiece } from "@/lib/schemes/rules";
import { compareRows, differenceFromCheapest, formatDelta, pollDelay, priceDelta, renderIsStale, stateSignature, stillWorking, swapDeltas } from "@/lib/schemes/compare";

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

describe("price deltas", () => {
  it("gives the change from the current piece, for its quantity", () => {
    expect(priceDelta(100000, 112000)).toBe(12000);
    expect(priceDelta(100000, 92000)).toBe(-8000);
    expect(priceDelta(50000, 60000, 2)).toBe(20000);
    expect(priceDelta(null, 60000)).toBeNull();
    expect(priceDelta(60000, null)).toBeNull();
  });
  it("reads as plus or minus dollars", () => {
    expect(formatDelta(12000)).toBe("+$120");
    expect(formatDelta(-8000)).toBe("-$80");
    expect(formatDelta(-8050)).toBe("-$80.50");
    expect(formatDelta(0)).toBe("Same price");
  });
  it("gives price and margin changes, and none when there is no current product", () => {
    expect(swapDeltas({ sellCents: 100000, marginExGstCents: 30000 }, { sellCents: 112000, marginExGstCents: 34000 }, 1)).toEqual({ price: 12000, margin: 4000 });
    expect(swapDeltas(null, { sellCents: 112000, marginExGstCents: 34000 }, 1)).toEqual({ price: null, margin: null });
  });
  it("measures each total against the cheapest", () => {
    expect(differenceFromCheapest([500000, 420000, 610000])).toEqual([80000, 0, 190000]);
    expect(differenceFromCheapest([])).toEqual([]);
  });
});

describe("renderIsStale", () => {
  const ref = (variantId: string | undefined, productName: string) => ({ variantId, productName });
  it("is current when the render shows exactly the scheme's products", () => {
    expect(renderIsStale([ref("a", "Linen Armchair"), ref("b", "Wool Rug")], [{ variantId: "b", productName: "Wool Rug" }, { variantId: "a", productName: "Linen Armchair" }])).toBe(false);
  });
  it("is out of date after a swap, a removal or an addition", () => {
    const refs = [ref("a", "Linen Armchair"), ref("b", "Wool Rug")];
    expect(renderIsStale(refs, [{ variantId: "c", productName: "Leather Armchair" }, { variantId: "b", productName: "Wool Rug" }])).toBe(true);
    expect(renderIsStale(refs, [{ variantId: "a", productName: "Linen Armchair" }, { variantId: null, productName: null }])).toBe(true);
    expect(renderIsStale(refs, [{ variantId: "a", productName: "Linen Armchair" }, { variantId: "b", productName: "Wool Rug" }, { variantId: "d", productName: "Floor Lamp" }])).toBe(true);
  });
  it("ignores pieces with nothing chosen", () => {
    expect(renderIsStale([ref("a", "Linen Armchair")], [{ variantId: "a", productName: "Linen Armchair" }, { variantId: null, productName: null }])).toBe(false);
  });
  it("falls back to product names for renders made before variants were recorded", () => {
    const old = [ref(undefined, "Linen Armchair")];
    expect(renderIsStale(old, [{ variantId: "a", productName: "linen armchair " }])).toBe(false);
    expect(renderIsStale(old, [{ variantId: "c", productName: "Leather Armchair" }])).toBe(true);
  });
  it("never calls a render with no recorded products out of date", () => {
    expect(renderIsStale([], [{ variantId: "a", productName: "Linen Armchair" }])).toBe(false);
  });
});

describe("compareRows", () => {
  const p = (id: string, name: string, productType: string) => ({ id, name, productType });
  it("lines up pieces by name, then by type, keeping first seen order", () => {
    const rows = compareRows([
      { id: "s1", pieces: [p("1a", "Sofa", "sofa"), p("1b", "Rug", "rug")] },
      { id: "s2", pieces: [p("2a", "rug", "rug"), p("2b", "Three Seat Sofa", "sofa"), p("2c", "Floor Lamp", "floor_lamp")] },
    ]);
    expect(rows.map((r) => r.name)).toEqual(["Sofa", "Rug", "Floor Lamp"]);
    expect(rows[0].cells.map((c) => c?.id ?? null)).toEqual(["1a", "2b"]);
    expect(rows[1].cells.map((c) => c?.id ?? null)).toEqual(["1b", "2a"]);
    expect(rows[2].cells.map((c) => c?.id ?? null)).toEqual([null, "2c"]);
  });
  it("keeps two pieces of the same type apart when both are named", () => {
    const rows = compareRows([
      { id: "s1", pieces: [p("1a", "Bedside Table", "side_table"), p("1b", "Side Table", "side_table")] },
      { id: "s2", pieces: [p("2a", "Side Table", "side_table"), p("2b", "Bedside Table", "side_table")] },
    ]);
    expect(rows.map((r) => r.cells.map((c) => c?.id))).toEqual([["1a", "2b"], ["1b", "2a"]]);
  });
});

describe("live progress", () => {
  const state = (id: string, status: "proposing" | "ready", progress: string | null = null, rendering = false) => ({ id, status, progress, rendering });
  it("counts a scheme as working while proposing, rendering or still reporting progress", () => {
    expect(stillWorking(state("a", "proposing"))).toBe(true);
    expect(stillWorking(state("a", "ready", null, true))).toBe(true);
    expect(stillWorking(state("a", "ready", "Rendering the room"))).toBe(true);
    expect(stillWorking(state("a", "ready"))).toBe(false);
  });
  it("changes signature when a status changes, not when only the progress words change", () => {
    const before = stateSignature([state("a", "proposing", "Planning the room"), state("b", "proposing", "Planning the room")]);
    expect(stateSignature([state("b", "proposing", "Checking the budget"), state("a", "proposing", "Choosing the sofa (3 of 9)")])).toBe(before);
    expect(stateSignature([state("a", "ready", "Rendering the room"), state("b", "proposing", "Planning the room")])).not.toBe(before);
  });
  it("asks every 2 seconds for a minute, then every 6", () => {
    expect(pollDelay(0)).toBe(2000);
    expect(pollDelay(59_000)).toBe(2000);
    expect(pollDelay(61_000)).toBe(6000);
  });
});
