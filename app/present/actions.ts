"use server";

import { and, count, eq, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { presentationComments, presentationDecisions, presentationEvents, presentationSections, presentationSessions, presentations, roomSlots, shareLinks, slotOptions } from "@/lib/db/schema";
import { getViewer, viewerIds } from "@/lib/presentations/access";
import { advanceWhenApproved } from "@/lib/projects/stage";
import { appOrigin, notifyDesigner } from "@/lib/presentations/notify";
import { hashToken, linkState, looksLikeToken, newToken, SESSION_COOKIE } from "@/lib/presentations/tokens";
import { allowRequest, clientIp } from "@/lib/security/rate-limit";
import { commentSchema, decisionSchema } from "@/lib/validation/presentations";

const fail = (formError: string) => ({ ok: false as const, formError });
const denied = fail("This presentation is no longer available to you.");

// Exchanges a one time link for a viewing session. The link is spent in the same step, so it works exactly once.
// This runs when the visitor presses the button, not when the page loads, so a mail scanner that
// previews the link does not use it up.
export async function openShareLink(token: string) {
  const problem = { ok: false as const, reason: "invalid" as "invalid" | "used" | "expired" | "revoked" | "unpublished" };
  if (!looksLikeToken(token)) return problem;
  // Links are long random values. This stops anyone trying many of them from one address.
  if (!(await allowRequest(`link:${await clientIp()}`, 20, 10 * 60))) return problem;
  const [link] = await db.select().from(shareLinks).where(eq(shareLinks.tokenHash, hashToken(token))).limit(1);
  if (!link) return problem;
  const state = linkState(link);
  if (state !== "ok") return { ok: false as const, reason: state };
  const [presentation] = await db.select({ status: presentations.status }).from(presentations).where(eq(presentations.id, link.presentationId)).limit(1);
  if (presentation?.status !== "published") return { ok: false as const, reason: "unpublished" as const };

  // Only one request can claim the link: the update succeeds only while it is still unused.
  const claimed = await db.update(shareLinks).set({ usedAt: new Date() }).where(and(eq(shareLinks.id, link.id), isNull(shareLinks.usedAt), isNull(shareLinks.revokedAt))).returning({ id: shareLinks.id });
  if (!claimed.length) return { ok: false as const, reason: "used" as const };

  const session = newToken();
  // The session lasts as long as the link was meant to, so the client can come back on the same device.
  await db.insert(presentationSessions).values({ studioId: link.studioId, shareLinkId: link.id, presentationId: link.presentationId, sessionHash: session.hash, expiresAt: link.expiresAt });
  (await cookies()).set(SESSION_COOKIE, session.token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: link.expiresAt });
  await db.insert(presentationEvents).values({ studioId: link.studioId, presentationId: link.presentationId, kind: "opened", viewerName: link.recipient, shareLinkId: link.id });
  return { ok: true as const, presentationId: link.presentationId };
}

export async function recordOpen(presentationId: string) {
  const access = await getViewer(presentationId);
  if (!access || access.viewer.kind !== "client") return;
  await db.insert(presentationEvents).values({ studioId: access.presentation.studioId, presentationId, kind: "opened", viewerName: access.viewer.name, userId: access.viewer.userId });
}

async function sectionOf(presentationId: string, sectionId: string) {
  if (!z.uuid().safeParse(sectionId).success) return null;
  const [section] = await db.select().from(presentationSections).where(and(eq(presentationSections.presentationId, presentationId), eq(presentationSections.id, sectionId))).limit(1);
  return section ?? null;
}

export async function addComment(presentationId: string, sectionId: string, input: unknown) {
  const parsed = commentSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, formError: parsed.error.issues[0].message };
  const access = await getViewer(presentationId);
  const section = access ? await sectionOf(presentationId, sectionId) : null;
  if (!access || !section) return denied;
  const { presentation, viewer } = access;

  const [{ total }] = await db.select({ total: count() }).from(presentationComments).where(eq(presentationComments.presentationId, presentationId));
  if (total >= 500) return fail("This presentation has reached its comment limit. Contact your designer directly.");

  await db.insert(presentationComments).values({ studioId: presentation.studioId, presentationId, sectionId, authorName: viewer.name, fromStudio: viewer.kind === "studio" ? "yes" : "no", ...viewerIds(viewer), body: parsed.data.body });
  if (viewer.kind !== "studio") {
    await db.insert(presentationEvents).values({ studioId: presentation.studioId, presentationId, kind: "commented", viewerName: viewer.name, ...viewerIds(viewer) });
    await notifyDesigner({ presentationId, viewerName: viewer.name, what: `commented on ${section.title}`, detail: parsed.data.body, origin: await appOrigin() });
  }
  return { ok: true as const };
}

// A client approves or declines a section, or one item in it. Approving an item locks that selection on the
// project so it is not changed by accident afterwards.
export async function decide(presentationId: string, sectionId: string, slotId: string | null, input: unknown) {
  const parsed = decisionSchema.safeParse(input);
  if (!parsed.success) return fail("Choose approve or decline.");
  const access = await getViewer(presentationId);
  const section = access ? await sectionOf(presentationId, sectionId) : null;
  if (!access || !section) return denied;
  const { presentation, viewer } = access;
  if (viewer.kind === "studio") return fail("Only the client can approve or decline. You are previewing.");
  if (section.kind === "note") return fail("There is nothing to approve on a note.");

  let itemName: string | null = null;
  if (slotId !== null) {
    if (section.kind !== "items" || !z.uuid().safeParse(slotId).success) return denied;
    const [slot] = await db.select().from(roomSlots).where(and(eq(roomSlots.studioId, presentation.studioId), eq(roomSlots.projectId, presentation.projectId), eq(roomSlots.id, slotId))).limit(1);
    if (!slot || slot.roomId !== section.roomId) return denied;
    itemName = slot.name;
    if (parsed.data.decision === "approved") await db.update(slotOptions).set({ locked: true }).where(and(eq(slotOptions.studioId, presentation.studioId), eq(slotOptions.slotId, slotId), eq(slotOptions.selected, true)));
  }

  await db.insert(presentationDecisions).values({ studioId: presentation.studioId, presentationId, sectionId, slotId, decision: parsed.data.decision, note: parsed.data.note || null, decidedByName: viewer.name, ...viewerIds(viewer) });
  await db.insert(presentationEvents).values({ studioId: presentation.studioId, presentationId, kind: parsed.data.decision, viewerName: viewer.name, ...viewerIds(viewer) });
  if (parsed.data.decision === "approved") await advanceWhenApproved(presentation.studioId, presentation.projectId, presentationId, viewerIds(viewer).userId);
  await notifyDesigner({ presentationId, viewerName: viewer.name, what: `${parsed.data.decision} ${itemName ? `${itemName} in ${section.title}` : section.title}`, detail: parsed.data.note || null, origin: await appOrigin() });
  return { ok: true as const };
}
