import "server-only";
import { and, asc, eq, inArray, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { finishes, floorPlans, productVariants, products, projectFinishes, roomSlots, slotOptions } from "@/lib/db/schema";
import { loadSchedule } from "@/lib/selection/queries";
import { furnitureForPlan } from "./furniture";
import type { FurnitureItem, PlanGeometry } from "./geometry";
import type { Piece } from "./layout";
import { layoutForPlan } from "./placements";
import type { SceneFinish } from "./scene";
import { sortLevels } from "./walk";

export type LevelData = { id: string; name: string; plan: PlanGeometry; pieces: Piece[]; furniture: FurnitureItem[] };

// Every plan on a project that can be shown in 3D, as levels from the lowest up, with what is placed on each.
// Levels are read from plan names (Ground Floor, Upper Floor and so on), so no new field is needed.
//
// For a client, pieces carry only what a client may see: names, sizes, colours and materials. No product ids,
// pictures, prices or suppliers.
export async function loadWalkLevels(studioId: string, projectId: string, audience: "studio" | "client" = "studio") {
  const plans = await db
    .select({ id: floorPlans.id, name: floorPlans.name, status: floorPlans.status, geometry: floorPlans.geometry, createdAt: floorPlans.createdAt })
    .from(floorPlans)
    .where(and(eq(floorPlans.studioId, studioId), eq(floorPlans.projectId, projectId)));
  const shown = sortLevels(plans.filter((p) => (p.status === "ready" || p.status === "draft") && p.geometry.walls.length > 0));
  if (!shown.length) return { levels: [] as LevelData[], details: new Map<string, Awaited<ReturnType<typeof furnitureForPlan>>>() };
  const schedule = await loadSchedule(studioId, projectId);
  const loaded = await Promise.all(shown.map(async (p) => ({ plan: p, layout: await layoutForPlan(studioId, projectId, p.id, p.geometry, schedule), furniture: await furnitureForPlan(studioId, projectId, p.geometry, schedule) })));
  const levels: LevelData[] = loaded.map(({ plan, layout, furniture }) => ({
    id: plan.id,
    name: plan.name,
    plan: plan.geometry,
    pieces: audience === "studio" ? layout.pieces : layout.pieces.map((piece) => ({ ...piece, slotOptionId: null, variantId: "", roomId: null, imageUrl: null })),
    furniture: furniture.items,
  }));
  return { levels, details: new Map(loaded.map((l) => [l.plan.id, l.furniture])) };
}

// The finishes a 3D scene shows, from two places: finishes chosen from the studio's finish library for the project,
// and the selected products on the Finishes and Joinery schedules (a floor, a paint, a benchtop stone).
//
// For a client nothing but the name, kind and colour of each surface is returned, and no pictures, so no trade data
// can travel this way. The studio's own view may use a finish's picture from the studio's own route to work out its colour.
export async function sceneFinishes(studioId: string, projectId: string, audience: "studio" | "client" = "studio"): Promise<SceneFinish[]> {
  const [library, scheduled] = await Promise.all([
    db
      .select({ roomId: projectFinishes.roomId, location: projectFinishes.location, status: projectFinishes.status, id: finishes.id, kind: finishes.kind, name: finishes.name, colourHex: finishes.colourHex, finish: finishes.finish, imagePathname: finishes.imagePathname })
      .from(projectFinishes)
      .innerJoin(finishes, eq(projectFinishes.finishId, finishes.id))
      .where(and(eq(projectFinishes.studioId, studioId), eq(projectFinishes.projectId, projectId), eq(finishes.studioId, studioId)))
      .orderBy(asc(projectFinishes.createdAt)),
    db
      .select({ roomId: roomSlots.roomId, slotName: roomSlots.name, productName: products.name, colour: products.colour, materials: products.materials, productType: products.productType })
      .from(slotOptions)
      .innerJoin(roomSlots, eq(slotOptions.slotId, roomSlots.id))
      .innerJoin(productVariants, eq(slotOptions.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(and(eq(slotOptions.studioId, studioId), eq(roomSlots.projectId, projectId), eq(slotOptions.selected, true), or(inArray(roomSlots.scheduleType, ["finishes", "joinery"]), eq(roomSlots.category, "finish"))))
      .orderBy(asc(roomSlots.sortOrder)),
  ]);

  const fromLibrary: SceneFinish[] = library.map((f) => ({
    roomId: f.roomId,
    location: f.location,
    kind: f.kind,
    name: f.name,
    colourHex: f.colourHex,
    finish: f.finish,
    imageUrl: audience === "studio" && f.imagePathname ? `/api/finishes/${f.id}/image?v=${f.imagePathname.slice(-12)}` : null,
    approved: f.status === "approved",
  }));
  // A scheduled product is described by its own words: "Flooring" and "Engineered Oak, Natural" says where and what.
  const fromSchedule: SceneFinish[] = scheduled.map((s) => ({
    roomId: s.roomId,
    location: s.slotName,
    kind: "other",
    name: [s.colour, s.productName, s.materials, s.productType].filter(Boolean).join(" "),
    colourHex: null,
    finish: null,
    imageUrl: null,
    approved: true,
  }));
  return [...fromLibrary, ...fromSchedule];
}
