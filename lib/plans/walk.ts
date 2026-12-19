import { blocksWalking } from "./furniture-shapes";
import { roomAt, type SceneModel } from "./scene";

// Walking through a plan: what blocks the way, how a step slides along a wall instead of passing through it, and
// where to stand when jumping into a room. Pure, in scene metres, so it is the same in every view and easy to test.

export const EYE_HEIGHT = 1.6;
// How far the viewer keeps from walls and furniture.
export const BODY_RADIUS = 0.22;

// Something in the way, as a turned rectangle on the floor: its centre, half its width and depth, and its turn.
export type Collider = { x: number; z: number; hx: number; hz: number; angle: number };

// Anything solid below waist height blocks the way. A wall above a door or a window head does not.
const WAIST = 1.0;

export function walkColliders(model: SceneModel): Collider[] {
  const walls = model.walls.filter((w) => w.position[1] - w.size[1] / 2 < WAIST).map((w) => ({ x: w.position[0], z: w.position[2], hx: w.size[0] / 2, hz: w.size[2] / 2, angle: w.rotationY }));
  const glass = model.fixtures.filter((f) => f.slot !== "trim" && f.position[1] - f.size[1] / 2 < WAIST).map((f) => ({ x: f.position[0], z: f.position[2], hx: f.size[0] / 2, hz: Math.max(0.03, f.size[2] / 2), angle: f.rotationY }));
  const furniture = model.furniture.filter((f) => blocksWalking(f.kind, f.mount) && f.height > 0.25).map((f) => ({ x: f.position[0], z: f.position[2], hx: f.width / 2, hz: f.depth / 2, angle: f.rotationY }));
  return [...walls, ...glass, ...furniture];
}

// Moves a circle out of one rectangle, or leaves it where it is when they do not touch.
function pushFrom(c: Collider, x: number, z: number, radius: number): [number, number] | null {
  const cos = Math.cos(c.angle);
  const sin = Math.sin(c.angle);
  const dx = x - c.x;
  const dz = z - c.z;
  // Into the rectangle's own frame: a turn of -angle about the vertical.
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  const px = Math.max(-c.hx, Math.min(c.hx, lx));
  const pz = Math.max(-c.hz, Math.min(c.hz, lz));
  let ox = lx - px;
  let oz = lz - pz;
  const d = Math.hypot(ox, oz);
  if (d >= radius) return null;
  let nx: number;
  let nz: number;
  if (d > 1e-9) {
    nx = lx + (ox / d) * (radius - d);
    nz = lz + (oz / d) * (radius - d);
  } else {
    // The centre is inside: leave by the nearest side.
    const toX = c.hx - Math.abs(lx);
    const toZ = c.hz - Math.abs(lz);
    if (toX < toZ) {
      ox = Math.sign(lx) || 1;
      nx = ox * (c.hx + radius);
      nz = lz;
    } else {
      oz = Math.sign(lz) || 1;
      nx = lx;
      nz = oz * (c.hz + radius);
    }
  }
  // Back out of the rectangle's frame.
  return [c.x + nx * cos + nz * sin, c.z - nx * sin + nz * cos];
}

