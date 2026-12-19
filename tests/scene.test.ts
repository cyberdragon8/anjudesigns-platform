import { describe, expect, it } from "vitest";
import type { PlanGeometry } from "@/lib/plans/geometry";
import type { Piece } from "@/lib/plans/layout";
import { buildSceneModel } from "@/lib/plans/scene";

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
