import { describe, expect, it } from "vitest";
import { combinePriceLimits, parseSearchQuery, rankResults, sortResults, textScore, type RankInput } from "@/lib/catalogue/search-query";

describe("parseSearchQuery prices", () => {
  it("reads under with a k suffix", () => {
    const p = parseSearchQuery("oat boucle armchair under 2k");
    expect(p.maxCents).toBe(200_000);
    expect(p.minCents).toBeNull();
    expect(p.types).toEqual(["armchair"]);
    expect(p.words).toEqual(["oat", "boucle"]);
    expect(p.semantic).toBe("oat boucle armchair");
  });

  it("reads between two amounts", () => {
    const p = parseSearchQuery("black steel dining chairs between 300 and 600");
    expect(p.minCents).toBe(30_000);
    expect(p.maxCents).toBe(60_000);
    expect(p.types).toEqual(["dining_chair"]);
    expect(p.words).toEqual(["black", "steel"]);
  });

  it("reads dollar signs, commas and cents", () => {
    expect(parseSearchQuery("sofa below $2,499.50").maxCents).toBe(249_950);
    expect(parseSearchQuery("rug less than $800").maxCents).toBe(80_000);
    expect(parseSearchQuery("rug up to 1.5k").maxCents).toBe(150_000);
  });

  it("reads over, above and more than", () => {
    expect(parseSearchQuery("pendant over 500").minCents).toBe(50_000);
    expect(parseSearchQuery("pendant above $1k").minCents).toBe(100_000);
    expect(parseSearchQuery("pendant more than 250").minCents).toBe(25_000);
  });

  it("reads a range with a dash or to", () => {
    expect(parseSearchQuery("$300-$600 lamp")).toMatchObject({ minCents: 30_000, maxCents: 60_000 });
    expect(parseSearchQuery("mirror 1k to 2k")).toMatchObject({ minCents: 100_000, maxCents: 200_000 });
    expect(parseSearchQuery("between 2 and 3k")).toMatchObject({ minCents: 200_000, maxCents: 300_000 });
    expect(parseSearchQuery("between 300 and 1k")).toMatchObject({ minCents: 30_000, maxCents: 100_000 });
  });

  it("swaps a range typed backwards", () => {
    expect(parseSearchQuery("table between 900 and 400")).toMatchObject({ minCents: 40_000, maxCents: 90_000 });
  });

  it("reads under and over together", () => {
    expect(parseSearchQuery("sofa over 1000 under 3k")).toMatchObject({ minCents: 100_000, maxCents: 300_000 });
  });

  it("leaves numbers that are not prices alone", () => {
    const p = parseSearchQuery("3 seater linen sofa");
    expect(p.minCents).toBeNull();
    expect(p.maxCents).toBeNull();
    expect(p.types).toEqual(["sofa"]);
    expect(p.words).toEqual(["seater", "linen"]);
    const q = parseSearchQuery("2-3 seater");
    expect(q.minCents).toBeNull();
    expect(q.maxCents).toBeNull();
  });

  it("keeps a product code whole for code matching", () => {
    const p = parseSearchQuery("LS-2");
    expect(p.raw).toBe("LS-2");
    expect(p.minCents).toBeNull();
    expect(p.words).toEqual(["ls-2"]);
  });
});

describe("parseSearchQuery types", () => {
  it("prefers the longest type phrase", () => {
    expect(parseSearchQuery("dining chairs").types).toEqual(["dining_chair"]);
    expect(parseSearchQuery("coffee table").types).toEqual(["coffee_table"]);
  });

  it("maps common other words", () => {
    expect(parseSearchQuery("velvet couch").types).toEqual(["sofa", "modular_sofa"]);
    expect(parseSearchQuery("brass pendants").types).toEqual(["pendant_light"]);
    expect(parseSearchQuery("oak nightstand").types).toEqual(["bedside_table"]);
    expect(parseSearchQuery("bar stools").types).toEqual(["bar_stool"]);
  });

  it("does not match part of a word", () => {
    expect(parseSearchQuery("armchairs").types).toEqual(["armchair"]);
    expect(parseSearchQuery("benchtop").types).toEqual(["benchtop"]);
  });

  it("drops filler words and repeats", () => {
    expect(parseSearchQuery("find me a linen and linen throw").words).toEqual(["linen"]);
  });
});

