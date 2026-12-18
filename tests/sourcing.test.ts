import { describe, expect, it } from "vitest";
import { alertEffect, alertsForChange, deltaWords, isOrdered, type PricingContext } from "@/lib/sourcing/alerts";
import { checkFit, faceFits, fitSentence, openingsFor, summariseFit, TIGHT_MM, type Opening } from "@/lib/sourcing/fit";
import { actionsFrom, daysOverdue, nextSampleLabel, sampleDueState, sampleTransition, tidyLabel } from "@/lib/sourcing/sample-library";
import { isSubstitute, pickSubstitutes, shapeOf, substitutePriceRange, substituteSizeLimits, whyItMatches, type SubstituteCandidate } from "@/lib/sourcing/similar";
import { parseStyleTags, planTemplateApply, summariseApply, templateFromRoom, type TemplateItem, type VariantAvailability } from "@/lib/sourcing/templates";
import { accessPointSchema, emptyAccessPoint, librarySampleSchema, sampleMoveSchema } from "@/lib/validation/sourcing";

const opening = (o: Partial<Opening> & Pick<Opening, "kind" | "label">): Opening => ({ id: o.label, roomId: null, widthMm: null, heightMm: null, depthMm: null, diagonalMm: null, turnMm: null, ...o });
const frontDoor = opening({ kind: "door", label: "Front Door", widthMm: 820, heightMm: 2040 });

describe("fit: a face through an opening", () => {
  it("passes when it fits square on, either way round", () => {
    expect(faceFits(800, 700, 820, 2040)).toBe(true);
    expect(faceFits(700, 800, 2040, 820)).toBe(true);
  });

  it("fails when its smaller side is wider than the opening's narrow side", () => {
    expect(faceFits(900, 850, 820, 2040)).toBe(false);
  });

  it("uses the diagonal: a thin panel taller than the door passes on the slant", () => {
    // 2,100 by 100 will not stand up in a 2,040 high door, but the door's diagonal is 2,198.
    expect(faceFits(2100, 100, 820, 2040)).toBe(true);
    // The thicker it is, the less the slant helps.
    expect(faceFits(2100, 400, 820, 2040)).toBe(false);
  });

  it("never passes something longer than the opening's diagonal", () => {
    expect(Math.hypot(820, 2040)).toBeLessThan(2200);
    expect(faceFits(2200, 100, 820, 2040)).toBe(false);
    expect(faceFits(2200, 10, 820, 2040)).toBe(false);
  });
});

