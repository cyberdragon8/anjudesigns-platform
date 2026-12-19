import "server-only";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/lib/db";
import { inspirationItems, renders, roomSchemes } from "@/lib/db/schema";
import { projectSchedule } from "./workspace";
import { roomJourney, type RoomJourney } from "./room-journey";

/** Where each room of a project is up to on its way from ideas to a render, by room id. */
export const loadRoomJourneys = cache(async (studioId: string, projectId: string): Promise<Map<string, RoomJourney>> => {
  const [schedule, pictures, schemes, done] = await Promise.all([
    projectSchedule(studioId, projectId),
    db.select({ roomId: inspirationItems.roomId }).from(inspirationItems).where(and(eq(inspirationItems.studioId, studioId), eq(inspirationItems.projectId, projectId))),
    db
      .select({ roomId: roomSchemes.roomId, status: roomSchemes.status })
      .from(roomSchemes)
      .where(and(eq(roomSchemes.studioId, studioId), eq(roomSchemes.projectId, projectId), inArray(roomSchemes.status, ["proposing", "ready", "chosen"]))),
    // Only renders of a room's chosen products count. Scheme previews are made automatically.
    db.select({ roomId: renders.roomId }).from(renders).where(and(eq(renders.studioId, studioId), eq(renders.projectId, projectId), eq(renders.status, "ready"), isNull(renders.schemeId))),
  ]);
  const projectWide = pictures.filter((p) => !p.roomId).length;
  return new Map(
    schedule.rooms.map((room) => [
      room.id,
      roomJourney({
        projectId,
        roomId: room.id,
        roomName: room.name,
        inspiration: projectWide + pictures.filter((p) => p.roomId === room.id).length,
        schemes: schemes.filter((s) => s.roomId === room.id).length,
        schemeChosen: schemes.some((s) => s.roomId === room.id && s.status === "chosen"),
        selected: room.slots.filter((s) => s.options.some((o) => o.selected)).length,
        renders: done.filter((r) => r.roomId === room.id).length,
      }),
    ]),
  );
});
