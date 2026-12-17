import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { lookText, normaliseLook } from "@/lib/ai/describe-product";
import { isPlaceableType, productTypeName, PRODUCT_TYPES } from "@/lib/catalogue/product-types";

const raw = (extra: Partial<Parameters<typeof normaliseLook>[0]> = {}) => ({
  productType: "bedside_table",
  isSwatchOrSample: false,
  colours: ["Natural Oak", "natural oak", " White "],
  materials: ["Oak", "Marble"],
  styleTags: ["Organic", "Contemporary", "organic"],
  description: "  A solid oak bedside with a marble top and one drawer.  ",
  ...extra,
});

describe("normaliseLook", () => {
  it("cleans and de-duplicates the words", () => {
    const look = normaliseLook(raw());
    expect(look.productType).toBe("bedside_table");
    expect(look.placeable).toBe(true);
    expect(look.colours).toEqual(["natural oak", "white"]);
    expect(look.materials).toEqual(["oak", "marble"]);
    expect(look.styleTags).toEqual(["organic", "contemporary"]);
    expect(look.description).toBe("A solid oak bedside with a marble top and one drawer.");
  });
  it("sends an unknown type to other, which is never proposed", () => {
    const look = normaliseLook(raw({ productType: "spaceship" }));
    expect(look.productType).toBe("other");
    expect(look.placeable).toBe(false);
  });
  it("never proposes a swatch, even if it was typed as furniture", () => {
    const look = normaliseLook(raw({ productType: "rug", isSwatchOrSample: true }));
    expect(look.productType).toBe("swatch_or_sample");
    expect(look.placeable).toBe(false);
  });
  it("caps list and description lengths", () => {
    const look = normaliseLook(raw({ colours: Array.from({ length: 20 }, (_, i) => `colour ${i}`), description: "x".repeat(2000) }));
    expect(look.colours).toHaveLength(6);
    expect(look.description.length).toBeLessThanOrEqual(400);
  });
});

describe("lookText", () => {
  it("holds everything used for matching", () => {
    const text = lookText(normaliseLook(raw()), "Elsie Bedside");
    expect(text).toContain("Elsie Bedside");
    expect(text).toContain("Bedside Table");
    expect(text).toContain("natural oak");
    expect(text).toContain("marble");
    expect(text).toContain("organic");
  });
});

describe("product types", () => {
  it("has unique keys and marks the non furniture types", () => {
    expect(new Set(PRODUCT_TYPES.map((t) => t.key)).size).toBe(PRODUCT_TYPES.length);
    expect(isPlaceableType("bed")).toBe(true);
    expect(isPlaceableType("cover")).toBe(false);
    expect(isPlaceableType("nonsense")).toBe(false);
    expect(productTypeName(null)).toBe("Not Yet Described");
  });
});