describe("fit: a product through the openings", () => {
  it("carries a sofa long end first, so its two smaller sides face the door", () => {
    const sofa = { widthMm: 2200, depthMm: 950, heightMm: 780 };
    const result = checkFit(sofa, [frontDoor]);
    // 950 by 780 through 820 wide: the 780 side crosses the width with 40 to spare.
    expect(result.status).toBe("fits");
    expect(result.limiting?.label).toBe("Front Door");
    expect(result.spareMm).toBe(40);
  });

  it("calls a fit within 30 mm Tight and names the opening", () => {
    const result = checkFit({ widthMm: 2200, depthMm: 950, heightMm: 800 }, [frontDoor]);
    expect(result.status).toBe("tight");
    expect(result.spareMm).toBe(20);
    expect(result.spareMm!).toBeLessThan(TIGHT_MM);
    expect(fitSentence(result)).toBe("Tight at Front Door, 20 mm to spare.");
  });

  it("is exactly Tight at 29 mm and Fits at 30 mm", () => {
    expect(checkFit({ widthMm: 2000, depthMm: 900, heightMm: 791 }, [frontDoor]).status).toBe("tight");
    expect(checkFit({ widthMm: 2000, depthMm: 900, heightMm: 790 }, [frontDoor]).status).toBe("fits");
  });

  it("says Will Not Fit, how much too big, and which opening stops it", () => {
    const openings = [frontDoor, opening({ kind: "hallway", label: "Hallway", widthMm: 1200, heightMm: 2400 })];
    const result = checkFit({ widthMm: 2400, depthMm: 1100, heightMm: 900 }, openings);
    expect(result.status).toBe("will_not_fit");
    expect(result.limiting?.label).toBe("Front Door");
    expect(result.spareMm).toBe(-80);
    expect(fitSentence(result)).toBe("Will not fit through Front Door, 80 mm too big.");
  });

  it("names the tightest opening when several pass", () => {
    const openings = [opening({ kind: "door", label: "Wide Door", widthMm: 1000, heightMm: 2040 }), opening({ kind: "hallway", label: "Narrow Hall", widthMm: 850, heightMm: 2400 })];
    expect(checkFit({ widthMm: 2000, depthMm: 900, heightMm: 800 }, openings).limiting?.label).toBe("Narrow Hall");
  });

  it("gets a tall thin piece through a door on the diagonal", () => {
    // A 2,100 high, 60 thick mirror, 1,500 long. Its small face is 1,500 by 60, which passes easily.
    expect(checkFit({ widthMm: 1500, depthMm: 60, heightMm: 2100 }, [frontDoor]).status).toBe("fits");
    // A 2,100 by 2,150 by 100 panel has to pass a 2,100 by 100 face on the slant of a 2,040 high door.
    const slanted = checkFit({ widthMm: 2150, depthMm: 100, heightMm: 2100 }, [frontDoor]);
    expect(slanted.status).not.toBe("will_not_fit");
  });

  it("checks a product's own height against the ceiling", () => {
    const ceiling = opening({ kind: "ceiling", label: "Bedroom Ceiling", heightMm: 2400, roomId: "bed" });
    expect(checkFit({ widthMm: 1200, depthMm: 600, heightMm: 2380 }, [ceiling]).status).toBe("tight");
    expect(checkFit({ widthMm: 1200, depthMm: 600, heightMm: 2450 }, [ceiling]).status).toBe("will_not_fit");
    // Laid down it would fit, but a wardrobe has to stand.
    expect(checkFit({ widthMm: 2450, depthMm: 600, heightMm: 1200 }, [ceiling]).status).toBe("fits");
  });

  it("needs the longest side to fit a lift's depth or diagonal", () => {
    const lift = opening({ kind: "lift", label: "Lift", widthMm: 900, heightMm: 2100, depthMm: 1400, diagonalMm: 2300 });
    expect(checkFit({ widthMm: 2200, depthMm: 800, heightMm: 700 }, [lift]).status).toBe("fits");
    const tooLong = checkFit({ widthMm: 2500, depthMm: 800, heightMm: 700 }, [lift]);
    expect(tooLong.status).toBe("will_not_fit");
    expect(tooLong.spareMm).toBe(-200);
    // With no diagonal recorded, the depth is all there is.
    expect(checkFit({ widthMm: 2200, depthMm: 800, heightMm: 700 }, [{ ...lift, diagonalMm: null }]).status).toBe("will_not_fit");
  });

  it("gets a long piece round a stair turn on end, or across the landing", () => {
    const stair = opening({ kind: "stair", label: "Stairs", widthMm: 900, heightMm: 2400, turnMm: 1000 });
    // 2,000 long: stands on end under 2,400 headroom.
    expect(checkFit({ widthMm: 2000, depthMm: 850, heightMm: 700 }, [stair]).status).toBe("fits");
    // 2,600 long: too tall to stand, and longer than the landing's 1,345 diagonal.
    expect(checkFit({ widthMm: 2600, depthMm: 850, heightMm: 700 }, [stair]).status).toBe("will_not_fit");
    // A straight stair has no turn to get round.
    expect(checkFit({ widthMm: 2600, depthMm: 850, heightMm: 700 }, [{ ...stair, turnMm: null }]).status).toBe("fits");
  });

  it("says No Size on File when a size is missing", () => {
    const result = checkFit({ widthMm: 2000, depthMm: null, heightMm: 800 }, [frontDoor]);
    expect(result.status).toBe("no_size");
    expect(fitSentence(result)).toBe("No size on file, so it cannot be checked.");
  });

  it("has nothing to say when no openings are recorded", () => {
    const result = checkFit({ widthMm: 2000, depthMm: 900, heightMm: 800 }, []);
    expect(result).toMatchObject({ status: "fits", limiting: null, checked: 0 });
  });

  it("checks the way in plus the product's own room only", () => {
    const openings = [frontDoor, opening({ kind: "door", label: "Study Door", widthMm: 700, heightMm: 2040, roomId: "study" }), opening({ kind: "door", label: "Bedroom Door", widthMm: 760, heightMm: 2040, roomId: "bed" })];
    expect(openingsFor(openings, "bed").map((o) => o.label)).toEqual(["Front Door", "Bedroom Door"]);
    const desk = { widthMm: 1600, depthMm: 800, heightMm: 740 };
    expect(checkFit(desk, openingsFor(openings, "bed")).status).toBe("tight");
    expect(checkFit(desk, openingsFor(openings, "study")).limiting?.label).toBe("Study Door");
    expect(checkFit(desk, openingsFor(openings, "study")).status).toBe("will_not_fit");
  });

  it("counts results for a room's summary", () => {
    const results = [
      checkFit({ widthMm: 2000, depthMm: 900, heightMm: 700 }, [frontDoor]),
      checkFit({ widthMm: 2000, depthMm: 900, heightMm: 800 }, [frontDoor]),
      checkFit({ widthMm: 2000, depthMm: 900, heightMm: 900 }, [frontDoor]),
      checkFit({ widthMm: null, depthMm: 900, heightMm: 900 }, [frontDoor]),
      checkFit({ widthMm: 2000, depthMm: 900, heightMm: 900 }, []),
    ];
    expect(summariseFit(results)).toEqual({ fits: 1, tight: 1, willNotFit: 1, noSize: 1, unchecked: 1 });
  });
});

