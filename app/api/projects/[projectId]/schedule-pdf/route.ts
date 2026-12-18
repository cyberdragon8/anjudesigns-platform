import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { projectMembers } from "@/lib/db/schema";
import { getProject, getRoom } from "@/lib/projects/queries";
import { parseCopy } from "@/lib/schedules/build";
import { scheduleResponse } from "@/lib/schedules/document";

const notFound = () => new Response("Not found", { status: 404 });

// The furniture and finishes schedule as a PDF, for the whole project or one room.
// ?copy=client|studio|trade (default client), &room=<room id>, &suppliers=1 to name suppliers on a client copy.
// The studio team may have the client and trade copies; the studio copy needs permission to see trade cost.
// A client may only have the client copy of a project they were invited to, never with supplier names.
export async function GET(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const ctx = await getContext();
  if (!ctx) return notFound();
  const { projectId } = await params;
  const query = new URL(request.url).searchParams;
  const copy = parseCopy(query.get("copy") ?? "client");
  const roomParam = query.get("room");
  if (!copy || !z.uuid().safeParse(projectId).success || (roomParam && !z.uuid().safeParse(roomParam).success)) return notFound();

  const actor = { platformRole: ctx.user.platformRole, role: ctx.role };
  const isClient = ctx.role === "client" && actor.platformRole !== "super_admin";
  if (isClient) {
    if (copy !== "client") return notFound();
    const [member] = await db
      .select({ id: projectMembers.id })
      .from(projectMembers)
      .where(and(eq(projectMembers.studioId, ctx.studio.id), eq(projectMembers.projectId, projectId), eq(projectMembers.userId, ctx.user.id)))
      .limit(1);
    if (!member) return notFound();
  } else {
    if (!can(actor, "projects.manage")) return notFound();
    if (copy === "studio" && !can(actor, "projects.view_costs")) return notFound();
  }

  const [found, room] = await Promise.all([getProject(ctx.studio.id, projectId), roomParam ? getRoom(ctx.studio.id, projectId, roomParam) : null]);
  if (!found || (roomParam && !room)) return notFound();

  return scheduleResponse({
    requestUrl: request.url,
    studio: ctx.studio,
    project: found.project,
    clientName: found.client?.name ?? null,
    copy,
    showSuppliers: isClient ? false : query.get("suppliers") === "1" ? true : query.get("suppliers") === "0" ? false : undefined,
    room: room ? { id: room.id, name: room.name } : null,
  });
}
