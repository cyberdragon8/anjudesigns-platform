import { describe, expect, it } from "vitest";
import type { PlanGeometry } from "@/lib/plans/geometry";
import type { Piece } from "@/lib/plans/layout";
import { buildSceneModel, type SceneFinish } from "@/lib/plans/scene";

// Two rooms side by side, 4 m by 3 m each, with a door in the wall between them and a window on the front.
const plan: PlanGeometry = {
  ceilingHeight: 2700,
  walls: [
    { id: "top", x1: 0, y1: 0, x2: 8000, y2: 0, thickness: 200, external: true },
    { id: "bottom", x1: 0, y1: 3000, x2: 8000, y2: 3000, thickness: 200, external: true },
    { id: "left", x1: 0, y1: 0, x2: 0, y2: 3000, thickness: 200, external: true },
    { id: "right", x1: 8000, y1: 0, x2: 8000, y2: 3000, thickness: 200, external: true },
    { id: "mid", x1: 4000, y1: 0, x2: 4000, y2: 3000, thickness: 90, external: false },
  ],
  openings: [
    { id: "door", wallId: "mid", type: "door", offset: 1000, width: 820, head: 2100, sill: 0 },
    { id: "win", wallId: "bottom", type: "window", offset: 1000, width: 2000, head: 2400, sill: 900 },
  ],
  rooms: [
    { id: "a", name: "Living", roomId: null, x: 0, y: 0, width: 4000, depth: 3000 },
    { id: "b", name: "Bedroom", roomId: null, x: 4000, y: 0, width: 4000, depth: 3000 },
  ],
};

const sofa: Piece = { id: "p1", slotOptionId: null, variantId: "v", roomId: null, x: 2000, y: 1500, rotation: 90, name: "Sofa", productName: "Halcyon Sofa", size: { widthMm: 2300, depthMm: 980, heightMm: 780, sized: true }, colour: "#d9ccb4", imageUrl: null, walkway: true, flat: false };

describe("buildSceneModel", () => {
  it("works in metres with the plan's top left as the origin", () => {
    const model = buildSceneModel(plan);
    expect(model.ceilingHeight).toBe(2.7);
    expect(model.bounds).toEqual({ minX: 0, maxX: 8, minZ: 0, maxZ: 3 });
    expect(model.centre).toEqual([4, 1.5]);
    expect(model.span).toBe(8);
    expect(model.rooms[1].outline).toEqual([
      [4, 0],
      [8, 0],
      [8, 3],
      [4, 3],
    ]);
  });

  it("splits walls around doors and windows", () => {
    const model = buildSceneModel(plan);
    // Plain walls are one block each. The door wall has two sides and a head. The window wall has two sides, a sill and a head.
    expect(model.walls.filter((w) => w.wallId === "mid")).toHaveLength(3);
    expect(model.walls.filter((w) => w.wallId === "bottom")).toHaveLength(4);
    const head = model.walls.find((w) => w.wallId === "mid" && w.size[1] < 1)!;
    expect(head.size[1]).toBeCloseTo(0.6);
    expect(head.position[1]).toBeCloseTo(2.4);
  });

  it("places openings at the middle of their gap", () => {
    const door = buildSceneModel(plan).openings.find((o) => o.id === "door")!;
    expect(door.position[0]).toBeCloseTo(4);
    expect(door.position[2]).toBeCloseTo(1.41);
    expect(door.width).toBeCloseTo(0.82);
    expect(door.head).toBeCloseTo(2.1);
  });

  it("draws placed pieces where the designer put them, turned the same way", () => {
    const [piece] = buildSceneModel(plan, [sofa]).furniture;
    expect(piece.position).toEqual([2, 0, 1.5]);
    expect(piece.rotationY).toBeCloseTo(-Math.PI / 2);
    expect([piece.width, piece.depth, piece.height]).toEqual([2.3, 0.98, 0.78]);
    expect(piece.placed).toBe(true);
  });

  it("sets out unplaced furniture in rows only when nothing is placed", () => {
    const furniture = [{ key: "s:0", planRoomId: "a", name: "Chair", widthMm: 500, depthMm: 500, heightMm: 800 }];
    expect(buildSceneModel(plan, [], [], { furniture }).furniture).toHaveLength(1);
    expect(buildSceneModel(plan, [sofa], [], { furniture }).furniture.map((f) => f.id)).toEqual(["p1"]);
  });
});