describe("fit: access size validation", () => {
  it("asks for a door's width and a ceiling's height", () => {
    const door = accessPointSchema.safeParse({ ...emptyAccessPoint, label: "Front Door" });
    expect(door.success).toBe(false);
    expect(door.error?.issues.map((i) => i.message)).toContain("Enter the door width");
    const ceiling = accessPointSchema.safeParse({ ...emptyAccessPoint, kind: "ceiling", label: "Ceiling" });
    expect(ceiling.error?.issues.map((i) => i.message)).toContain("Enter the ceiling height");
    expect(accessPointSchema.safeParse({ ...emptyAccessPoint, label: "Front Door", widthMm: "820", heightMm: "2040" }).success).toBe(true);
  });

  it("rejects sizes that are not plain millimetres", () => {
    expect(accessPointSchema.safeParse({ ...emptyAccessPoint, label: "Front Door", widthMm: "82cm" }).success).toBe(false);
    expect(accessPointSchema.safeParse({ ...emptyAccessPoint, label: "Front Door", widthMm: "50" }).success).toBe(false);
  });
});

describe("find similar: why it matches", () => {
  const source = { name: "Oslo Sofa", productType: "sofa", colour: "natural oak, oatmeal", materials: "linen, oak", styleTags: ["coastal", "relaxed"], lookDescription: "A relaxed three seater in oatmeal linen on oak legs." };

  it("names the shared colour and material from stored attributes", () => {
    const line = whyItMatches(source, { name: "Bergen Sofa", productType: "sofa", colour: "Oatmeal", materials: "Linen blend, ash", styleTags: ["modern"], lookDescription: null });
    expect(line).toBe("Matches on colour (oatmeal) and material (linen).");
  });

  it("matches on a shared word, so natural oak matches oak", () => {
    const line = whyItMatches(source, { name: "Side Table", productType: "side_table", colour: "oak", materials: "solid oak", styleTags: [], lookDescription: null });
    expect(line).toBe("Matches on colour (oak) and material (oak), in a different kind of piece.");
  });

  it("names a shared shape", () => {
    const table = { name: "Round Dining Table", productType: "dining_table", colour: "walnut", materials: "walnut", styleTags: [], lookDescription: null };
    expect(shapeOf(table)).toBe("round");
    expect(whyItMatches(table, { name: "Luna Table", productType: "dining_table", colour: "black", materials: "steel", styleTags: [], lookDescription: "A circular top on a steel base." })).toBe("Matches on shape (round).");
  });

  it("falls back to style, then to the kind of piece, then to the overall look", () => {
    const bare = { name: "Chair", productType: "armchair", colour: null, materials: null, styleTags: ["coastal"], lookDescription: null };
    expect(whyItMatches(source, bare)).toBe("Matches on style (coastal), in a different kind of piece.");
    expect(whyItMatches(source, { ...bare, productType: "sofa", styleTags: [] })).toBe("Same kind of piece (Sofa) with a similar overall look.");
    expect(whyItMatches(source, { ...bare, styleTags: [] })).toBe("Similar overall look.");
  });
});