describe("combinePriceLimits", () => {
  it("keeps the narrower range", () => {
    expect(combinePriceLimits({ minCents: 10_000, maxCents: 50_000 }, { minCents: 20_000, maxCents: 80_000 })).toEqual({ minCents: 20_000, maxCents: 50_000 });
    expect(combinePriceLimits({ minCents: null, maxCents: null }, { minCents: null, maxCents: 80_000 })).toEqual({ minCents: null, maxCents: 80_000 });
  });
});

const item = (id: string, name: string, extra: Partial<RankInput> = {}): RankInput => ({
  id,
  name,
  brand: null,
  lookDescription: null,
  colour: null,
  materials: null,
  category: null,
  skuMatch: false,
  distance: null,
  ...extra,
});

describe("textScore", () => {
  it("weights the name above the description", () => {
    expect(textScore(item("a", "Oat Boucle Chair"), ["boucle"], "boucle")).toBeGreaterThan(textScore(item("b", "Chair", { lookDescription: "boucle seat" }), ["boucle"], "boucle"));
  });
  it("counts a product code match as a full match", () => {
    expect(textScore(item("a", "Sofa", { skuMatch: true }), ["ls-2"], "LS-2")).toBe(1);
  });
});

describe("rankResults", () => {
  it("ranks by text alone when there are no vectors", () => {
    const ranked = rankResults([item("a", "Jute Rug"), item("b", "Wool Rug", { colour: "oat" }), item("c", "Oat Wool Rug"), item("d", "Lamp")], ["oat", "wool"], "oat wool");
    expect(ranked.map((r) => r.id)).toEqual(["c", "b"]);
  });

  it("blends look and text, keeping close looks with no word match", () => {
    const ranked = rankResults(
      [item("text", "Boucle Armchair", { distance: 0.8 }), item("look", "Cloud Chair", { distance: 0.05 }), item("far", "Steel Stool", { distance: 0.95 })],
      ["boucle"],
      "boucle",
    );
    expect(ranked.map((r) => r.id)).toEqual(["look", "text"]);
  });

  it("breaks ties by name", () => {
    const ranked = rankResults([item("b", "Beta Sofa"), item("a", "Alpha Sofa")], ["sofa"], "sofa");
    expect(ranked.map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("keeps everything when there are no words, for a type or price only search", () => {
    expect(rankResults([item("a", "A"), item("b", "B")], [], "")).toHaveLength(2);
  });
});

describe("type boost", () => {
  it("puts products of the named type first", () => {
    const ranked = rankResults([item("side", "Bedside Table", { distance: 0.3 }), item("bed", "Linen Platform", { distance: 0.5, typeMatch: true }), item("head", "Bedhead", { distance: 0.4 })], [], "");
    expect(ranked[0].id).toBe("bed");
  });
  it("still orders within the type by look", () => {
    const ranked = rankResults([item("a", "Bed A", { distance: 0.6, typeMatch: true }), item("b", "Bed B", { distance: 0.2, typeMatch: true })], [], "");
    expect(ranked.map((r) => r.id)).toEqual(["b", "a"]);
  });
});

describe("sortResults", () => {
  const rows = [
    { id: "a", price: 500, createdAt: new Date("2026-01-01") },
    { id: "b", price: null, createdAt: new Date("2026-03-01") },
    { id: "c", price: 100, createdAt: new Date("2026-02-01") },
  ];
  it("keeps the ranking for Best Match", () => expect(sortResults(rows, "best").map((r) => r.id)).toEqual(["a", "b", "c"]));
  it("sorts by price with unpriced last", () => {
    expect(sortResults(rows, "price_asc").map((r) => r.id)).toEqual(["c", "a", "b"]);
    expect(sortResults(rows, "price_desc").map((r) => r.id)).toEqual(["a", "c", "b"]);
  });
  it("sorts newest first", () => expect(sortResults(rows, "newest").map((r) => r.id)).toEqual(["b", "c", "a"]));
});
