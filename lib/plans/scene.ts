import { furnitureKind, furnitureParts, isLight, mountFor, pieceMaterials, type FurnitureKind, type Mount, type Part, type PartSlot } from "./furniture-shapes";
import { placeFurniture, planBounds, wallLength, wallPieces, type FurnitureItem, type PlanGeometry } from "./geometry";
import type { Piece, PieceLook } from "./layout";
import { NEUTRALS, roomSurfaces, surfaceKey, type RoomSurfaces, type SurfaceSpec } from "./materials";

// The 3D scene for a floor plan, worked out as plain data. Pure, so the studio's 3D view, the client walkthrough,
// the photo tour and the tests all build exactly the same model.
//
// Scene space is metres. x runs right as on the plan, z runs down the plan (plan y), and y is height above the floor.
// A turn of r degrees clockwise on the plan is a turn of -r about the y axis.

export type Vec3 = [number, number, number];

// A finish chosen for the project, as the scene needs it.
export type SceneFinish = {
  roomId: string | null;
  // Where it goes, in the studio's words, such as "Floor", "Walls" or "Kitchen Benchtop".
  location: string;
  kind: "paint" | "tile" | "flooring" | "fabric" | "stone" | "timber" | "wallpaper" | "other";
  name: string;
  colourHex: string | null;
  finish: string | null;
  // A picture served by the platform's own routes, or null. Never another site's address.
  imageUrl: string | null;
  approved: boolean;
};

export type SceneRoom = {
  id: string;
  name: string;
  // The project room this space belongs to, if any.
  roomId: string | null;
  // The floor outline as [x, z] points in metres.
  outline: [number, number][];
  centre: [number, number];
  surfaces: RoomSurfaces;
};

// One solid block of wall between doors and windows.
export type SceneWall = {
  key: string;
  wallId: string;
  external: boolean;
  // The centre of the block.
  position: Vec3;
  rotationY: number;
  // Length along the wall, height, thickness.
  size: Vec3;
};

export type SceneOpening = {
  id: string;
  wallId: string;
  type: "door" | "window";
  external: boolean;
  // The centre of the opening.
  position: Vec3;
  rotationY: number;
  width: number;
  sill: number;
  head: number;
  thickness: number;
};

// Flat faces that share one surface, ready to become one mesh: walls, reveals and skirtings.
export type SurfaceBatch = { key: string; spec: SurfaceSpec; positions: number[]; normals: number[]; uvs: number[]; indices: number[] };

// A soft shadow strip where a wall meets the floor or ceiling, standing in for ambient occlusion.
export type ShadowBatch = { positions: number[]; uvs: number[]; indices: number[] };

// A fixed box such as a window frame, an architrave or a pane of glass.
export type Fixture = { position: Vec3; rotationY: number; size: Vec3; slot: "frame" | "glass" | "trim" };

export type SceneFurniture = {
  id: string;
  name: string;
  productName: string | null;
  // The centre of the footprint, at the height the piece sits at.
  position: Vec3;
  rotationY: number;
  width: number;
  depth: number;
  height: number;
  colour: string;
  // False when the product has no size on file and a stand in size is used.
  sized: boolean;
  // True when the designer placed it. False when it is set out in rows until it is placed.
  placed: boolean;
  flat: boolean;
  imageUrl: string | null;
  kind: FurnitureKind;
  mount: Mount;
  parts: Part[];
  materials: Record<PartSlot, SurfaceSpec>;
  // The plan room the piece stands in, if any.
  planRoomId: string | null;
};

export type SceneLight = { id: string; position: Vec3; planRoomId: string | null; kind: "fitting" | "lamp" | "room"; colour: string };

export type SceneModel = {
  ceilingHeight: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  centre: [number, number];
  // The longest side of the plan, at least 4 metres. Used to frame the overview and size labels.
  span: number;
  rooms: SceneRoom[];
  walls: SceneWall[];
  openings: SceneOpening[];
  furniture: SceneFurniture[];
  surfaces: SurfaceBatch[];
  floorShadows: ShadowBatch;
  ceilingShadows: ShadowBatch;
  fixtures: Fixture[];
  lights: SceneLight[];
};