describe("substitutes", () => {
  const target = { productId: "p0", priceCents: 200_000, widthMm: 2000, depthMm: 900, heightMm: 800 };
  const candidate = (c: Partial<SubstituteCandidate> & { productId: string }): SubstituteCandidate => ({ priceCents: 200_000, widthMm: 2000, depthMm: 900, heightMm: 800, inStock: true, discontinued: false, distance: 0.2, ...c });

  it("works out the price range and size limits, 15 percent either side", () => {
    expect(substitutePriceRange(200_000)).toEqual({ minCents: 170_000, maxCents: 230_000 });
    expect(substitutePriceRange(null)).toBeNull();
    expect(substituteSizeLimits({ widthMm: 2000, depthMm: null, heightMm: 800 })).toEqual({ width: { min: 1700, max: 2300 }, depth: { min: null, max: null }, height: { min: 680, max: 920 } });
  });

  it("keeps a candidate within 15 percent of the price, at both edges", () => {
    expect(isSubstitute(target, candidate({ productId: "a", priceCents: 230_000 }))).toBe(true);
    expect(isSubstitute(target, candidate({ productId: "a", priceCents: 170_000 }))).toBe(true);
    expect(isSubstitute(target, candidate({ productId: "a", priceCents: 230_001 }))).toBe(false);
    expect(isSubstitute(target, candidate({ productId: "a", priceCents: 169_999 }))).toBe(false);
  });

  it("leaves out anything that cannot be bought, and the product itself", () => {
    expect(isSubstitute(target, candidate({ productId: "p0" }))).toBe(false);
    expect(isSubstitute(target, candidate({ productId: "a", inStock: false }))).toBe(false);
    expect(isSubstitute(target, candidate({ productId: "a", discontinued: true }))).toBe(false);
    expect(isSubstitute(target, candidate({ productId: "a", priceCents: null }))).toBe(false);
  });

  it("needs a similar size, but does not hold a missing size against a candidate", () => {
    expect(isSubstitute(target, candidate({ productId: "a", widthMm: 2300 }))).toBe(true);
    expect(isSubstitute(target, candidate({ productId: "a", widthMm: 2400 }))).toBe(false);
    expect(isSubstitute(target, candidate({ productId: "a", heightMm: 600 }))).toBe(false);
    expect(isSubstitute(target, candidate({ productId: "a", widthMm: null, depthMm: null, heightMm: null }))).toBe(true);
  });

  it("picks the three closest looks, breaking ties on the nearest price", () => {
    const picked = pickSubstitutes(target, [
      candidate({ productId: "far", distance: 0.6 }),
      candidate({ productId: "near-dear", distance: 0.1, priceCents: 225_000 }),
      candidate({ productId: "near-close", distance: 0.1, priceCents: 205_000 }),
      candidate({ productId: "mid", distance: 0.3 }),
      candidate({ productId: "gone", distance: 0.05, discontinued: true }),
      candidate({ productId: "dear", distance: 0.01, priceCents: 300_000 }),
    ]);
    expect(picked.map((p) => p.productId)).toEqual(["near-close", "near-dear", "mid"]);
  });
});

