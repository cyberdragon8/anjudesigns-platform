import { describe, expect, it } from "vitest";
import { normaliseQuery, parseSearchQuery, wantsLookMatch } from "@/lib/catalogue/search-query";
import { pageStrip } from "@/lib/paging";

const look = (q: string) => wantsLookMatch(parseSearchQuery(q));

describe("which searches are matched by look as well as by text", () => {
  it("matches descriptions by look", () => {
    expect(look("boucle armchair")).toBe(true);
    expect(look("round oak dining table under 2k")).toBe(true);
    expect(look("velvet")).toBe(true);
    expect(look("3 seater sofa")).toBe(true);
  });

  it("leaves product codes, numbers and very short words to text", () => {
    expect(look("AB-1234")).toBe(false);
    expect(look("99812")).toBe(false);
    expect(look("SKU 99812")).toBe(false);
    expect(look("oak")).toBe(false);
    expect(look("under 2k")).toBe(false);
    expect(look("")).toBe(false);
  });
});

describe("saved search words", () => {
  it("share one entry whatever the case and spacing", () => {
    expect(normaliseQuery("  Oak   Dining\tTable ")).toBe("oak dining table");
  });
});

describe("pager strip", () => {
  it("shows every page when there are seven or fewer", () => {
    expect(pageStrip(1, 1)).toEqual([1]);
    expect(pageStrip(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("never shows more than seven entries, with the first and last page always there", () => {
    expect(pageStrip(1, 283)).toEqual([1, 2, 3, 4, 5, "gap", 283]);
    expect(pageStrip(4, 283)).toEqual([1, 2, 3, 4, 5, "gap", 283]);
    expect(pageStrip(5, 283)).toEqual([1, "gap", 4, 5, 6, "gap", 283]);
    expect(pageStrip(280, 283)).toEqual([1, "gap", 279, 280, 281, 282, 283]);
    expect(pageStrip(283, 283)).toEqual([1, "gap", 279, 280, 281, 282, 283]);
    for (let page = 1; page <= 40; page++) {
      const strip = pageStrip(page, 40);
      expect(strip.length).toBeLessThanOrEqual(7);
      expect(strip).toContain(page);
    }
  });
});
