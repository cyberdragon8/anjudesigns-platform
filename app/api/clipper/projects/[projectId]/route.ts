import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { authenticateClipper, json, preflight, READ_LIMIT } from "@/lib/clipper/auth";
import { db } from "@/lib/db";
import { rooms, roomSlots } from "@/lib/db/schema";
import { listRoomsForProject } from "@/lib/finishes/queries";
import { getProject } from "@/lib/projects/queries";

// The rooms of one project and the items each room needs, so the Web Clipper can offer them in its lists.

export const OPTIONS = preflight;

export async function GET(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const auth = await authenticateClipper(request, "projects.read", READ_LIMIT);
  if ("response" in auth) return auth.response;
  const { ctx } = auth;
  if (!ctx.canManageProjects) return json(request, 403, { error: "Your role cannot add products to a project." });

  const { projectId } = await params;
  const found = z.uuid().safeParse(projectId).success ? await getProject(ctx.studio.id, projectId) : null;
  if (!found) return json(request, 404, { error: "That project no longer exists." });

  const [roomRows, items] = await Promise.all([
    listRoomsForProject(ctx.studio.id, projectId),
    db
      .select({ id: roomSlots.id, name: roomSlots.name, roomId: roomSlots.roomId })
      .from(roomSlots)
      .innerJoin(rooms, eq(roomSlots.roomId, rooms.id))
      .where(and(eq(roomSlots.studioId, ctx.studio.id), eq(roomSlots.projectId, projectId)))
      .orderBy(asc(roomSlots.sortOrder), asc(roomSlots.createdAt)),
  ]);
  return json(request, 200, {
    project: { id: found.project.id, name: found.project.name },
    rooms: roomRows.map((room) => ({ id: room.id, name: room.name, items: items.filter((i) => i.roomId === room.id).map((i) => ({ id: i.id, name: i.name })) })),
  });
}