describe("materials and furniture in the scene", () => {
  const finish = (location: string, kind: SceneFinish["kind"], extra: Partial<SceneFinish> = {}): SceneFinish => ({ roomId: null, location, kind, name: "Finish", colourHex: null, finish: null, imageUrl: null, approved: false, ...extra });

  it("paints each side of a shared wall in its own room's colour", () => {
    const linked: PlanGeometry = { ...plan, rooms: plan.rooms.map((r) => ({ ...r, roomId: r.id === "a" ? "00000000-0000-4000-8000-00000000000a" : "00000000-0000-4000-8000-00000000000b" })) };
    const model = buildSceneModel(linked, [], [finish("Walls", "paint", { roomId: "00000000-0000-4000-8000-00000000000a", colourHex: "#a4b0a0" })]);
    const sage = model.surfaces.find((s) => s.spec.colour === "#a4b0a0");
    expect(sage).toBeDefined();
    // Every sage face is on the living room's side: x below the middle wall's far face.
    const xs = sage!.positions.filter((_, i) => i % 3 === 0);
    expect(Math.max(...xs)).toBeLessThanOrEqual(4.05);
    expect(model.rooms[1].surfaces.walls.colour).not.toBe("#a4b0a0");
  });

  it("adds skirtings, frames, glass and a light for every room", () => {
    const model = buildSceneModel(plan);
    expect(model.fixtures.some((f) => f.slot === "glass")).toBe(true);
    expect(model.fixtures.filter((f) => f.slot === "trim")).toHaveLength(6);
    expect(model.floorShadows.indices.length).toBeGreaterThan(0);
    expect(model.lights.filter((l) => l.kind === "room")).toHaveLength(2);
  });

  it("draws a sofa from parts that stay inside its size", () => {
    const [piece] = buildSceneModel(plan, [{ ...sofa, look: { hint: "Sofa Halcyon 3 Seater Sofa sofa", colour: "Oatmeal", materials: "Linen, oak legs" } }]).furniture;
    expect(piece.kind).toBe("sofa");
    expect(piece.parts.length).toBeGreaterThan(6);
    for (const p of piece.parts) {
      expect(Math.abs(p.at[0]) + p.size[0] / 2).toBeLessThanOrEqual(piece.width / 2 + 1e-6);
      expect(p.at[1] + p.size[1] / 2).toBeLessThanOrEqual(piece.height + 1e-6);
      expect(Math.abs(p.at[2]) + p.size[2] / 2).toBeLessThanOrEqual(piece.depth / 2 + 1e-6);
    }
    expect(piece.materials.main).toEqual({ kind: "fabric", colour: "#d9ccb4" });
  });

  it("sets a lamp on the table beneath it and hangs a pendant from the ceiling", () => {
    const table: Piece = { ...sofa, id: "t", rotation: 0, name: "Bedside Table", productName: "Laurel", size: { widthMm: 500, depthMm: 420, heightMm: 560, sized: true }, look: { hint: "Bedside Table", colour: "Natural Oak", materials: "Solid oak" } };
    const lamp: Piece = { ...table, id: "l", name: "Table Lamp", size: { widthMm: 380, depthMm: 380, heightMm: 560, sized: true }, look: { hint: "Table Lamp", colour: "Sand", materials: "Ceramic, linen shade" } };
    const pendant: Piece = { ...table, id: "p", x: 6000, name: "Pendant Light", size: { widthMm: 600, depthMm: 600, heightMm: 380, sized: true }, look: { hint: "Pendant Light", colour: "Natural Linen", materials: "Linen shade" } };
    const model = buildSceneModel(plan, [table, lamp, pendant]);
    expect(model.furniture.find((f) => f.id === "l")!.position[1]).toBeCloseTo(0.56);
    const hung = model.furniture.find((f) => f.id === "p")!;
    expect(hung.position[1] + hung.height).toBeLessThanOrEqual(2.7);
    expect(hung.position[1]).toBeGreaterThanOrEqual(1.9);
    expect(model.lights.find((l) => l.id === "p")!.kind).toBe("fitting");
    // The bedroom has its own fitting now, so only the living room keeps a plain ceiling light.
    expect(model.lights.filter((l) => l.kind === "room").map((l) => l.planRoomId)).toEqual(["a"]);
  });
});
