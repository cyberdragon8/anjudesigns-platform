import { describe, expect, it } from "vitest";
import { furnitureKind, furnitureParts, mountFor, pieceMaterials } from "@/lib/plans/furniture-shapes";
import { colourParts, colourWord, finishSurfaceKind, finishTarget, neutralSurfaces, roomSurfaces } from "@/lib/plans/materials";
import type { SceneFinish } from "@/lib/plans/scene";

const finish = (location: string, kind: SceneFinish["kind"], extra: Partial<SceneFinish> = {}): SceneFinish => ({ roomId: null, location, kind, name: "Finish", colourHex: null, finish: null, imageUrl: null, approved: false, ...extra });

describe("finish targets", () => {
  it("reads where a finish goes from the studio's words", () => {
    expect(finishTarget("Floor", "timber")).toBe("floor");
    expect(finishTarget("Walls", "paint")).toBe("walls");
    expect(finishTarget("Ceiling", "paint")).toBe("ceiling");
    expect(finishTarget("Skirting and Architraves", "paint")).toBe("skirting");
    expect(finishTarget("Kitchen Benchtop", "stone")).toBe("benchtop");
    expect(finishTarget("Kitchen Joinery", "paint")).toBe("joinery");
    expect(finishTarget("Wet Area Floor", "tile")).toBe("floor");
  });
  it("leaves out finishes for one wall or a splashback, since the plan does not say which wall", () => {
    expect(finishTarget("Feature Wall", "wallpaper")).toBeNull();
    expect(finishTarget("Splashback", "tile")).toBeNull();
  });
  it("falls back on the kind when the location says nothing", () => {
    expect(finishTarget("Throughout", "flooring")).toBe("floor");
    expect(finishTarget("Throughout", "paint")).toBe("walls");
    expect(finishTarget("Throughout", "fabric")).toBeNull();
  });
});

describe("surface kinds and colours", () => {
  it("tells carpet, stone, tile and timber floors apart", () => {
    expect(finishSurfaceKind({ kind: "flooring", name: "Wool Loop Pile", finish: null }, "floor")).toBe("carpet");
    expect(finishSurfaceKind({ kind: "flooring", name: "Engineered Oak Herringbone", finish: null }, "floor")).toBe("timber");
    expect(finishSurfaceKind({ kind: "tile", name: "Porcelain 600 x 600", finish: "matt" }, "floor")).toBe("tile");
    expect(finishSurfaceKind({ kind: "other", name: "Travertine", finish: "honed" }, "floor")).toBe("stone");
    expect(finishSurfaceKind({ kind: "paint", name: "Natural White", finish: "low sheen" }, "walls")).toBe("plaster");
  });
  it("uses the recorded colour, then colour words, then a neutral", () => {
    expect(roomSurfaces({ name: "Living", roomId: null }, [finish("Walls", "paint", { colourHex: "#A4B0A0" })]).walls.colour).toBe("#a4b0a0");
    expect(roomSurfaces({ name: "Living", roomId: null }, [finish("Floor", "timber", { name: "Smoked Walnut Board" })]).floor).toEqual({ kind: "timber", colour: "#5b4130" });
    expect(roomSurfaces({ name: "Living", roomId: null }, []).floor.kind).toBe("timber");
  });
  it("prefers a room's own finish over a project wide one, and approved over proposed", () => {
    const surfaces = roomSurfaces({ name: "Bedroom", roomId: "r1" }, [finish("Floor", "flooring", { name: "Oak", colourHex: "#b8925f" }), finish("Floor", "flooring", { roomId: "r1", name: "Wool Carpet", colourHex: "#cfc6b8" }), finish("Walls", "paint", { colourHex: "#111111" }), finish("Walls", "paint", { colourHex: "#eeeeee", approved: true })]);
    expect(surfaces.floor).toEqual({ kind: "carpet", colour: "#cfc6b8" });
    expect(surfaces.walls.colour).toBe("#eeeeee");
  });
  it("suits the neutral floor to the room", () => {
    expect(neutralSurfaces("Main Bathroom").floor.kind).toBe("tile");
    expect(neutralSurfaces("Main Bedroom").floor.kind).toBe("carpet");
    expect(neutralSurfaces("Kitchen").benchtop?.kind).toBe("stone");
    expect(neutralSurfaces("Alfresco").floor.kind).toBe("stone");
  });
  it("reads colour words, longest match first at the same place", () => {
    expect(colourWord("Warm White")?.hex).toBe("#f1ece2");
    expect(colourParts("Natural Oak and Flax")).toEqual([
      { hex: "#cdb894", wood: true },
      { hex: "#d4c7ac", wood: false },
    ]);
  });
});

describe("furniture kinds", () => {
  it("knows each kind of piece from its words", () => {
    expect(furnitureKind("Sofa Halcyon 3 Seater Sofa sofa")).toBe("sofa");
    expect(furnitureKind("Lounge Chair")).toBe("armchair");
    expect(furnitureKind("Bedside Table Laurel bedside_table")).toBe("bedside");
    expect(furnitureKind("Console Calder Console console_table")).toBe("console");
    expect(furnitureKind("Pendant Light Dune Pendant pendant_light")).toBe("pendant");
    expect(furnitureKind("Table Lamp Hollow")).toBe("table-lamp");
    expect(furnitureKind("Wall Light Arc")).toBe("wall-light");
    expect(furnitureKind("Rug Tidal Wool Rug")).toBe("rug");
    expect(furnitureKind("Dining Chair Arden")).toBe("dining-chair");
    expect(furnitureKind("Something Else")).toBe("other");
  });
  it("mounts lights, mirrors and art where they belong", () => {
    expect(mountFor("pendant")).toBe("ceiling");
    expect(mountFor("mirror")).toBe("wall");
    expect(mountFor("table-lamp")).toBe("surface");
    expect(mountFor("sofa")).toBe("floor");
  });
  it("keeps every kind's parts inside the product's size", () => {
    const kinds = ["sofa", "armchair", "bed", "dining-table", "coffee-table", "side-table", "bedside", "desk", "dining-chair", "stool", "sideboard", "console", "shelving", "rug", "floor-lamp", "table-lamp", "mirror", "artwork", "plant", "other"] as const;
    for (const kind of kinds) {
      for (const p of furnitureParts(kind, 1.2, 0.8, 0.9)) {
        expect(Math.abs(p.at[0]) + p.size[0] / 2, kind).toBeLessThanOrEqual(0.6 + 1e-6);
        expect(p.at[1] - p.size[1] / 2, kind).toBeGreaterThanOrEqual(-1e-6);
        expect(p.at[1] + p.size[1] / 2, kind).toBeLessThanOrEqual(0.9 + 1e-6);
      }
    }
  });
  it("gives a woven chair its seat and a wood frame", () => {
    const looks = pieceMaterials("dining-chair", { colour: "Natural Oak", materials: "Solid oak, woven paper cord seat", hint: "Dining Chair" }, "#cdb894");
    expect(looks.main.kind).toBe("rattan");
    expect(looks.accent.kind).toBe("timber");
  });
  it("dresses an upholstered bed in fabric with a timber frame", () => {
    const looks = pieceMaterials("bed", { colour: "Natural Oak and Flax", materials: "Solid oak frame, upholstered linen bedhead", hint: "Bed" }, "#cdb894");
    expect(looks.main).toEqual({ kind: "fabric", colour: "#d4c7ac" });
    expect(looks.accent).toEqual({ kind: "timber", colour: "#cdb894" });
  });
});
