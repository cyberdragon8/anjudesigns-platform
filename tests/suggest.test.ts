import { describe, expect, it } from "vitest";
import { buildCatalogueSuggestions, readSuggestion } from "@/lib/catalogue/suggestions";
import { highlightParts, matchScore, rankSuggestions, splitList } from "@/lib/search/suggest";

describe("matchScore", () => {
  it("orders whole, start, word start and inside matches", () => {
    expect(matchScore("Dining Table", "dining table")).toBe(4);
    expect(matchScore("Dining Table", "din")).toBe(3);
    expect(matchScore("Dining Table", "tab")).toBe(2);
    expect(matchScore("Dining Table", "ing")).toBeGreaterThan(0);
    expect(matchScore("Dining Table", "ing")).toBeLessThan(2);
  });
  it("needs every word", () => {
    expect(matchScore("Oak Dining Table", "oak table")).toBe(2);
    expect(matchScore("Oak Dining Table", "oak chair")).toBe(0);
  });
  it("matches nothing for an empty search", () => {
    expect(matchScore("Sofa", "  ")).toBe(0);
  });
});

describe("rankSuggestions", () => {
  const names = ["Side Table", "Table Lamp", "Coffee Table", "Sofa", "Bedside Table"];
  it("puts starts first, then shorter, and drops non matches", () => {
    expect(rankSuggestions(names, "tab", (n) => n)).toEqual(["Table Lamp", "Side Table", "Coffee Table", "Bedside Table"]);
  });
  it("matches on any of several texts", () => {
    const items = [{ name: "Halo", email: "halo@example.com" }, { name: "Ash", email: "ash@example.com" }];
    expect(rankSuggestions(items, "halo@", (i) => [i.name, i.email]).map((i) => i.name)).toEqual(["Halo"]);
  });
  it("keeps the given order for equal matches when asked", () => {
    expect(rankSuggestions(["Dining Table", "Dining Chair"], "din", (n) => n, 8, { keepOrder: true })).toEqual(["Dining Table", "Dining Chair"]);
    expect(rankSuggestions(["Dining Table", "Dining Chair"], "din", (n) => n)).toEqual(["Dining Chair", "Dining Table"]);
  });
  it("keeps to the limit", () => {
    expect(rankSuggestions(names, "e", (n) => n, 2)).toHaveLength(2);
  });
});

describe("highlightParts", () => {
  it("marks each typed word, ignoring case", () => {
    expect(highlightParts("Oak Dining Table", "din tab")).toEqual([
      { text: "Oak ", match: false },
      { text: "Din", match: true },
      { text: "ing ", match: false },
      { text: "Tab", match: true },
      { text: "le", match: false },
    ]);
  });
  it("returns the text whole with nothing typed", () => {
    expect(highlightParts("Sofa", "")).toEqual([{ text: "Sofa", match: false }]);
  });
  it("treats special characters as plain text", () => {
    expect(highlightParts("Mirror (Large)", "(l")).toEqual([
      { text: "Mirror ", match: false },
      { text: "(L", match: true },
      { text: "arge)", match: false },
    ]);
  });
});

describe("splitList", () => {
  it("splits, tidies and removes repeats", () => {
    expect(splitList("oak, Steel / brass; oak and linen")).toEqual(["Oak", "Steel", "Brass", "Linen"]);
    expect(splitList(null)).toEqual([]);
  });
});

describe("catalogue suggestions", () => {
  const data = {
    types: [
      { type: "dining_table", n: 412 },
      { type: "dining_chair", n: 1 },
      { type: "sofa", n: 30 },
    ],
    suppliers: [{ id: "s1", name: "Dinsdale Trading", n: 12 }],
    brands: [
      { value: "Dinsdale Trading", n: 12 },
      { value: "Dinamo", n: 3 },
    ],
    colours: [{ value: "Dinner Grey, white", n: 2 }],
    materials: [],
    products: [{ id: "p1", name: "Dina Dining Table", image: null, supplierName: "Dinsdale Trading", price: 180_000 }],
  };

  it("lists types with counts, suppliers, brands, colours and products, in that order", () => {
    const list = buildCatalogueSuggestions(data, "din");
    expect(list.map((s) => s.id)).toEqual(["type:dining_table", "type:dining_chair", "supplier:s1", "brand:Dinamo", "colour:Dinner Grey", "product:p1"]);
    expect(list.find((s) => s.id === "type:dining_table")).toMatchObject({ label: "Dining Table", group: "Product Types", meta: "412 products" });
    expect(list.find((s) => s.id === "type:dining_chair")?.meta).toBe("1 product");
    expect(list.find((s) => s.id === "product:p1")).toMatchObject({ detail: "Dinsdale Trading, $1,800", image: null });
  });

  it("leaves out types the catalogue does not hold", () => {
    expect(buildCatalogueSuggestions(data, "bed").filter((s) => s.group === "Product Types")).toEqual([]);
  });

  it("reads what choosing a suggestion does", () => {
    expect(readSuggestion("type:dining_table")).toEqual({ kind: "type", value: "dining_table" });
    expect(readSuggestion("brand:A: B")).toEqual({ kind: "brand", value: "A: B" });
    expect(readSuggestion("nonsense")).toBeNull();
    expect(readSuggestion("other:x")).toBeNull();
  });
});
