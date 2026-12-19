import { wallLength, type Opening, type PlanGeometry, type PlanRoom, type Wall } from "@/lib/plans/geometry";

// The photo tour's geometry. Pure, so it runs the same in the capture, the viewer, the server and the tests.
//
// Plan space is whole millimetres with x running right and y running down the page. In 3D, plan x is x, plan y is z
// and height is y, so a plan point (x, y) at height h is the 3D point (x, h, y) in metres.
//
// A panorama is an equirectangular image twice as wide as it is high. Its horizontal centre looks up the page
// (towards smaller plan y). Moving right in the image turns clockwise as seen on the plan, so a quarter of the way
// right of centre looks along plan x. The top row looks straight up and the bottom row straight down.

export const EYE_HEIGHT_MM = 1600;
// Standing points keep this far from any wall so the camera never sits inside one.
export const WALL_CLEARANCE_MM = 300;

export type Point = { x: number; y: number };
export type Vec3 = [number, number, number];

// Turning angle from one plan point to another: 0 looks up the page, a quarter turn (PI / 2) looks along plan x.
export const planYaw = (from: Point, to: Point) => Math.atan2(to.x - from.x, -(to.y - from.y));

// Angle brought into -PI to PI.
export function wrapAngle(a: number) {
  const t = (((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return t - Math.PI;
}

// A 3D direction (three.js axes: x along plan x, y up, z along plan y) from a turning angle and a tilt (up is positive).
export function directionFromYawPitch(yaw: number, pitch: number): Vec3 {
  const c = Math.cos(pitch);
  return [Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c];
}

export function yawPitchFromDirection([x, y, z]: Vec3): { yaw: number; pitch: number } {
  const length = Math.hypot(x, y, z) || 1;
  return { yaw: Math.atan2(x, -z), pitch: Math.asin(Math.max(-1, Math.min(1, y / length))) };
}

// Where a direction lands on the panorama, from 0 to 1 across and down. The viewer's shader uses the same formula.
export function uvFromDirection(direction: Vec3): { u: number; v: number } {
  const { yaw, pitch } = yawPitchFromDirection(direction);
  return { u: 0.5 + yaw / (2 * Math.PI), v: 0.5 - pitch / Math.PI };
}

export function directionFromUv(u: number, v: number): Vec3 {
  return directionFromYawPitch((u - 0.5) * 2 * Math.PI, (0.5 - v) * Math.PI);
}

// The corner points of a room: its own outline when it has one, otherwise its rectangle.
export function roomPolygon(room: Pick<PlanRoom, "x" | "y" | "width" | "depth" | "outline">): Point[] {
  if (room.outline?.length) return room.outline.map(([x, y]) => ({ x, y }));
  return [
    { x: room.x, y: room.y },
    { x: room.x + room.width, y: room.y },
    { x: room.x + room.width, y: room.y + room.depth },
    { x: room.x, y: room.y + room.depth },
  ];
}

export function insidePolygon(p: Point, polygon: Point[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function distanceToSegment(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

// How far a point is from the nearest edge of a polygon.
export function distanceToEdge(p: Point, polygon: Point[]) {
  let best = Infinity;
  for (let i = 0; i < polygon.length; i++) best = Math.min(best, distanceToSegment(p, polygon[i], polygon[(i + 1) % polygon.length]));
  return best;
}

// Where the camera stands by default: the middle of the room. For a shape such as an L, whose middle can fall
// outside the room, the point inside the room that is furthest from every edge is used instead.
export function defaultStandingPoint(room: Pick<PlanRoom, "x" | "y" | "width" | "depth" | "outline">): Point {
  const polygon = roomPolygon(room);
  const xs = polygon.map((p) => p.x);
  const ys = polygon.map((p) => p.y);
  const centre = { x: Math.round((Math.min(...xs) + Math.max(...xs)) / 2), y: Math.round((Math.min(...ys) + Math.max(...ys)) / 2) };
  if (!room.outline || (insidePolygon(centre, polygon) && distanceToEdge(centre, polygon) >= WALL_CLEARANCE_MM)) return centre;
  let best = centre;
  let bestDistance = -1;
  const steps = 24;
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  for (let i = 1; i < steps; i++) {
    for (let j = 1; j < steps; j++) {
      const p = { x: Math.round(minX + ((maxX - minX) * i) / steps), y: Math.round(minY + ((maxY - minY) * j) / steps) };
      if (!insidePolygon(p, polygon)) continue;
      const d = distanceToEdge(p, polygon);
      if (d > bestDistance) {
        bestDistance = d;
        best = p;
      }
    }
  }
  return best;
}

// A standing point the designer chose, kept only while it is still inside the room and clear of its walls.
// Otherwise the room's default is used, so a plan edit can never leave the camera inside a wall or another room.
export function standingPointFor(room: Pick<PlanRoom, "x" | "y" | "width" | "depth" | "outline">, chosen: Point | null): Point {
  if (chosen) {
    const polygon = roomPolygon(room);
    if (insidePolygon(chosen, polygon) && distanceToEdge(chosen, polygon) >= WALL_CLEARANCE_MM) return { x: Math.round(chosen.x), y: Math.round(chosen.y) };
  }
  return defaultStandingPoint(room);
}

// Which room of the plan a point falls in, if any.
export function roomAt(plan: Pick<PlanGeometry, "rooms">, p: Point): PlanRoom | null {
  return plan.rooms.find((r) => insidePolygon(p, roomPolygon(r))) ?? null;
}

export type Passage = { key: string; a: string; b: string; at: Point; width: number; kind: "door" | "open" };

function doorCentre(wall: Wall, opening: Opening) {
  const length = wallLength(wall) || 1;
  const along = opening.offset + opening.width / 2;
  const ux = (wall.x2 - wall.x1) / length;
  const uy = (wall.y2 - wall.y1) / length;
  return { at: { x: wall.x1 + ux * along, y: wall.y1 + uy * along }, normal: { x: -uy, y: ux } };
}

// Every way through from one room to another: each door with a room on both sides, and each open stretch where two
// rooms meet with no wall between them (an open plan living and dining room, for example).
export function passages(plan: Pick<PlanGeometry, "rooms" | "walls" | "openings">): Passage[] {
  const out: Passage[] = [];
  const walls = new Map(plan.walls.map((w) => [w.id, w]));
  for (const opening of plan.openings) {
    if (opening.type !== "door") continue;
    const wall = walls.get(opening.wallId);
    if (!wall) continue;
    const { at, normal } = doorCentre(wall, opening);
    const reach = wall.thickness / 2 + 250;
    const one = roomAt(plan, { x: at.x + normal.x * reach, y: at.y + normal.y * reach });
    const two = roomAt(plan, { x: at.x - normal.x * reach, y: at.y - normal.y * reach });
    if (!one || !two || one.id === two.id) continue;
    out.push({ key: opening.id, a: one.id, b: two.id, at: { x: Math.round(at.x), y: Math.round(at.y) }, width: opening.width, kind: "door" });
  }
  // Open stretches: rectangle rooms that share part of an edge with no wall running along it.
  for (let i = 0; i < plan.rooms.length; i++) {
    for (let j = i + 1; j < plan.rooms.length; j++) {
      const a = plan.rooms[i];
      const b = plan.rooms[j];
      if (a.outline || b.outline) continue;
      if (out.some((p) => (p.a === a.id && p.b === b.id) || (p.a === b.id && p.b === a.id))) continue;
      const shared = sharedEdge(a, b);
      if (!shared || shared.length < 600) continue;
      if (plan.walls.some((w) => wallCovers(w, shared))) continue;
      out.push({ key: `open-${a.id}-${b.id}`, a: a.id, b: b.id, at: shared.mid, width: Math.round(shared.length), kind: "open" });
    }
  }
  return out;
}

type Shared = { vertical: boolean; line: number; from: number; to: number; length: number; mid: Point };

function sharedEdge(a: PlanRoom, b: PlanRoom): Shared | null {
  const near = (p: number, q: number) => Math.abs(p - q) <= 60;
  const overlap = (a1: number, a2: number, b1: number, b2: number) => ({ from: Math.max(a1, b1), to: Math.min(a2, b2) });
  for (const [x, other] of [
    [a.x + a.width, b.x],
    [a.x, b.x + b.width],
  ] as const) {
    if (!near(x, other)) continue;
    const o = overlap(a.y, a.y + a.depth, b.y, b.y + b.depth);
    if (o.to - o.from > 0) return { vertical: true, line: x, ...o, length: o.to - o.from, mid: { x: Math.round(x), y: Math.round((o.from + o.to) / 2) } };
  }
  for (const [y, other] of [
    [a.y + a.depth, b.y],
    [a.y, b.y + b.depth],
  ] as const) {
    if (!near(y, other)) continue;
    const o = overlap(a.x, a.x + a.width, b.x, b.x + b.width);
    if (o.to - o.from > 0) return { vertical: false, line: y, ...o, length: o.to - o.from, mid: { x: Math.round((o.from + o.to) / 2), y: Math.round(y) } };
  }
  return null;
}

// Whether a wall runs along most of a shared edge, which makes it a wall rather than an open stretch.
function wallCovers(w: Wall, shared: Shared) {
  const tolerance = Math.max(60, w.thickness);
  if (shared.vertical) {
    if (Math.abs(w.x1 - w.x2) > 60 || Math.abs(w.x1 - shared.line) > tolerance) return false;
    const covered = Math.min(Math.max(w.y1, w.y2), shared.to) - Math.max(Math.min(w.y1, w.y2), shared.from);
    return covered >= (shared.to - shared.from) * 0.5;
  }
  if (Math.abs(w.y1 - w.y2) > 60 || Math.abs(w.y1 - shared.line) > tolerance) return false;
  const covered = Math.min(Math.max(w.x1, w.x2), shared.to) - Math.max(Math.min(w.x1, w.x2), shared.from);
  return covered >= (shared.to - shared.from) * 0.5;
}

export type Hotspot = { key: string; toRoom: string; label: string; yaw: number; pitch: number; distanceMm: number };

// The way-through markers for one room's panorama: one for each passage to another room in the tour, placed in the
// direction of the doorway as seen from the room's standing point, a little below eye level, where a doorway's
// threshold would be. When two passages lead to the same room, the nearer one is kept.
export function hotspotsFor(plan: Pick<PlanGeometry, "rooms" | "walls" | "openings">, roomId: string, standing: Map<string, Point>, inTour: Set<string>): Hotspot[] {
  const from = standing.get(roomId);
  if (!from) return [];
  const best = new Map<string, Hotspot>();
  for (const p of passages(plan)) {
    if (p.a !== roomId && p.b !== roomId) continue;
    const to = p.a === roomId ? p.b : p.a;
    if (!inTour.has(to) || !standing.has(to)) continue;
    const distance = Math.hypot(p.at.x - from.x, p.at.y - from.y);
    // Aim at a point 1.1 metres up in the doorway, comfortably inside a standard 2.1 metre door.
    const pitch = Math.atan2(1100 - EYE_HEIGHT_MM, Math.max(distance, 300));
    const room = plan.rooms.find((r) => r.id === to);
    const spot: Hotspot = { key: p.key, toRoom: to, label: room?.name ?? "Next Room", yaw: planYaw(from, p.at), pitch, distanceMm: Math.round(distance) };
    const current = best.get(to);
    if (!current || spot.distanceMm < current.distanceMm) best.set(to, spot);
  }
  return [...best.values()].sort((a, b) => a.yaw - b.yaw);
}

// The turning angle to face on arriving through a passage: looking on into the new room, the way the visitor walked.
export function arrivalYaw(from: Point, to: Point) {
  return planYaw(from, to);
}

// Which way the middle of the picture sent to the image model should face. Image models compose around the middle
// of a picture and are least careful at its edges, where a 360 degree picture joins up. So when furniture has been
// placed, the middle faces the furniture (weighted by footprint, rugs aside), and the join falls behind the camera.
// With nothing placed, the middle is chosen so the join falls as far as possible from every doorway and window.
export function chooseCentreYaw(from: Point, pieces: { x: number; y: number; area: number; flat?: boolean }[], openings: Point[]): number {
  const standing = pieces.filter((p) => !p.flat);
  const weighted = standing.length ? standing : pieces;
  if (weighted.length) {
    let sx = 0;
    let sy = 0;
    for (const p of weighted) {
      const yaw = planYaw(from, p);
      sx += Math.sin(yaw) * p.area;
      sy += Math.cos(yaw) * p.area;
    }
    if (Math.hypot(sx, sy) > 1e-6) return Math.atan2(sx, sy);
  }
  if (!openings.length) return 0;
  const directions = openings.map((o) => planYaw(from, o));
  let best = 0;
  let bestClearance = -1;
  for (let step = 0; step < 72; step++) {
    const centre = wrapAngle((step * Math.PI) / 36);
    const seam = wrapAngle(centre + Math.PI);
    const clearance = Math.min(...directions.map((d) => Math.abs(wrapAngle(d - seam))));
    // Ties go to the first found, so up the page wins when nothing else decides.
    if (clearance > bestClearance + 1e-9) {
      bestClearance = clearance;
      best = centre;
    }
  }
  return best;
}

// How many columns to roll a panorama of a given width so that the given turning angle lands in the middle.
// Roll by the negative of this to put it back.
export const rollForYaw = (yaw: number, width: number) => Math.round((-wrapAngle(yaw) / (2 * Math.PI)) * width);

// The middle of every doorway and window in the walls around a room, for keeping the join away from them.
export function openingCentres(plan: Pick<PlanGeometry, "walls" | "openings">, near: Pick<PlanRoom, "x" | "y" | "width" | "depth" | "outline">): Point[] {
  const polygon = roomPolygon(near);
  const walls = new Map(plan.walls.map((w) => [w.id, w]));
  return plan.openings.flatMap((o) => {
    const wall = walls.get(o.wallId);
    if (!wall) return [];
    const { at } = doorCentre(wall, o);
    return distanceToEdge(at, polygon) <= wall.thickness + 100 ? [at] : [];
  });
}

// --- Seams and poles -------------------------------------------------------------------------------------------
// A generated panorama's left and right edges must meet without a visible line when wrapped round, and its top
// and bottom rows each stand for a single point (straight up and straight down). These work on raw RGBA pixels.

export type Pixels = { data: Uint8ClampedArray | Uint8Array | Buffer; width: number; height: number; channels: number };

// Average difference across the wrap: how far the first column is from the last, 0 to 255.
export function seamMismatch({ data, width, height, channels }: Pixels) {
  let total = 0;
  for (let y = 0; y < height; y++) {
    const left = y * width * channels;
    const right = left + (width - 1) * channels;
    for (let c = 0; c < 3; c++) total += Math.abs(data[left + c] - data[right + c]);
  }
  return total / (height * 3);
}

// Makes the wrap continuous: across a band either side of the seam, each side fades towards a blend of both, so
// the colour at the left edge equals the colour at the right edge. Changes the pixels in place.
export function blendSeam(pixels: Pixels, band: number) {
  const { data, width, height, channels } = pixels;
  const b = Math.max(1, Math.min(Math.floor(width / 4), Math.round(band)));
  for (let y = 0; y < height; y++) {
    const row = y * width * channels;
    for (let i = 0; i < b; i++) {
      // Weight 0.5 right at the seam, falling to 0 at the inner edge of the band.
      const w = 0.5 * (1 - i / b);
      const l = row + i * channels;
      const r = row + (width - 1 - i) * channels;
      for (let c = 0; c < channels; c++) {
        const left = data[l + c];
        const right = data[r + c];
        data[l + c] = Math.round(left * (1 - w) + right * w);
        data[r + c] = Math.round(right * (1 - w) + left * w);
      }
    }
  }
  return pixels;
}

// Settles the top and bottom of the panorama. The rows nearest each pole are drawn towards that row's average,
// fully so at the very top and bottom row, which stops pinching and swirls where the image wraps to a point.
export function settlePoles(pixels: Pixels, band: number) {
  const { data, width, height, channels } = pixels;
  const b = Math.max(1, Math.min(Math.floor(height / 4), Math.round(band)));
  for (const pole of ["top", "bottom"] as const) {
    for (let i = 0; i < b; i++) {
      const y = pole === "top" ? i : height - 1 - i;
      const row = y * width * channels;
      const mean = new Array<number>(channels).fill(0);
      for (let x = 0; x < width; x++) for (let c = 0; c < channels; c++) mean[c] += data[row + x * channels + c];
      for (let c = 0; c < channels; c++) mean[c] /= width;
      // Fully the average at the pole, easing to untouched at the edge of the band.
      const t = 1 - i / b;
      const w = t * t;
      for (let x = 0; x < width; x++) for (let c = 0; c < channels; c++) data[row + x * channels + c] = Math.round(data[row + x * channels + c] * (1 - w) + mean[c] * w);
    }
  }
  return pixels;
}

// Rolls the image sideways by a number of columns, wrapping round. Used to bring the seam to the middle and back.
export function rollPixels({ data, width, height, channels }: Pixels, shift: number): Pixels {
  const out = new Uint8ClampedArray(data.length);
  const s = ((Math.round(shift) % width) + width) % width;
  for (let y = 0; y < height; y++) {
    const row = y * width * channels;
    for (let x = 0; x < width; x++) {
      const from = row + x * channels;
      const to = row + ((x + s) % width) * channels;
      for (let c = 0; c < channels; c++) out[to + c] = data[from + c];
    }
  }
  return { data: out, width, height, channels };
}
