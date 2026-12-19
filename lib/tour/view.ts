import type { PlanGeometry } from "@/lib/plans/geometry";
import { hotspotsFor, roomPolygon, standingPointFor, type Hotspot, type Point } from "./geometry";

// What a tour viewer is given: each finished room's picture, where it was taken from, its way-through markers and a
// small floor plan. Pure, and free of anything a client must not see: no prices, suppliers or products.

export type TourRoomView = { id: string; name: string; src: string; at: Point; hotspots: Hotspot[] };
export type TourMap = { walls: [number, number, number, number, number][]; rooms: { id: string; name: string; points: Point[] }[]; bounds: { minX: number; minY: number; maxX: number; maxY: number } };
export type TourView = { rooms: TourRoomView[]; startId: string; map: TourMap };

export type ReadyPanorama = { planRoomId: string; src: string; standX: number | null; standY: number | null };

export function tourMap(plan: Pick<PlanGeometry, "walls" | "rooms">): TourMap {
  const rooms = plan.rooms.map((r) => ({ id: r.id, name: r.name, points: roomPolygon(r) }));
  const xs = [...plan.walls.flatMap((w) => [w.x1, w.x2]), ...rooms.flatMap((r) => r.points.map((p) => p.x))];
  const ys = [...plan.walls.flatMap((w) => [w.y1, w.y2]), ...rooms.flatMap((r) => r.points.map((p) => p.y))];
  const bounds = xs.length ? { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) } : { minX: 0, minY: 0, maxX: 8000, maxY: 6000 };
  return { walls: plan.walls.map((w) => [w.x1, w.y1, w.x2, w.y2, w.thickness]), rooms, bounds };
}

// Where each space's camera stands: the designer's point when it is still inside the room, otherwise the middle.
export function standingPoints(plan: Pick<PlanGeometry, "rooms">, chosen: Map<string, Point | null>): Map<string, Point> {
  return new Map(plan.rooms.map((r) => [r.id, standingPointFor(r, chosen.get(r.id) ?? null)]));
}

// A tour of the rooms that have a finished picture. Markers only lead to rooms that are in the tour.
export function buildTourView(plan: PlanGeometry, ready: ReadyPanorama[], startPlanRoomId: string | null): TourView | null {
  const present = ready.filter((p) => plan.rooms.some((r) => r.id === p.planRoomId));
  if (!present.length) return null;
  const standing = standingPoints(plan, new Map(present.map((p) => [p.planRoomId, p.standX != null && p.standY != null ? { x: p.standX, y: p.standY } : null])));
  const inTour = new Set(present.map((p) => p.planRoomId));
  // Rooms in the order they are drawn on the plan, so the list reads the same every time.
  const rooms: TourRoomView[] = plan.rooms.flatMap((room) => {
    const panorama = present.find((p) => p.planRoomId === room.id);
    if (!panorama) return [];
    return [{ id: room.id, name: room.name, src: panorama.src, at: standing.get(room.id)!, hotspots: hotspotsFor(plan, room.id, standing, inTour) }];
  });
  const startId = rooms.some((r) => r.id === startPlanRoomId) ? startPlanRoomId! : rooms[0].id;
  return { rooms, startId, map: tourMap(plan) };
}
