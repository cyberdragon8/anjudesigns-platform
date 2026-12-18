import { describe, expect, it } from "vitest";
import {
  boxesOverlap,
  colourFor,
  corners,
  DEFAULT_PIECE_COLOUR,
  footprint,
  layoutWarnings,
  mmToPlanUnits,
  normaliseRotation,
  pieceSize,
  placementSchema,
  quarterTurn,
  scalePlacements,
  walkwayBox,
  wantsWalkway,
} from "@/lib/plans/layout";

describe("footprint scaling", () => {
  it("treats plan units as millimetres", () => {
    expect(mmToPlanUnits(2100)).toBe(2100);
    expect(mmToPlanUnits(2100, 0.5)).toBe(1050);
  });
  it("draws a piece at its true size and swaps width and depth when turned a quarter", () => {
    expect(footprint({ widthMm: 2100, depthMm: 950, rotation: 0 })).toEqual({ width: 2100, depth: 950 });
    expect(footprint({ widthMm: 2100, depthMm: 950, rotation: 90 })).toEqual({ width: 950, depth: 2100 });
    expect(footprint({ widthMm: 1000, depthMm: 1000, rotation: 45 }).width).toBeCloseTo(1414.2, 1);
  });
  it("puts the corners around the centre", () => {
    const c = corners({ x: 1000, y: 500, widthMm: 2000, depthMm: 1000, rotation: 0 });
    expect(c).toEqual([
      [0, 0],
      [2000, 0],
      [2000, 1000],
      [0, 1000],
    ]);
  });
  it("uses a dashed stand in size when the catalogue has none", () => {
    expect(pieceSize({ widthMm: 2000, depthMm: 900, heightMm: null }, "Sofa")).toEqual({ widthMm: 2000, depthMm: 900, heightMm: 750, sized: true });
    expect(pieceSize({ widthMm: null, depthMm: 900, heightMm: null }, "Three Seater Sofa")).toMatchObject({ widthMm: 2100, sized: false });
    expect(pieceSize({ widthMm: null, depthMm: null, heightMm: null }, "Mystery")).toMatchObject({ widthMm: 600, depthMm: 600, sized: false });
  });
  it("moves pieces with a rescaled plan but keeps their size", () => {
    expect(scalePlacements([{ x: 1000, y: 2000, id: "a" }], 2)).toEqual([{ x: 2000, y: 4000, id: "a" }]);
    const list = [{ x: 1, y: 1 }];
    expect(scalePlacements(list, 0)).toBe(list);
  });
});

describe("rotation bounds", () => {
  it("keeps every angle between 0 and 359", () => {
    expect(normaliseRotation(360)).toBe(0);
    expect(normaliseRotation(-90)).toBe(270);
    expect(normaliseRotation(725)).toBe(5);
    expect(normaliseRotation(44.6)).toBe(45);
    expect(normaliseRotation(Number.NaN)).toBe(0);
  });
  it("turns a quarter onto the next square angle", () => {
    expect(quarterTurn(0)).toBe(90);
    expect(quarterTurn(270)).toBe(0);
    expect(quarterTurn(30)).toBe(90);
  });
  it("refuses saved rotations outside the range", () => {
    const base = { id: "7f1a3c52-5b0e-4b7e-9d43-3f0a8c2b1e11", slotOptionId: null, variantId: "7f1a3c52-5b0e-4b7e-9d43-3f0a8c2b1e12", roomId: null, x: 0, y: 0 };
    expect(placementSchema.safeParse({ ...base, rotation: 359 }).success).toBe(true);
    expect(placementSchema.safeParse({ ...base, rotation: 360 }).success).toBe(false);
    expect(placementSchema.safeParse({ ...base, rotation: -1 }).success).toBe(false);
    expect(placementSchema.safeParse({ ...base, rotation: 12.5 }).success).toBe(false);
  });
});

describe("overlap detection", () => {
  const sofa = { x: 1500, y: 1000, widthMm: 2000, depthMm: 900, rotation: 0 };
  it("finds pieces that overlap and ignores ones that only touch", () => {
    expect(boxesOverlap(sofa, { ...sofa, x: 2500 })).toBe(true);
    expect(boxesOverlap(sofa, { ...sofa, x: 3500 })).toBe(false);
    expect(boxesOverlap(sofa, { ...sofa, x: 3502 })).toBe(false);
  });
  it("accounts for rotation", () => {
    const table = { x: 3200, y: 1000, widthMm: 1200, depthMm: 400, rotation: 0 };
    expect(boxesOverlap(sofa, table)).toBe(false);
    // Closer in, the long table runs into the sofa, but turned a quarter it fits beside it.
    expect(boxesOverlap(sofa, { ...table, x: 2800 })).toBe(true);
    expect(boxesOverlap(sofa, { ...table, x: 2800, rotation: 90 })).toBe(false);
    expect(boxesOverlap({ ...sofa, rotation: 45 }, { ...sofa, x: 3700, rotation: 45 })).toBe(false);
  });
  it("flags walls and other pieces, and lets rugs sit underneath", () => {
    const wall = { x1: 0, y1: 0, x2: 5000, y2: 0, thickness: 90 };
    const warnings = layoutWarnings(
      [
        { id: "sofa", ...sofa },
        { id: "chair", x: 2400, y: 1200, widthMm: 800, depthMm: 800, rotation: 0 },
        { id: "rug", x: 1500, y: 1000, widthMm: 3000, depthMm: 2000, rotation: 0, flat: true },
        { id: "shelf", x: 4000, y: 100, widthMm: 800, depthMm: 400, rotation: 0 },
      ],
      [wall],
    );
    expect(warnings.get("sofa")).toEqual({ hitsWall: false, overlaps: ["chair"] });
    expect(warnings.get("chair")?.overlaps).toEqual(["sofa"]);
    expect(warnings.get("rug")).toEqual({ hitsWall: false, overlaps: [] });
    expect(warnings.get("shelf")?.hitsWall).toBe(true);
  });
  it("puts the walkway in front of the piece", () => {
    expect(walkwayBox(sofa)).toMatchObject({ x: 1500, y: 1750, widthMm: 2000, depthMm: 600 });
    const turned = walkwayBox({ ...sofa, rotation: 90 });
    expect(turned.x).toBeCloseTo(750);
    expect(turned.y).toBeCloseTo(1000);
    expect(wantsWalkway("Three Seater Sofa")).toBe(true);
    expect(wantsWalkway("Queen Bed")).toBe(true);
    expect(wantsWalkway("Bedside Table")).toBe(false);
  });
});

describe("piece colour", () => {
  it("reads the first colour word recorded for the product", () => {
    expect(colourFor("Oatmeal, walnut")).toBe("#d9ccb4");
    expect(colourFor("dark green velvet")).toBe("#6d7d5c");
    expect(colourFor(null)).toBe(DEFAULT_PIECE_COLOUR);
    expect(colourFor("Reddish")).toBe(DEFAULT_PIECE_COLOUR);
  });
});
