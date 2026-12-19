import { describe, expect, it } from "vitest";
import { dayInWords, productDates } from "@/lib/catalogue/dates";
import { combinePriceLimits, formatView, parseView, combineSizeLimits, describeSize, formatDimensions, noSize, parseCmField, parseSearchQuery, rankResults, sortResults, textScore, toMm, type RankInput } from "@/lib/catalogue/search-query";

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
  it("sorts by name, supplier, last update and margin", () => {
    const more = [
      { id: "a", price: 1, createdAt: new Date("2026-01-01"), updatedAt: new Date("2026-05-01"), name: "Oak Table", supplierName: "Zed", marginBps: 2000 },
      { id: "b", price: 1, createdAt: new Date("2026-03-01"), updatedAt: null, name: "arm Chair", supplierName: "Able", marginBps: null },
      { id: "c", price: 1, createdAt: new Date("2026-02-01"), updatedAt: new Date("2026-04-01"), name: "Bench", supplierName: "Able", marginBps: 4000 },
    ];
    expect(sortResults(more, "name").map((r) => r.id)).toEqual(["b", "c", "a"]);
    expect(sortResults(more, "supplier").map((r) => r.id)).toEqual(["b", "c", "a"]);
    expect(sortResults(more, "updated").map((r) => r.id)).toEqual(["a", "c", "b"]);
    expect(sortResults(more, "margin").map((r) => r.id)).toEqual(["c", "a", "b"]);
  });
});

describe("the remembered catalogue view", () => {
  it("reads a sort and a page size, and ignores anything else", () => {
    expect(parseView("updated.96")).toEqual({ sort: "updated", per: 96 });
    expect(parseView("best.50")).toEqual({ sort: null, per: null });
    expect(parseView(undefined)).toEqual({ sort: null, per: null });
    expect(parseView(formatView({ sort: "newest", per: null }))).toEqual({ sort: "newest", per: null });
  });
});

describe("product dates", () => {
  const now = new Date("2026-12-19T02:00:00Z"); // midday in Brisbane
  it("words the last week and dates the rest", () => {
    expect(dayInWords(new Date("2026-12-18T15:00:00Z"), now)).toBe("Today"); // 1am Brisbane the same day
    expect(dayInWords(new Date("2026-12-18T02:00:00Z"), now)).toBe("Yesterday");
    expect(dayInWords(new Date("2026-12-16T02:00:00Z"), now)).toBe("3 Days Ago");
    expect(dayInWords(new Date("2026-12-05T02:00:00Z"), now)).toBe("5 Dec");
    expect(dayInWords(new Date("2025-12-05T02:00:00Z"), now)).toBe("5 Dec 2025");
  });
  it("shows an update only when it came more than a day after the product was added", () => {
    const added = new Date("2026-12-01T02:00:00Z");
    expect(productDates(added, new Date("2026-12-01T09:00:00Z"), now)).toMatchObject({ added: "Added 1 Dec", updated: null, isNew: false });
    expect(productDates(added, new Date("2026-12-17T02:00:00Z"), now)).toMatchObject({ updated: "Updated 2 Days Ago", title: "Added 1 Dec 2026, updated 17 Dec 2026" });
    expect(productDates(new Date("2026-12-15T02:00:00Z"), null, now).isNew).toBe(true);
  });
});

const range = (min: number | null, max: number | null) => ({ min, max });
const none = range(null, null);

describe("parseSearchQuery shapes", () => {
  it("reads each shape word and leaves it out of the text match", () => {
    expect(parseSearchQuery("round marble table")).toMatchObject({ shape: "round", words: ["marble"] });
    expect(parseSearchQuery("circular mirror").shape).toBe("round");
    expect(parseSearchQuery("circle rug").shape).toBe("round");
    expect(parseSearchQuery("oval dining table").shape).toBe("oval");
    expect(parseSearchQuery("square side table").shape).toBe("square");
    expect(parseSearchQuery("rectangular rug").shape).toBe("rectangular");
    expect(parseSearchQuery("rectangle coffee table").shape).toBe("rectangular");
  });
  it("keeps the shape for matching by look", () => {
    expect(parseSearchQuery("round marble table").semantic).toBe("round marble table");
  });
  it("does not read a shape inside another word", () => {
    expect(parseSearchQuery("wraparound sofa").shape).toBeNull();
    expect(parseSearchQuery("linen sofa").shape).toBeNull();
  });
});

