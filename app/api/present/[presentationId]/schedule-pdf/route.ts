import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { presentationSections, studios } from "@/lib/db/schema";
import { getViewer } from "@/lib/presentations/access";
import { getProject } from "@/lib/projects/queries";
import { scheduleResponse } from "@/lib/schedules/document";

// The client copy of the schedule, offered inside a presentation. It covers only the rooms the presentation
// shows items for, at client prices, with no trade cost, margin or supplier names. Anyone who may see the
// presentation may download it, including someone who opened a one time link.
export async function GET(request: Request, { params }: { params: Promise<{ presentationId: string }> }) {
  const { presentationId } = await params;
  const access = await getViewer(presentationId);
  if (!access) return new Response("Not found", { status: 404 });
  const { presentation } = access;
  const sections = await db
    .select({ roomId: presentationSections.roomId })
    .from(presentationSections)
    .where(and(eq(presentationSections.studioId, presentation.studioId), eq(presentationSections.presentationId, presentation.id), eq(presentationSections.kind, "items")));
  const rooms = new Set(sections.flatMap((s) => (s.roomId ? [s.roomId] : [])));
  if (!rooms.size) return new Response("Not found", { status: 404 });
  const found = await getProject(presentation.studioId, presentation.projectId);
  if (!found) return new Response("Not found", { status: 404 });
  // The studio's name comes from the presentation's own studio, not the viewer, who may be a guest.
  const [studio] = await db.select({ id: studios.id, name: studios.name }).from(studios).where(eq(studios.id, presentation.studioId)).limit(1);
  if (!studio) return new Response("Not found", { status: 404 });

  return scheduleResponse({ requestUrl: request.url, studio, project: found.project, clientName: found.client?.name ?? null, copy: "client", showSuppliers: false, onlyRooms: rooms });
}
