"use server";

import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { presentationSections } from "@/lib/db/schema";
import { getViewer } from "@/lib/presentations/access";
import { normaliseCode } from "@/lib/presentations/live";
import { endSession, findLiveByCode, loadLive, setScreen, startSession } from "@/lib/presentations/live-server";
import { allowRequest, clientIp } from "@/lib/security/rate-limit";

// The designer starts presenting live. Only the studio can, and only once the presentation is published,
// because followers see exactly what the client would see.
export async function startLiveSession(presentationId: string) {
  const access = await getViewer(presentationId);
  if (!access || access.viewer.kind !== "studio") return { ok: false as const, formError: "You cannot present this presentation." };
  if (access.presentation.status !== "published") return { ok: false as const, formError: "Publish the presentation before presenting it live." };
  const session = await startSession(access.presentation, access.viewer.userId);
  return { ok: true as const, sessionId: session.id };
}

// The presenter moved to another screen. Followers pick it up on their next poll.
export async function setLiveScreen(sessionId: string, screen: unknown) {
  const parsed = z.number().int().min(0).max(1000).safeParse(screen);
  if (!parsed.success) return { ok: false as const };
  const live = await loadLive(sessionId);
  if (!live || live.viewer.kind !== "studio" || live.session.endedAt) return { ok: false as const };
  const [{ n }] = await db
    .select({ n: count() })
    .from(presentationSections)
    .where(and(eq(presentationSections.studioId, live.session.studioId), eq(presentationSections.presentationId, live.session.presentationId)));
  // The opening screen, every section, then the summary.
  await setScreen(live.session, Math.min(parsed.data, n + 1));
  return { ok: true as const };
}

export async function endLiveSession(sessionId: string) {
  const live = await loadLive(sessionId);
  if (!live || live.viewer.kind !== "studio") return { ok: false as const };
  await endSession(live.session);
  return { ok: true as const };
}

export type JoinProblem = "invalid" | "not-found" | "no-access" | "busy";

// A client joins with the code on the presenter's screen. The code only finds the session: the client must
// still be signed in as a client on the project, or hold a session from a one time link for this presentation.
export async function joinLiveSession(code: string): Promise<{ ok: true; sessionId: string } | { ok: false; reason: JoinProblem }> {
  const digits = normaliseCode(code);
  if (!digits) return { ok: false, reason: "invalid" };
  if (!(await allowRequest(`live-join:${await clientIp()}`, 30, 10 * 60))) return { ok: false, reason: "busy" };
  const session = await findLiveByCode(digits);
  if (!session) return { ok: false, reason: "not-found" };
  const access = await getViewer(session.presentationId);
  if (!access || access.presentation.studioId !== session.studioId) return { ok: false, reason: "no-access" };
  return { ok: true, sessionId: session.id };
}