export const toMetres = (mm: number) => mm / 1000;
const round = (n: number) => Math.round(n * 10_000) / 10_000;

export function roomOutline(room: PlanGeometry["rooms"][number]): [number, number][] {
  if (room.outline) return room.outline.map(([x, y]) => [toMetres(x), toMetres(y)]);
  const x = toMetres(room.x);
  const z = toMetres(room.y);
  const w = toMetres(room.width);
  const d = toMetres(room.depth);
  return [
    [x, z],
    [x + w, z],
    [x + w, z + d],
    [x, z + d],
  ];
}

export function pointInPolygon(x: number, z: number, polygon: [number, number][]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, zi] = polygon[i];
    const [xj, zj] = polygon[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export const roomAt = <R extends { outline: [number, number][] }>(rooms: R[], x: number, z: number) => rooms.find((r) => pointInPolygon(x, z, r.outline)) ?? null;

function wallFrame(wall: PlanGeometry["walls"][number]) {
  const length = wallLength(wall);
  const ux = (wall.x2 - wall.x1) / length;
  const uy = (wall.y2 - wall.y1) / length;
  return { length, ux, uy, rotationY: -Math.atan2(uy, ux) };
}

// Adds a four cornered face. Corners may come in either turn: they are put the right way round for the normal.
function pushQuad(batch: { positions: number[]; normals?: number[]; uvs: number[]; indices: number[] }, corners: Vec3[], normal: Vec3, uvs: [number, number][]) {
  const start = batch.positions.length / 3;
  const [a, b, c] = corners;
  const cross = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
  const facing = cross[0] * normal[0] + cross[1] * normal[1] + cross[2] * normal[2] >= 0;
  corners.forEach((p, i) => {
    batch.positions.push(round(p[0]), round(p[1]), round(p[2]));
    batch.normals?.push(...normal);
    batch.uvs.push(round(uvs[i][0]), round(uvs[i][1]));
  });
  if (facing) batch.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  else batch.indices.push(start, start + 2, start + 1, start, start + 3, start + 2);
}

const EXTERIOR: SurfaceSpec = { kind: "plaster", colour: NEUTRALS.exterior };
const SKIRTING_HEIGHT = 0.09;
const SKIRTING_PROUD = 0.012;
const SHADOW_REACH = 0.32;

type PieceInput = { id: string; name: string; productName: string | null; x: number; z: number; rotationY: number; width: number; depth: number; height: number; colour: string; sized: boolean; placed: boolean; flat: boolean; imageUrl: string | null; look: PieceLook };

// A footprint test for a turned rectangle, used to find what a lamp or cushion sits on.
function covers(p: { x: number; z: number; rotationY: number; width: number; depth: number }, x: number, z: number, grow = 0) {
  const dx = x - p.x;
  const dz = z - p.z;
  const c = Math.cos(p.rotationY);
  const s = Math.sin(p.rotationY);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.abs(lx) <= p.width / 2 + grow && Math.abs(lz) <= p.depth / 2 + grow;
}

// How high the top of a piece is where something can be set on it.
function topOf(kind: FurnitureKind, height: number) {
  if (kind === "sofa" || kind === "armchair") return Math.min(height, Math.max(0.4, height * 0.56));
  if (kind === "bed") return Math.min(height, Math.max(0.5, height * 0.3 + 0.24));
  return height;
}

// Builds the scene for one plan. Placed pieces win. A plan with none placed sets out the fallback furniture in rows.
export function buildSceneModel(plan: PlanGeometry, placements: Piece[] = [], finishes: SceneFinish[] = [], options: { furniture?: FurnitureItem[] } = {}): SceneModel {
  const b = planBounds(plan);
  const bounds = { minX: toMetres(b.minX), maxX: toMetres(b.maxX), minZ: toMetres(b.minY), maxZ: toMetres(b.maxY) };
  const ceilingMm = plan.ceilingHeight;
  const ceiling = toMetres(ceilingMm);

  const rooms: SceneRoom[] = plan.rooms.map((r) => ({ id: r.id, name: r.name, roomId: r.roomId, outline: roomOutline(r), centre: [toMetres(r.x + r.width / 2), toMetres(r.y + r.depth / 2)], surfaces: roomSurfaces(r, finishes) }));

  const batches = new Map<string, SurfaceBatch>();
  const batchFor = (spec: SurfaceSpec) => {
    const key = surfaceKey(spec);
    let batch = batches.get(key);
    if (!batch) batches.set(key, (batch = { key, spec, positions: [], normals: [], uvs: [], indices: [] }));
    return batch;
  };
  const floorShadows: ShadowBatch = { positions: [], uvs: [], indices: [] };
  const ceilingShadows: ShadowBatch = { positions: [], uvs: [], indices: [] };
  const fixtures: Fixture[] = [];

  const walls: SceneWall[] = [];
  for (const wall of plan.walls) {
    if (!wallLength(wall)) continue;
    const { ux, uy, rotationY } = wallFrame(wall);
    const t = toMetres(wall.thickness);
    const wx1 = toMetres(wall.x1);
    const wz1 = toMetres(wall.y1);
    // Side A faces (-uy, ux) on the plan. Side B faces the other way.
    const nA: [number, number] = [-uy, ux];
    // A point along the wall at distance u, pushed out from its centre line by n.
    const at = (u: number, n: number, y: number): Vec3 => [wx1 + ux * u + nA[0] * n, y, wz1 + uy * u + nA[1] * n];
    pieces: for (const [i, piece] of wallPieces(wall, plan.openings, ceilingMm).entries()) {
      const start = toMetres(piece.start);
      const end = toMetres(piece.end);
      const bottom = toMetres(piece.bottom);
      const top = toMetres(piece.top);
      if (end - start <= 0 || top - bottom <= 0) continue pieces;
      const mid = (start + end) / 2;
      walls.push({ key: `${wall.id}-${i}`, wallId: wall.id, external: wall.external, position: [round(wx1 + ux * mid), round((bottom + top) / 2), round(wz1 + uy * mid)], rotationY, size: [end - start, top - bottom, t] });

      const probe = t / 2 + 0.15;
      const sides = [1, -1].map((sign) => {
        const [px, , pz] = at(mid, sign * probe, 0);
        const room = roomAt(rooms, px, pz);
        return { sign, room, spec: room ? room.surfaces.walls : EXTERIOR };
      });
      for (const { sign, room, spec } of sides) {
        const n = (sign * t) / 2;
        const normal: Vec3 = [nA[0] * sign, 0, nA[1] * sign];
        pushQuad(batchFor(spec), [at(start, n, bottom), at(end, n, bottom), at(end, n, top), at(start, n, top)], normal, [
          [start * sign, bottom],
          [end * sign, bottom],
          [end * sign, top],
          [start * sign, top],
        ]);
        if (!room) continue;
        if (bottom === 0) {
          // The skirting: its face and its top.
          const out = n + sign * SKIRTING_PROUD;
          const skirt = batchFor(room.surfaces.skirting);
          pushQuad(skirt, [at(start, out, 0), at(end, out, 0), at(end, out, SKIRTING_HEIGHT), at(start, out, SKIRTING_HEIGHT)], normal, [
            [start, 0],
            [end, 0],
            [end, SKIRTING_HEIGHT],
            [start, SKIRTING_HEIGHT],
          ]);
          pushQuad(skirt, [at(start, n, SKIRTING_HEIGHT), at(end, n, SKIRTING_HEIGHT), at(end, out, SKIRTING_HEIGHT), at(start, out, SKIRTING_HEIGHT)], [0, 1, 0], [
            [start, 0],
            [end, 0],
            [end, 0.01],
            [start, 0.01],
          ]);
          const reach = n + sign * (SHADOW_REACH + SKIRTING_PROUD);
          pushQuad(floorShadows, [at(start, out, 0.004), at(end, out, 0.004), at(end, reach, 0.004), at(start, reach, 0.004)], [0, 1, 0], [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ]);
        }
        if (top >= ceiling - 0.001) {
          const reach = n + sign * SHADOW_REACH;
          pushQuad(ceilingShadows, [at(start, n, ceiling - 0.004), at(end, n, ceiling - 0.004), at(end, reach, ceiling - 0.004), at(start, reach, ceiling - 0.004)], [0, -1, 0], [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ]);
        }
      }
      // The top of the block, seen from above and as a window sill. The underside over a door or window.
      const topSpec = sides[0].room ? sides[0].spec : sides[1].spec;
      pushQuad(batchFor(topSpec), [at(start, -t / 2, top), at(end, -t / 2, top), at(end, t / 2, top), at(start, t / 2, top)], [0, 1, 0], [
        [start, 0],
        [end, 0],
        [end, t],
        [start, t],
      ]);
      if (bottom > 0) {
        pushQuad(batchFor(topSpec), [at(start, -t / 2, bottom), at(end, -t / 2, bottom), at(end, t / 2, bottom), at(start, t / 2, bottom)], [0, -1, 0], [
          [start, 0],
          [end, 0],
          [end, t],
          [start, t],
        ]);
      }
      // The ends, which are the reveals beside a door or window.
      for (const [u, sign] of [
        [start, -1],
        [end, 1],
      ] as const) {
        pushQuad(batchFor(topSpec), [at(u, -t / 2, bottom), at(u, t / 2, bottom), at(u, t / 2, top), at(u, -t / 2, top)], [ux * sign, 0, uy * sign], [
          [0, bottom],
          [t, bottom],
          [t, top],
          [0, top],
        ]);
      }
    }
  }

  const wallsById = new Map(plan.walls.map((w) => [w.id, w]));
  const openings: SceneOpening[] = plan.openings.flatMap((o) => {
    const wall = wallsById.get(o.wallId);
    if (!wall || !wallLength(wall)) return [];
    const { length, ux, uy, rotationY } = wallFrame(wall);
    const start = Math.max(0, Math.min(o.offset, length));
    const end = Math.max(0, Math.min(o.offset + o.width, length));
    if (end - start < 50) return [];
    const mid = (start + end) / 2;
    const head = Math.min(o.head, ceilingMm);
    const sill = Math.min(o.sill, head);
    return [{ id: o.id, wallId: o.wallId, type: o.type, external: wall.external, position: [round(toMetres(wall.x1 + ux * mid)), toMetres((sill + head) / 2), round(toMetres(wall.y1 + uy * mid))], rotationY, width: toMetres(end - start), sill: toMetres(sill), head: toMetres(head), thickness: toMetres(wall.thickness) }];
  });

  // Frames and glass. In the opening's own space x runs along the wall and z through it.
  for (const o of openings) {
    const c = Math.cos(o.rotationY);
    const s = Math.sin(o.rotationY);
    const place = (lx: number, y: number, lz: number, size: Vec3, slot: Fixture["slot"]) => fixtures.push({ position: [round(o.position[0] + lx * c + lz * s), round(y), round(o.position[2] - lx * s + lz * c)], rotationY: o.rotationY, size, slot });
    const h = o.head - o.sill;
    const frame = 0.05;
    if (o.type === "window") {
      place(-o.width / 2 + frame / 2, o.sill + h / 2, 0, [frame, h, 0.07], "frame");
      place(o.width / 2 - frame / 2, o.sill + h / 2, 0, [frame, h, 0.07], "frame");
      place(0, o.head - frame / 2, 0, [o.width, frame, 0.07], "frame");
      place(0, o.sill + frame / 2, 0, [o.width, frame, 0.07], "frame");
      // A mullion on wide windows.
      const panes = Math.max(1, Math.round(o.width / 1.2));
      for (let i = 1; i < panes; i++) place(-o.width / 2 + (o.width / panes) * i, o.sill + h / 2, 0, [0.04, h - frame * 2, 0.06], "frame");
      place(0, o.sill + h / 2, 0, [o.width - frame * 2, h - frame * 2, 0.008], "glass");
    } else {
      // Architraves on both faces of a door opening, and a glass slider across half of a wide outside door.
      for (const side of [1, -1]) {
        const z = side * (o.thickness / 2 + 0.01);
        place(-o.width / 2 - 0.03, o.head / 2, z, [0.065, o.head + 0.06, 0.02], "trim");
        place(o.width / 2 + 0.03, o.head / 2, z, [0.065, o.head + 0.06, 0.02], "trim");
        place(0, o.head + 0.03, z, [o.width + 0.12, 0.065, 0.02], "trim");
      }
      if (o.external && o.width >= 1.4) {
        const half = o.width / 2;
        place(-half / 2, o.head / 2, 0, [half, o.head, 0.008], "glass");
        place(-half + 0.025, o.head / 2, 0, [0.05, o.head, 0.06], "frame");
        place(-0.025, o.head / 2, 0, [0.05, o.head, 0.06], "frame");
        place(-half / 2, o.head - 0.025, 0, [half, 0.05, 0.06], "frame");
        place(-half / 2, 0.025, 0, [half, 0.05, 0.06], "frame");
      }
    }
  }

  // The pieces to draw, before working out what they sit on.
  const inputs: PieceInput[] = placements.length
    ? placements.map((p) => ({
        id: p.id,
        name: p.name,
        productName: p.productName,
        x: toMetres(p.x),
        z: toMetres(p.y),
        rotationY: (-p.rotation * Math.PI) / 180,
        width: toMetres(p.size.widthMm),
        depth: toMetres(p.size.depthMm),
        height: toMetres(Math.max(10, p.size.heightMm)),
        colour: p.colour,
        sized: p.size.sized,
        placed: true,
        flat: p.flat,
        imageUrl: p.imageUrl,
        look: p.look ?? { hint: `${p.name} ${p.productName}`, colour: null, materials: null },
      }))
    : placeFurniture(
        plan,
        // Set out in rows, things that hang on a wall or sit on another piece would float or lie on the floor, so they wait until placed.
        (options.furniture ?? []).filter((f) => {
          const mount = mountFor(furnitureKind(f.look?.hint ?? f.name));
          return mount === "floor" || mount === "ceiling";
        }),
      ).map((s) => ({
        id: s.key,
        name: s.name,
        productName: null,
        x: toMetres(s.x),
        z: toMetres(s.y),
        rotationY: s.turned ? -Math.PI / 2 : 0,
        width: toMetres(s.widthMm),
        depth: toMetres(s.depthMm),
        height: toMetres(Math.max(10, s.heightMm)),
        colour: s.colour ?? "#9a8c78",
        sized: true,
        placed: false,
        flat: /\brugs?\b/i.test(s.look?.hint ?? s.name),
        imageUrl: null,
        look: s.look ?? { hint: s.name, colour: null, materials: null },
      }));

  const kinds = new Map(inputs.map((p) => [p.id, furnitureKind(p.look.hint)]));
  const roomOf = new Map(inputs.map((p) => [p.id, roomAt(rooms, p.x, p.z)?.id ?? null]));
  // Bedding chosen for a room dresses the beds in it.
  const beddingByRoom = new Map<string | null, string>();
  for (const p of inputs) if (kinds.get(p.id) === "bedding" || kinds.get(p.id) === "throw") beddingByRoom.set(roomOf.get(p.id) ?? null, p.colour);
  const standing = inputs.filter((p) => mountFor(kinds.get(p.id)!) === "floor" && kinds.get(p.id) !== "rug");

  const furniture: SceneFurniture[] = inputs.map((p) => {
    const kind = kinds.get(p.id)!;
    const mount = mountFor(kind);
    const planRoomId = roomOf.get(p.id) ?? null;
    const room = rooms.find((r) => r.id === planRoomId) ?? null;
    let y = 0;
    let parts = furnitureParts(kind, p.width, p.depth, p.height, p.look.hint);
    const under = standing.filter((o) => o.id !== p.id && covers(o, p.x, p.z, mount === "wall" ? 0.35 : 0)).sort((a, c) => topOf(kinds.get(c.id)!, c.height) - topOf(kinds.get(a.id)!, a.height))[0];
    if (mount === "surface") y = under ? topOf(kinds.get(under.id)!, under.height) : 0;
    if (mount === "wall") {
      if (kind === "curtain") y = Math.max(0, ceiling - p.height - 0.05);
      else if (kind === "wall-light") y = Math.min(ceiling - p.height - 0.1, 1.75 - p.height / 2);
      else y = under ? Math.min(ceiling - p.height - 0.1, under.height + 0.2) : Math.max(0.3, Math.min(ceiling - p.height - 0.15, 1.5 - p.height / 2));
    }
    if (mount === "ceiling") {
      if (kind === "ceiling-light") y = ceiling - p.height;
      else {
        const table = standing.find((o) => covers(o, p.x, p.z) && /dining-table|desk|joinery/.test(kinds.get(o.id)!));
        const bottom = table ? Math.max(1.5, table.height + 0.75) : Math.max(2.0, ceiling - 0.6 - p.height);
        y = Math.max(0.3, Math.min(ceiling - p.height - 0.02, bottom));
        // The cord from the top of the light to the ceiling.
        const cord = ceiling - (y + p.height);
        if (cord > 0.01) parts = [...parts, { shape: "cylinder", at: [0, p.height + cord / 2, 0], size: [0.008, cord, 0.008], slot: "metal" }, { shape: "cylinder", at: [0, p.height + cord - 0.01, 0], size: [0.1, 0.02, 0.1], slot: "metal" }];
      }
    }
    const looks = pieceMaterials(kind, p.look, p.colour);
    const bedding = beddingByRoom.get(planRoomId);
    const materials: Record<PartSlot, SurfaceSpec> = {
      main: kind === "joinery" && room?.surfaces.joinery ? room.surfaces.joinery : looks.main,
      accent: looks.accent,
      metal: looks.metal,
      glass: { kind: "glass", colour: kind === "pendant" ? looks.main.colour : "#dfe8ea" },
      shade: looks.shade,
      mirror: { kind: "mirror", colour: "#e9eef0" },
      picture: { kind: "paper", colour: "#e6dfd2", ...(p.imageUrl?.startsWith("/") ? { image: p.imageUrl } : {}) },
      bedding: bedding ? { kind: "fabric", colour: bedding } : looks.bedding,
      plant: { kind: "plant", colour: "#5d7150" },
      soil: { kind: "concrete", colour: "#4a3f35" },
      bulb: { kind: "shade", colour: "#fff3dc" },
      top: room?.surfaces.benchtop ?? { kind: "stone", colour: NEUTRALS.benchtop },
    };
    return { id: p.id, name: p.name, productName: p.productName, position: [p.x, round(y), p.z], rotationY: p.rotationY, width: p.width, depth: p.depth, height: p.height, colour: p.colour, sized: p.sized, placed: p.placed, flat: p.flat || kind === "rug", imageUrl: p.imageUrl, kind, mount, parts, materials, planRoomId };
  });

  // A light for each fitting and lamp, and a plain ceiling light for any room without a fitting of its own.
  const lights: SceneLight[] = furniture.filter((f) => isLight(f.kind)).map((f) => ({ id: f.id, position: [f.position[0], round(f.position[1] + (f.kind === "pendant" || f.kind === "ceiling-light" ? f.height * 0.3 : f.height * 0.75)), f.position[2]], planRoomId: f.planRoomId, kind: f.mount === "ceiling" ? "fitting" : "lamp", colour: "#ffd2a1" }));
  for (const room of rooms) {
    if (lights.some((l) => l.planRoomId === room.id && l.kind === "fitting")) continue;
    lights.push({ id: `room-${room.id}`, position: [room.centre[0], round(ceiling - 0.25), room.centre[1]], planRoomId: room.id, kind: "room", colour: "#ffe0b8" });
  }

  const spanX = bounds.maxX - bounds.minX;
  const spanZ = bounds.maxZ - bounds.minZ;
  return {
    ceilingHeight: ceiling,
    bounds,
    centre: [(bounds.minX + bounds.maxX) / 2, (bounds.minZ + bounds.maxZ) / 2],
    span: Math.max(spanX, spanZ, 4),
    rooms,
    walls,
    openings,
    furniture,
    surfaces: [...batches.values()],
    floorShadows,
    ceilingShadows,
    fixtures,
    lights,
  };
}
