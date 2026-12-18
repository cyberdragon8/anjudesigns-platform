import "server-only";
import { randomInt } from "node:crypto";
import { and, count, desc, eq, gt, isNull, lt, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { presentationDecisions, presentationLiveSessions, presentationLiveViewers, presentationSections, roomSlots } from "@/lib/db/schema";
import { getViewer, type Presentation, type Viewer } from "./access";
import { countFollowers, HEARTBEAT_EVERY_MS, isLive, joinCode, LIVE_MAX_AGE_MS, type LiveState } from "./live";

export type LiveSession = typeof presentationLiveSessions.$inferSelect;

// A live session and who is looking at it, or null when the visitor may not see that presentation.
// Access is decided by the same gate as every other presentation page: getViewer.
export async function loadLive(sessionId: string): Promise<{ session: LiveSession; presentation: Presentation; viewer: Viewer } | null> {
  if (!z.uuid().safeParse(sessionId).success) return null;
  const [session] = await db.select().from(presentationLiveSessions).where(eq(presentationLiveSessions.id, sessionId)).limit(1);
  if (!session) return null;
  const access = await getViewer(session.presentationId);
  if (!access || access.presentation.studioId !== session.studioId) return null;
  return { session, ...access };
}

const uniqueViolation = (error: unknown) => {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
};

// Starts a live session for a presentation, ending any earlier one for the same presentation. The code is
// unique among live sessions, enforced by the database, so two sessions started at once cannot share one.
export async function startSession(presentation: Presentation, userId: string, screen = 0): Promise<LiveSession> {
  const now = new Date();
  // Sessions nobody ended are closed once they pass the maximum age, which also frees their codes.
  await db
    .update(presentationLiveSessions)
    .set({ endedAt: now, updatedAt: now })
    .where(and(isNull(presentationLiveSessions.endedAt), lt(presentationLiveSessions.startedAt, new Date(now.getTime() - LIVE_MAX_AGE_MS))));
  await db
    .update(presentationLiveSessions)
    .set({ endedAt: now, updatedAt: now })
    .where(and(eq(presentationLiveSessions.studioId, presentation.studioId), eq(presentationLiveSessions.presentationId, presentation.id), isNull(presentationLiveSessions.endedAt)));
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      const [session] = await db
        .insert(presentationLiveSessions)
        .values({ studioId: presentation.studioId, presentationId: presentation.id, code: joinCode(randomInt), screen, startedBy: userId })
        .returning();
      return session;
    } catch (error) {
      if (!uniqueViolation(error)) throw error;
    }
  }
  throw new Error("Could not find a free join code");
}

export async function findLiveByCode(code: string): Promise<LiveSession | null> {
  const [session] = await db
    .select()
    .from(presentationLiveSessions)
    .where(and(eq(presentationLiveSessions.code, code), isNull(presentationLiveSessions.endedAt), gt(presentationLiveSessions.startedAt, new Date(Date.now() - LIVE_MAX_AGE_MS))))
    .limit(1);
  return session ?? null;
}

// The follower key: a signed in client by user id, a one time link visitor by link id.
const viewerKey = (viewer: Viewer) => (viewer.kind === "guest" ? `link:${viewer.shareLinkId}` : `user:${viewer.userId}`);

// Marks a follower as still here. Written at most every few seconds per follower. The studio is never counted.
export async function heartbeat(session: LiveSession, viewer: Viewer) {
  if (viewer.kind === "studio" || !isLive(session)) return;
  const now = new Date();
  await db
    .insert(presentationLiveViewers)
    .values({ studioId: session.studioId, sessionId: session.id, viewerKey: viewerKey(viewer), name: viewer.name, joinedAt: now, lastSeenAt: now })
    .onConflictDoUpdate({
      target: [presentationLiveViewers.sessionId, presentationLiveViewers.viewerKey],
      set: { lastSeenAt: now, name: viewer.name },
      setWhere: lt(presentationLiveViewers.lastSeenAt, new Date(now.getTime() - HEARTBEAT_EVERY_MS)),
    });
}

export async function followerCount(session: LiveSession): Promise<number> {
  const viewers = await db.select({ lastSeenAt: presentationLiveViewers.lastSeenAt }).from(presentationLiveViewers).where(and(eq(presentationLiveViewers.studioId, session.studioId), eq(presentationLiveViewers.sessionId, session.id)));
  return countFollowers(viewers);
}

// The most recent decision on the presentation, described for the presenter's toast. Approve Everything
// writes several decisions in one statement, so those share a time and are described together.
async function latestDecision(session: LiveSession) {
  const [row] = await db
    .select({ at: presentationDecisions.createdAt, by: presentationDecisions.decidedByName, decision: presentationDecisions.decision, section: presentationSections.title, slot: roomSlots.name })
    .from(presentationDecisions)
    .innerJoin(presentationSections, eq(presentationDecisions.sectionId, presentationSections.id))
    .leftJoin(roomSlots, eq(presentationDecisions.slotId, roomSlots.id))
    .where(and(eq(presentationDecisions.studioId, session.studioId), eq(presentationDecisions.presentationId, session.presentationId)))
    .orderBy(desc(presentationDecisions.createdAt))
    .limit(1);
  return row ?? null;
}

export async function liveState(session: LiveSession, viewer: Viewer): Promise<LiveState> {
  const latest = await latestDecision(session);
  const ended = !isLive(session);
  const state: LiveState = {
    screen: session.screen,
    endedAt: ended ? (session.endedAt ?? new Date(session.startedAt.getTime() + LIVE_MAX_AGE_MS)).toISOString() : null,
    lastDecisionAt: latest ? latest.at.toISOString() : null,
  };
  if (viewer.kind === "studio") {
    state.followers = ended ? 0 : await followerCount(session);
    if (latest) {
      const [{ n }] = await db
        .select({ n: count() })
        .from(presentationDecisions)
        .where(and(eq(presentationDecisions.studioId, session.studioId), eq(presentationDecisions.presentationId, session.presentationId), eq(presentationDecisions.createdAt, latest.at)));
      const what = n > 1 ? `${n} things` : latest.slot ? `${latest.slot} in ${latest.section}` : latest.section;
      state.lastDecision = { by: latest.by, decision: latest.decision, what };
    } else state.lastDecision = null;
  }
  return state;
}

export async function setScreen(session: LiveSession, screen: number) {
  await db
    .update(presentationLiveSessions)
    .set({ screen, updatedAt: new Date() })
    .where(and(eq(presentationLiveSessions.id, session.id), eq(presentationLiveSessions.studioId, session.studioId), isNull(presentationLiveSessions.endedAt), ne(presentationLiveSessions.screen, screen)));
}

export async function endSession(session: LiveSession) {
  const now = new Date();
  await db
    .update(presentationLiveSessions)
    .set({ endedAt: now, updatedAt: now })
    .where(and(eq(presentationLiveSessions.id, session.id), eq(presentationLiveSessions.studioId, session.studioId), isNull(presentationLiveSessions.endedAt)));
}
