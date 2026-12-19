"use server";

import { and, eq } from "drizzle-orm";
import { getCurrentSessionId, requireContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { sessions } from "@/lib/db/schema";
import { peopleMeta } from "@/lib/team/people";

// Signs one of your own devices out. The device you are using now is signed out from the menu instead.
export async function signOutMySession(sessionId: string) {
  const ctx = await requireContext();
  if (typeof sessionId !== "string") return { ok: false as const, formError: "That device has already been signed out." };
  if (sessionId === (await getCurrentSessionId())) return { ok: false as const, formError: "That is the device you are using now. Use Sign Out in the menu instead." };
  const removed = await db.delete(sessions).where(and(eq(sessions.id, sessionId), eq(sessions.userId, ctx.user.id))).returning({ id: sessions.id });
  if (!removed.length) return { ok: false as const, formError: "That device has already been signed out." };
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "security.session_revoked", targetType: "user", targetId: ctx.user.id, meta: peopleMeta(ctx.user, ctx.user) });
  return { ok: true as const };
}
