import "server-only";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { presentations, presentationSessions, projectMembers, shareLinks } from "@/lib/db/schema";
import { hashToken, SESSION_COOKIE } from "./tokens";

export type Viewer =
  // Someone from the studio previewing. They can see drafts and reply to comments, but cannot approve.
  | { kind: "studio"; userId: string; name: string }
  // An invited client who has signed in.
  | { kind: "client"; userId: string; name: string }
  // Someone who opened a one time link. They can see this one presentation and nothing else.
  | { kind: "guest"; shareLinkId: string; name: string };

export type Presentation = typeof presentations.$inferSelect;

// Works out whether the current visitor may see a presentation, and as whom. Returns null when they may not.
// This is the single gate for every presentation page, image and action.
export async function getViewer(presentationId: string): Promise<{ presentation: Presentation; viewer: Viewer } | null> {
  if (!/^[0-9a-f-]{36}$/.test(presentationId)) return null;
  const [presentation] = await db.select().from(presentations).where(eq(presentations.id, presentationId)).limit(1);
  if (!presentation) return null;

  const ctx = await getContext();
  if (ctx && ctx.studio.id === presentation.studioId) {
    if (ctx.role !== "client" && can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage")) {
      return { presentation, viewer: { kind: "studio", userId: ctx.user.id, name: ctx.user.name } };
    }
    if (ctx.role === "client" && presentation.status === "published") {
      const member = await db
        .select({ id: projectMembers.id })
        .from(projectMembers)
        .where(and(eq(projectMembers.studioId, ctx.studio.id), eq(projectMembers.projectId, presentation.projectId), eq(projectMembers.userId, ctx.user.id)))
        .limit(1);
      if (member[0]) return { presentation, viewer: { kind: "client", userId: ctx.user.id, name: ctx.user.name } };
    }
  }

  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token && presentation.status === "published") {
    const rows = await db
      .select({ link: shareLinks })
      .from(presentationSessions)
      .innerJoin(shareLinks, eq(presentationSessions.shareLinkId, shareLinks.id))
      .where(and(eq(presentationSessions.sessionHash, hashToken(token)), eq(presentationSessions.presentationId, presentation.id), gt(presentationSessions.expiresAt, new Date())))
      .limit(1);
    const link = rows[0]?.link;
    if (link && !link.revokedAt) return { presentation, viewer: { kind: "guest", shareLinkId: link.id, name: link.recipient } };
  }
  return null;
}

export const viewerIds = (viewer: Viewer) => (viewer.kind === "guest" ? { userId: null, shareLinkId: viewer.shareLinkId } : { userId: viewer.userId, shareLinkId: null });
