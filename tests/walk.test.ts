import { describe, expect, it } from "vitest";
import type { PlanGeometry } from "@/lib/plans/geometry";
import type { Piece } from "@/lib/plans/layout";
import { buildSceneModel } from "@/lib/plans/scene";
import { BODY_RADIUS, blocked, clearSpot, entryPose, forwardOf, levelOrder, pushOut, sortLevels, step, walkColliders, type Collider } from "@/lib/plans/walk";

// Two rooms, 4 m by 3 m, joined by a door in the wall between them at z 1.0 to 1.82.
const plan: PlanGeometry = {
  ceilingHeight: 2700,
  walls: [
    { id: "top", x1: 0, y1: 0, x2: 8000, y2: 0, thickness: 200, external: true },
    { id: "bottom", x1: 0, y1: 3000, x2: 8000, y2: 3000, thickness: 200, external: true },
    { id: "left", x1: 0, y1: 0, x2: 0, y2: 3000, thickness: 200, external: true },
    { id: "right", x1: 8000, y1: 0, x2: 8000, y2: 3000, thickness: 200, external: true },
    { id: "mid", x1: 4000, y1: 0, x2: 4000, y2: 3000, thickness: 100, external: false },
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
const bed: Piece = { id: "bed", slotOptionId: null, variantId: "v", roomId: null, x: 6000, y: 1500, rotation: 0, name: "Bed", productName: "Bed", size: { widthMm: 1600, depthMm: 2100, heightMm: 1000, sized: true }, colour: "#ccc", imageUrl: null, walkway: true, flat: false, look: { hint: "Bed", colour: null, materials: null } };
const rug: Piece = { ...bed, id: "rug", x: 2000, name: "Rug", size: { widthMm: 2000, depthMm: 1500, heightMm: 15, sized: true }, flat: true, look: { hint: "Rug", colour: null, materials: null } };

const model = buildSceneModel(plan, [bed, rug]);
const colliders = walkColliders(model);

describe("collision", () => {
  const wall: Collider = { x: 0, z: 0, hx: 2, hz: 0.05, angle: 0 };
  it("pushes a viewer out of a wall to their own side", () => {
    const [, z] = pushOut(0, 0.1, [wall]);
    expect(z).toBeCloseTo(0.05 + BODY_RADIUS);
    const [, z2] = pushOut(0, -0.1, [wall]);
    expect(z2).toBeCloseTo(-0.05 - BODY_RADIUS);
  });
  it("works for turned rectangles", () => {
    const turned: Collider = { ...wall, angle: Math.PI / 2 };
    const [x] = pushOut(0.1, 0, [turned]);
    expect(Math.abs(x)).toBeCloseTo(0.05 + BODY_RADIUS);
  });
  it("slides along a wall instead of stopping dead", () => {
    const [x, z] = step(0, 0.4, 1, -1, [wall]);
    expect(x).toBeCloseTo(1, 1);
    expect(z).toBeGreaterThanOrEqual(0.05 + BODY_RADIUS - 1e-6);
  });
  it("does not let a fast step pass through a thin wall", () => {
    const [, z] = step(0, 0.5, 0, -2, [wall]);
    expect(z).toBeGreaterThan(0);
  });
});

describe("walking a plan", () => {
  it("blocks walls, the window sill and the bed, but not the rug or the door head", () => {
    expect(blocked(4, 0.5, colliders)).toBe(true);
    expect(blocked(6, 1.5, colliders)).toBe(true);
    expect(blocked(2, 1.5, colliders)).toBe(false);
    expect(blocked(2, 2.95, colliders)).toBe(true);
  });
  it("walks through the doorway from one room to the next", () => {
    let x = 3.4;
    let z = 1.41;
    for (let i = 0; i < 40; i++) [x, z] = step(x, z, 0.05, 0, colliders);
    expect(x).toBeGreaterThan(4.5);
  });
  it("cannot walk through the wall beside the door", () => {
    let x = 3.4;
    let z = 0.5;
    for (let i = 0; i < 40; i++) [x, z] = step(x, z, 0.05, 0, colliders);
    expect(x).toBeLessThan(4 - 0.05);
  });
  it("finds a clear spot to stand when the middle of a room is taken", () => {
    const [x, z] = clearSpot(6, 1.5, colliders);
    expect(blocked(x, z, colliders)).toBe(false);
  });
  it("enters a room at a clear spot facing into it", () => {
    const pose = entryPose(model, "b", colliders)!;
    expect(blocked(pose.x, pose.z, colliders)).toBe(false);
    expect(pose.x).toBeGreaterThan(4);
    const [fx] = forwardOf(pose.yaw);
    expect(fx).toBeGreaterThan(0);
  });
});

describe("levels", () => {
  it("orders levels from the plan names", () => {
    expect(levelOrder("Basement")).toBeLessThan(levelOrder("Ground Floor"));
    expect(levelOrder("Ground Floor")).toBeLessThan(levelOrder("First Floor"));
    expect(levelOrder("Upper Floor")).toBeLessThan(levelOrder("Attic"));
    expect(levelOrder("Level 2")).toBe(2);
    const sorted = sortLevels([{ name: "Upper Floor" }, { name: "Ground Floor" }, { name: "Lower Ground" }]);
    expect(sorted.map((p) => p.name)).toEqual(["Lower Ground", "Ground Floor", "Upper Floor"]);
  });
});
