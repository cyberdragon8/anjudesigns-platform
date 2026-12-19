import "server-only";
import { and, asc, eq, inArray, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { finishes, productVariants, products, projectFinishes, roomSlots, slotOptions } from "@/lib/db/schema";
import type { SceneFinish } from "./scene";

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