describe("parseSearchQuery sizes", () => {
  it("reads a single size in cm, m or mm as the width, 5 percent either side", () => {
    for (const q of ["120cm", "1.2m", "1200mm", "120 cm", "1.2 metres", "120 centimetres"]) expect(parseSearchQuery(q).size, q).toEqual({ width: range(1140, 1260), depth: none, height: none });
  });
  it("reads a size word after the number", () => {
    expect(parseSearchQuery("120 wide").size.width).toEqual(range(1140, 1260));
    expect(parseSearchQuery("sofa 220 long").size.width).toEqual(range(2090, 2310));
    expect(parseSearchQuery("90cm deep").size.depth).toEqual(range(855, 945));
    expect(parseSearchQuery("75 high").size.height).toEqual(range(713, 788));
    expect(parseSearchQuery("180 tall").size.height).toEqual(range(1710, 1890));
  });
  it("reads a size word before the number", () => {
    expect(parseSearchQuery("width 90cm").size.width).toEqual(range(855, 945));
    expect(parseSearchQuery("height 75").size.height).toEqual(range(713, 788));
  });
  it("reads a diameter as width and depth, and as round", () => {
    for (const q of ["diameter 120", "120 diameter", "120cm diameter", "dia 120", "Ø120"]) {
      const p = parseSearchQuery(q);
      expect(p.size.width, q).toEqual(range(1140, 1260));
      expect(p.size.depth, q).toEqual(range(1140, 1260));
      expect(p.shape, q).toBe("round");
    }
  });
  it("reads a size for a round table as its width and depth", () => {
    const p = parseSearchQuery("120cm round table");
    expect(p.shape).toBe("round");
    expect(p.size).toEqual({ width: range(1140, 1260), depth: range(1140, 1260), height: none });
    expect(p.types).toContain("dining_table");
    expect(p.words).toEqual([]);
  });
  it("reads upper limits", () => {
    expect(parseSearchQuery("under 200cm wide").size.width).toEqual(range(null, 2000));
    expect(parseSearchQuery("sofa less than 2.2m long").size.width).toEqual(range(null, 2200));
    expect(parseSearchQuery("narrower than 90").size.width).toEqual(range(null, 900));
    expect(parseSearchQuery("height under 80").size.height).toEqual(range(null, 800));
    expect(parseSearchQuery("up to 45 deep").size.depth).toEqual(range(null, 450));
  });
  it("reads lower limits", () => {
    expect(parseSearchQuery("at least 90 deep").size.depth).toEqual(range(900, null));
    expect(parseSearchQuery("over 2m").size.width).toEqual(range(2000, null));
    expect(parseSearchQuery("wider than 1.2m").size.width).toEqual(range(1200, null));
    expect(parseSearchQuery("taller than 150").size.height).toEqual(range(1500, null));
  });
  it("reads ranges", () => {
    expect(parseSearchQuery("between 160 and 200 long").size.width).toEqual(range(1600, 2000));
    expect(parseSearchQuery("width between 80 and 100cm").size.width).toEqual(range(800, 1000));
    expect(parseSearchQuery("160-200cm bench").size.width).toEqual(range(1600, 2000));
    expect(parseSearchQuery("between 2m and 1.6m wide").size.width).toEqual(range(1600, 2000));
  });
  it("reads width by depth by height", () => {
    expect(parseSearchQuery("2.4m x 1m").size).toEqual({ width: range(2280, 2520), depth: range(950, 1050), height: none });
    expect(parseSearchQuery("200 x 95 x 75 cm").size).toEqual({ width: range(1900, 2100), depth: range(903, 998), height: range(713, 788) });
    expect(parseSearchQuery("rug 3 x 2").size).toEqual({ width: range(2850, 3150), depth: range(1900, 2100), height: none });
    expect(parseSearchQuery("rug 300 by 200").size.width).toEqual(range(2850, 3150));
  });
  it("keeps the narrower of two limits on the same size", () => {
    expect(parseSearchQuery("over 150 wide under 200 wide").size.width).toEqual(range(1500, 2000));
  });
  it("reads sizes and prices together without mixing them up", () => {
    const p = parseSearchQuery("oak dining table under 200cm wide under 3k");
    expect(p.size.width).toEqual(range(null, 2000));
    expect(p.maxCents).toBe(300_000);
    expect(p.types).toEqual(["dining_table"]);
    expect(p.words).toEqual(["oak"]);
    const q = parseSearchQuery("between 160 and 200 long between 1k and 2k");
    expect(q.size.width).toEqual(range(1600, 2000));
    expect(q).toMatchObject({ minCents: 100_000, maxCents: 200_000 });
  });
  it("leaves prices, seat counts and codes alone", () => {
    for (const q of ["sofa under 2000", "lamp 300 to 600", "3 seater sofa", "2-3 seater", "LS-2", "between 300 and 600"]) expect(parseSearchQuery(q).size, q).toEqual(noSize());
    expect(parseSearchQuery("sofa under 2000").maxCents).toBe(200_000);
  });
});

describe("size helpers", () => {
  it("turns units into millimetres", () => {
    expect(toMm("120", "cm")).toBe(1200);
    expect(toMm("1.2", "m")).toBe(1200);
    expect(toMm("1,200", "mm")).toBe(1200);
    expect(toMm("120", undefined)).toBe(1200);
    expect(toMm("1200", undefined)).toBe(1200);
    expect(toMm("0", "cm")).toBeNull();
  });
  it("reads a size field in centimetres", () => {
    expect(parseCmField("120")).toBe(1200);
    expect(parseCmField("95.5")).toBe(955);
    expect(parseCmField("80 cm")).toBe(800);
    expect(parseCmField("abc")).toBeNull();
    expect(parseCmField("")).toBeNull();
  });
  it("combines limits, keeping the narrower", () => {
    const a = { ...noSize(), width: range(1000, 2000) };
    const b = { ...noSize(), width: range(1500, 2500), height: range(null, 800) };
    expect(combineSizeLimits(a, b)).toEqual({ width: range(1500, 2000), depth: none, height: range(null, 800) });
  });
  it("formats sizes for a card and for the line under the count", () => {
    expect(formatDimensions(2000, 950, 750)).toBe("W 200 x D 95 x H 75 cm");
    expect(formatDimensions(955, null, null)).toBe("W 95.5 cm");
    expect(formatDimensions(null, null, null)).toBeNull();
    expect(describeSize({ width: range(1140, 1260), depth: range(null, 900), height: range(700, null) })).toBe("width 114 to 126 cm, depth up to 90 cm, height from 70 cm");
    expect(describeSize(noSize())).toBeNull();
  });
});