describe("price and stock alerts", () => {
  const live = { retailCents: 100_000, tradeCents: null, available: true, discontinued: false };

  it("raises a price alert only when a price that existed moves", () => {
    expect(alertsForChange(live, { ...live, retailCents: 110_000 })).toEqual(["price"]);
    expect(alertsForChange(live, live)).toEqual([]);
    expect(alertsForChange({ ...live, retailCents: null }, live)).toEqual([]);
    expect(alertsForChange({ ...live, tradeCents: 60_000 }, { ...live, tradeCents: 65_000 })).toEqual(["price"]);
  });

  it("puts discontinued ahead of out of stock, and either ahead of a price change", () => {
    expect(alertsForChange(live, { ...live, retailCents: 120_000, available: false })).toEqual(["out_of_stock"]);
    expect(alertsForChange(live, { ...live, retailCents: 120_000, available: false, discontinued: true })).toEqual(["discontinued"]);
    // Already gone before the import: nothing new to say.
    expect(alertsForChange({ ...live, available: false }, { ...live, available: false, retailCents: 120_000 })).toEqual([]);
    expect(alertsForChange({ ...live, discontinued: true }, { ...live, discontinued: true })).toEqual([]);
  });

  const pricing: PricingContext = { brand: null, category: null, supplierDiscountBps: 4000, rules: [], policy: { policy: "retail", adjustBps: 0 }, overrideCents: null };
  const base = { oldRetailCents: 550_000, newRetailCents: 590_000, oldTradeCents: null, newTradeCents: null, quantity: 2, pricing, gstInclusive: true, roomBudgetCents: 1_200_000, roomSpentCents: 1_230_000, projectBudgetCents: 5_000_000, projectSpentCents: 3_080_000 };

  it("works out the budget effect for the whole line", () => {
    const effect = alertEffect(base);
    expect(effect.oldSellCents).toBe(550_000);
    expect(effect.newSellCents).toBe(590_000);
    // $400 more each, two of them.
    expect(effect.budgetDeltaCents).toBe(80_000);
    // The room was $1,150,000 before, inside its budget, and is now $30,000 over.
    expect(effect.room).toEqual({ budgetCents: 1_200_000, spentCents: 1_230_000, overByCents: 30_000, wasOver: false });
    expect(effect.project).toEqual({ budgetCents: 5_000_000, spentCents: 3_080_000, overByCents: 0, wasOver: false });
  });

  it("adds the change when current spend does not include it yet", () => {
    const effect = alertEffect({ ...base, roomSpentCents: 1_150_000, applied: false });
    expect(effect.room).toMatchObject({ spentCents: 1_230_000, overByCents: 30_000, wasOver: false });
  });

  it("works out the margin effect before GST at the supplier discount", () => {
    // 40% off retail. Before GST the margin on one goes from $2,000.00 to $2,145.46, so $145.46 each and $290.92 for two.
    const effect = alertEffect(base);
    expect(effect.marginDeltaCents).toBe(29_092);
  });

  it("compares before GST when the budget is before GST", () => {
    const effect = alertEffect({ ...base, gstInclusive: false, quantity: 1 });
    expect(effect.budgetDeltaCents).toBe(36_364);
  });

  it("leaves the client price alone when the item has its own price, but still moves margin", () => {
    const effect = alertEffect({ ...base, pricing: { ...pricing, overrideCents: 600_000 } });
    expect(effect.budgetDeltaCents).toBe(0);
    // The studio pays 60% of the new retail, so cost rises and margin falls.
    expect(effect.marginDeltaCents).toBeLessThan(0);
  });

  it("follows a trade price change through a markup policy", () => {
    const effect = alertEffect({ ...base, oldRetailCents: null, newRetailCents: null, oldTradeCents: 100_000, newTradeCents: 110_000, quantity: 1, pricing: { ...pricing, policy: { policy: "markup", adjustBps: 5000 } } });
    expect(effect.oldSellCents).toBe(150_000);
    expect(effect.newSellCents).toBe(165_000);
    expect(effect.budgetDeltaCents).toBe(15_000);
  });

  it("reports no budgets when none are set", () => {
    const effect = alertEffect({ ...base, roomBudgetCents: null, projectBudgetCents: null });
    expect(effect.room).toBeNull();
    expect(effect.project).toBeNull();
  });

  it("puts a change in words", () => {
    const money = (c: number) => `$${c / 100}`;
    expect(deltaWords(40_000, money)).toBe("Up $400");
    expect(deltaWords(-4_500, money)).toBe("Down $45");
    expect(deltaWords(0, money)).toBe("No change");
  });

  it("treats an item as ordered once a purchase order has been sent", () => {
    expect(isOrdered([])).toBe(false);
    expect(isOrdered([{ kind: "availability", status: "sent" }])).toBe(false);
    expect(isOrdered([{ kind: "order", status: "draft" }])).toBe(false);
    expect(isOrdered([{ kind: "order", status: "sent" }])).toBe(true);
  });
});