export function pushOut(x: number, z: number, colliders: Collider[], radius = BODY_RADIUS): [number, number] {
  let px = x;
  let pz = z;
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (const c of colliders) {
      const out = pushFrom(c, px, pz, radius);
      if (out) {
        [px, pz] = out;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return [px, pz];
}

export const blocked = (x: number, z: number, colliders: Collider[], radius = BODY_RADIUS) => colliders.some((c) => pushFrom(c, x, z, radius - 0.001) !== null);

// One step, taken in short pieces so a quick step cannot pass through a thin wall. Sliding along a wall keeps
// whatever part of the step runs along it.
export function step(x: number, z: number, dx: number, dz: number, colliders: Collider[], radius = BODY_RADIUS): [number, number] {
  const distance = Math.hypot(dx, dz);
  const pieces = Math.max(1, Math.ceil(distance / (radius * 0.4)));
  let px = x;
  let pz = z;
  for (let i = 0; i < pieces; i++) [px, pz] = pushOut(px + dx / pieces, pz + dz / pieces, colliders, radius);
  return [px, pz];
}

// A clear place to stand near a point, searching outward in rings. Used when jumping into a room whose middle
// is taken by a table or a bed.
export function clearSpot(x: number, z: number, colliders: Collider[], within?: (x: number, z: number) => boolean, radius = BODY_RADIUS): [number, number] {
  const ok = (px: number, pz: number) => !blocked(px, pz, colliders, radius + 0.08) && (!within || within(px, pz));
  if (ok(x, z)) return [x, z];
  for (let ring = 1; ring <= 16; ring++) {
    const r = ring * 0.2;
    const steps = ring * 8;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const px = x + Math.cos(a) * r;
      const pz = z + Math.sin(a) * r;
      if (ok(px, pz)) return [px, pz];
    }
  }
  return [x, z];
}

// Where to stand on entering a room, and which way to face: from a clear spot near the middle, looking across the
// longest way of the room towards its far side.
export function entryPose(model: SceneModel, roomId: string, colliders: Collider[]): { x: number; z: number; yaw: number } | null {
  const room = model.rooms.find((r) => r.id === roomId);
  if (!room) return null;
  const xs = room.outline.map((p) => p[0]);
  const zs = room.outline.map((p) => p[1]);
  const width = Math.max(...xs) - Math.min(...xs);
  const depth = Math.max(...zs) - Math.min(...zs);
  // Start back from the middle along the room's long side, so most of the room is in view.
  const back = Math.max(width, depth) * 0.3;
  const alongX = width >= depth;
  const sx = alongX ? room.centre[0] - back : room.centre[0];
  const sz = alongX ? room.centre[1] : room.centre[1] + back;
  const inside = (px: number, pz: number) => roomAt([room], px, pz) !== null;
  const [x, z] = clearSpot(sx, sz, colliders, inside);
  // Face the middle of the room, or straight along it if standing at the middle.
  const fx = room.centre[0] - x;
  const fz = room.centre[1] - z;
  const yaw = Math.hypot(fx, fz) > 0.3 ? Math.atan2(-fx, -fz) : alongX ? -Math.PI / 2 : 0;
  return { x, z, yaw };
}

// Which way is forward for a viewer turned by yaw, in the camera's convention: yaw 0 looks along -z (up the plan).
export const forwardOf = (yaw: number): [number, number] => [-Math.sin(yaw), -Math.cos(yaw)];
export const rightOf = (yaw: number): [number, number] => [Math.cos(yaw), -Math.sin(yaw)];

// Levels of a home, read from the plan names so no new field is needed: Basement below Ground Floor, below
// First Floor and Upper Floor, below Attic. Names with no level words keep their order after the ground floor.
export function levelOrder(name: string): number {
  const n = name.toLowerCase();
  if (/basement|cellar|undercroft/.test(n)) return -2;
  if (/lower ground|lower level|garden level/.test(n)) return -1;
  if (/ground|\bgf\b|main floor|entry level/.test(n)) return 0;
  const level = n.match(/\blevel\s*(\d+)\b|\bl(\d)\b/);
  if (level) return Number(level[1] ?? level[2]);
  if (/first|1st|upper|upstairs/.test(n)) return 1;
  if (/second|2nd/.test(n)) return 2;
  if (/third|3rd/.test(n)) return 3;
  if (/attic|loft|roof/.test(n)) return 9;
  return 0.5;
}

export function sortLevels<T extends { name: string; createdAt?: Date | string | null }>(plans: T[]): T[] {
  const time = (p: T) => (p.createdAt ? new Date(p.createdAt).getTime() : 0);
  return [...plans].sort((a, b) => levelOrder(a.name) - levelOrder(b.name) || time(a) - time(b));
}
