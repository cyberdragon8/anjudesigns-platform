import { placeFurniture, planBounds, wallLength, wallPieces, type FurnitureItem, type PlanGeometry } from "./geometry";
import type { Piece } from "./layout";

// The 3D scene for a floor plan, worked out as plain data. Pure, so the studio's 3D view, the client walkthrough,
// the photo tour and the tests all build exactly the same model.
//
// Scene space is metres. x runs right as on the plan, z runs down the plan (plan y), and y is height above the floor.
// A turn of r degrees clockwise on the plan is a turn of -r about the y axis.

export type Vec3 = [number, number, number];

// A finish chosen for the project, as the scene needs it. Filled in by the materials step.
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
  // The centre of the opening.
  position: Vec3;
  rotationY: number;
  width: number;
  sill: number;
  head: number;
  thickness: number;
};

export type SceneFurniture = {
  id: string;
  name: string;
  productName: string | null;
  // The centre of the footprint on the floor.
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
};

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

function wallFrame(wall: PlanGeometry["walls"][number]) {
  const length = wallLength(wall);
  const ux = (wall.x2 - wall.x1) / length;
  const uy = (wall.y2 - wall.y1) / length;
  return { length, ux, uy, rotationY: -Math.atan2(uy, ux) };
}

// Builds the scene for one plan. Placed pieces win. A plan with none placed sets out the fallback furniture in rows.
// Finishes are taken now so callers need not change when surfaces start using them.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function buildSceneModel(plan: PlanGeometry, placements: Piece[] = [], _finishes: SceneFinish[] = [], options: { furniture?: FurnitureItem[] } = {}): SceneModel {
  const b = planBounds(plan);
  const bounds = { minX: toMetres(b.minX), maxX: toMetres(b.maxX), minZ: toMetres(b.minY), maxZ: toMetres(b.maxY) };
  const ceiling = plan.ceilingHeight;

  const walls: SceneWall[] = plan.walls.flatMap((wall) => {
    if (!wallLength(wall)) return [];
    const { ux, uy, rotationY } = wallFrame(wall);
    return wallPieces(wall, plan.openings, ceiling).map((piece, i): SceneWall => {
      const mid = (piece.start + piece.end) / 2;
      return {
        key: `${wall.id}-${i}`,
        wallId: wall.id,
        external: wall.external,
        position: [round(toMetres(wall.x1 + ux * mid)), round(toMetres((piece.bottom + piece.top) / 2)), round(toMetres(wall.y1 + uy * mid))],
        rotationY,
        size: [toMetres(piece.end - piece.start), toMetres(piece.top - piece.bottom), toMetres(wall.thickness)],
      };
    });
  });

  const wallsById = new Map(plan.walls.map((w) => [w.id, w]));
  const openings: SceneOpening[] = plan.openings.flatMap((o) => {
    const wall = wallsById.get(o.wallId);
    if (!wall || !wallLength(wall)) return [];
    const { length, ux, uy, rotationY } = wallFrame(wall);
    const start = Math.max(0, Math.min(o.offset, length));
    const end = Math.max(0, Math.min(o.offset + o.width, length));
    if (end - start < 50) return [];
    const mid = (start + end) / 2;
    const head = Math.min(o.head, ceiling);
    const sill = Math.min(o.sill, head);
    return [{ id: o.id, wallId: o.wallId, type: o.type, position: [round(toMetres(wall.x1 + ux * mid)), toMetres((sill + head) / 2), round(toMetres(wall.y1 + uy * mid))], rotationY, width: toMetres(end - start), sill: toMetres(sill), head: toMetres(head), thickness: toMetres(wall.thickness) }];
  });

  const rooms: SceneRoom[] = plan.rooms.map((r) => ({ id: r.id, name: r.name, roomId: r.roomId, outline: roomOutline(r), centre: [toMetres(r.x + r.width / 2), toMetres(r.y + r.depth / 2)] }));

  const placed: SceneFurniture[] = placements.map((p) => ({
    id: p.id,
    name: p.name,
    productName: p.productName,
    position: [toMetres(p.x), 0, toMetres(p.y)],
    rotationY: (-p.rotation * Math.PI) / 180,
    width: toMetres(p.size.widthMm),
    depth: toMetres(p.size.depthMm),
    height: toMetres(Math.max(10, p.size.heightMm)),
    colour: p.colour,
    sized: p.size.sized,
    placed: true,
    flat: p.flat,
    imageUrl: p.imageUrl,
  }));
  const rows: SceneFurniture[] = placements.length
    ? []
    : placeFurniture(plan, options.furniture ?? []).map((s) => ({
        id: s.key,
        name: s.name,
        productName: null,
        position: [toMetres(s.x), 0, toMetres(s.y)],
        rotationY: s.turned ? -Math.PI / 2 : 0,
        width: toMetres(s.widthMm),
        depth: toMetres(s.depthMm),
        height: toMetres(Math.max(10, s.heightMm)),
        colour: "#9a8c78",
        sized: true,
        placed: false,
        flat: false,
        imageUrl: null,
      }));

  const spanX = bounds.maxX - bounds.minX;
  const spanZ = bounds.maxZ - bounds.minZ;
  return {
    ceilingHeight: toMetres(ceiling),
    bounds,
    centre: [(bounds.minX + bounds.maxX) / 2, (bounds.minZ + bounds.maxZ) / 2],
    span: Math.max(spanX, spanZ, 4),
    rooms,
    walls,
    openings,
    furniture: [...placed, ...rows],
  };
}