describe("room templates", () => {
  const item = (i: Partial<TemplateItem> & { name: string }): TemplateItem => ({ searchTerms: null, quantity: 1, notes: null, variantId: null, productName: null, ...i });
  const stock = (v: Partial<VariantAvailability> & { variantId: string }): [string, VariantAvailability] => [v.variantId, { productId: `p-${v.variantId}`, productName: "Product", discontinued: false, available: true, priced: true, ...v }];

  it("saves a room's items with the selected product only", () => {
    const items = templateFromRoom([
      { name: "Sofa", searchTerms: "3 seater", quantity: 1, notes: "Facing the window", selected: { variantId: "v1", productName: "Linen Sofa" } },
      { name: "Lamp", searchTerms: null, quantity: 2, notes: null, selected: null },
    ]);
    expect(items).toEqual([
      { name: "Sofa", searchTerms: "3 seater", quantity: 1, notes: "Facing the window", variantId: "v1", productName: "Linen Sofa" },
      { name: "Lamp", searchTerms: null, quantity: 2, notes: null, variantId: null, productName: null },
    ]);
  });

  it("adds items the room does not have and adds an option to items it does", () => {
    const actions = planTemplateApply([item({ name: "Sofa", variantId: "v1", productName: "Linen Sofa" }), item({ name: "Rug", variantId: "v2", productName: "Wool Rug" })], [{ id: "s1", name: " sofa " }], new Map([stock({ variantId: "v1" }), stock({ variantId: "v2" })]));
    expect(actions.map((a) => a.type)).toEqual(["option", "add"]);
    expect(actions[0]).toMatchObject({ existingSlotId: "s1", variantId: "v1" });
    expect(actions[1]).toMatchObject({ slotName: "Rug", variantId: "v2" });
  });

  it("flags and skips products that can no longer be bought, saying why", () => {
    const availability = new Map([stock({ variantId: "gone", discontinued: true }), stock({ variantId: "out", available: false }), stock({ variantId: "unpriced", priced: false })]);
    const actions = planTemplateApply(
      [item({ name: "Sofa", variantId: "gone", productName: "Old Sofa" }), item({ name: "Rug", variantId: "out", productName: "Rug" }), item({ name: "Lamp", variantId: "unpriced", productName: "Lamp" }), item({ name: "Chair", variantId: "deleted", productName: "Chair" }), item({ name: "Table", variantId: null, productName: "Removed Table" })],
      [{ id: "s1", name: "Rug" }],
      availability,
    );
    expect(actions.map((a) => (a.type === "skipped" ? a.reason : a.type))).toEqual(["discontinued", "out_of_stock", "no_price", "removed", "removed"]);
    expect(actions[0]).toMatchObject({ type: "skipped", existingSlotId: null, productId: "p-gone" });
    expect(actions[1]).toMatchObject({ type: "skipped", existingSlotId: "s1" });
    expect(summariseApply(actions)).toEqual({ added: 0, options: 0, skipped: 5, kept: 0 });
  });

  it("adds an item with no product as an empty item, and leaves one the room already has", () => {
    const actions = planTemplateApply([item({ name: "Artwork" }), item({ name: "Sofa" })], [{ id: "s1", name: "Sofa" }], new Map());
    expect(actions.map((a) => a.type)).toEqual(["add", "kept"]);
    expect(actions[0]).toMatchObject({ variantId: null });
  });

  it("keeps two template items of the same name as two items", () => {
    const actions = planTemplateApply([item({ name: "Lamp", variantId: "v1" }), item({ name: "Lamp", variantId: "v2" })], [{ id: "s1", name: "Lamp" }], new Map([stock({ variantId: "v1" }), stock({ variantId: "v2" })]));
    expect(actions.map((a) => a.type)).toEqual(["option", "add"]);
  });

  it("tidies style tags", () => {
    expect(parseStyleTags("Coastal, relaxed , coastal,, ")).toEqual(["coastal", "relaxed"]);
  });
});

describe("sample library", () => {
  const now = new Date("2026-06-10T02:00:00Z");

  it("offers the moves that make sense from each place", () => {
    expect(actionsFrom("in_studio")).toEqual(["check_out", "to_supplier", "lost"]);
    expect(actionsFrom("with_client")).toEqual(["check_in", "lost"]);
    expect(actionsFrom("with_supplier")).toEqual(["check_in", "lost"]);
    expect(actionsFrom("lost")).toEqual(["found"]);
  });

  it("checks a sample out to a project's client with a due date", () => {
    expect(sampleTransition("in_studio", "check_out", { projectId: "p1", clientId: "c1", dueBackOn: "2026-06-20", now })).toEqual({ location: "with_client", projectId: "p1", clientId: "c1", checkedOutAt: now, dueBackOn: "2026-06-20" });
  });

  it("will not check out without a project, or a sample that is already out", () => {
    expect(sampleTransition("in_studio", "check_out", { projectId: null, now })).toBeNull();
    expect(sampleTransition("with_client", "check_out", { projectId: "p2", now })).toBeNull();
    expect(sampleTransition("lost", "check_in", { now })).toBeNull();
  });

  it("clears who has it when it comes back", () => {
    expect(sampleTransition("with_client", "check_in", { now })).toEqual({ location: "in_studio", projectId: null, clientId: null, checkedOutAt: null, dueBackOn: null });
    expect(sampleTransition("lost", "found", { now })).toMatchObject({ location: "in_studio", projectId: null });
  });

  it("keeps who had a lost sample last", () => {
    expect(sampleTransition("with_client", "lost", { projectId: "p1", clientId: "c1", now })).toEqual({ location: "lost", projectId: "p1", clientId: "c1", checkedOutAt: null, dueBackOn: null });
  });

  it("knows when a sample that is out is due soon or overdue", () => {
    expect(sampleDueState("with_client", "2026-06-09", "2026-06-10")).toBe("overdue");
    expect(sampleDueState("with_client", "2026-06-10", "2026-06-10")).toBe("soon");
    expect(sampleDueState("with_supplier", "2026-06-13", "2026-06-10")).toBe("soon");
    expect(sampleDueState("with_client", "2026-06-14", "2026-06-10")).toBeNull();
    expect(sampleDueState("with_client", null, "2026-06-10")).toBeNull();
    // Back in the studio or lost, a date no longer matters.
    expect(sampleDueState("in_studio", "2026-06-01", "2026-06-10")).toBeNull();
    expect(sampleDueState("lost", "2026-06-01", "2026-06-10")).toBeNull();
    expect(daysOverdue("2026-06-07", "2026-06-10")).toBe(3);
    expect(daysOverdue("2026-06-10", "2026-06-10")).toBe(0);
  });

  it("suggests the next label after the highest in use", () => {
    expect(nextSampleLabel([])).toBe("S-001");
    expect(nextSampleLabel(["S-001", "s-014", "TILE 3", null, "S-9"])).toBe("S-015");
    expect(tidyLabel("  s-014 ")).toBe("S-014");
  });

  it("validates the forms", () => {
    expect(librarySampleSchema.safeParse({ name: "A", label: "", finishId: "", notes: "" }).error?.issues[0].message).toBe("Say what the sample is, like Oatmeal Linen Cutting");
    expect(librarySampleSchema.safeParse({ name: "Oatmeal Linen", label: "S 014!", finishId: "", notes: "" }).success).toBe(false);
    expect(sampleMoveSchema.safeParse({ action: "check_out", projectId: "", dueBackOn: "", note: "" }).error?.issues[0].message).toBe("Choose the project the client belongs to");
    expect(sampleMoveSchema.safeParse({ action: "check_in", projectId: "", dueBackOn: "", note: "" }).success).toBe(true);
  });
});
