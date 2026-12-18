"use server";

import { and, eq } from "drizzle-orm";
import { getContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { projects } from "@/lib/db/schema";
import { emailClients, emailDesigners, insertMessage, markThreadRead, threadSide } from "@/lib/messages/server";
import { appOrigin } from "@/lib/presentations/notify";
import { allowRequest } from "@/lib/security/rate-limit";
import { messageSchema } from "@/lib/validation/messages";

const fail = (formError: string) => ({ ok: false as const, formError });

// Sends a message in a project's thread, from whichever side the signed-in person is on. Clients can write only
// on projects they are invited to, and the studio only on its own projects. The other side is emailed.
export async function sendMessage(projectId: string, input: unknown) {
  const parsed = messageSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const ctx = await getContext();
  if (!ctx) return fail("You have been signed out. Sign in again to send your message.");
  const side = await threadSide(ctx, projectId);
  if (!side) return fail("This conversation is not available to you.");
  if (!(await allowRequest(`message:${ctx.user.id}`, 20, 10 * 60))) return fail("That is a lot of messages in a short time. Wait a few minutes, then try again.");

  const [project] = await db.select({ name: projects.name }).from(projects).where(and(eq(projects.studioId, ctx.studio.id), eq(projects.id, projectId))).limit(1);
  if (!project) return fail("This conversation is not available to you.");
  const message = await insertMessage(ctx, projectId, side, parsed.data.body);
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: side === "client" ? "message.client_sent" : "message.studio_sent", targetType: "project", targetId: projectId, meta: { messageId: message.id } });

  const origin = await appOrigin();
  const common = { studioId: ctx.studio.id, studioName: ctx.studio.name, projectId, projectName: project.name, body: parsed.data.body, origin };
  if (side === "client") await emailDesigners({ ...common, clientName: ctx.user.name });
  else await emailClients({ ...common, authorName: ctx.user.name });
  return { ok: true as const };
}

// Marks the other side's messages as read once the thread has been shown. Quietly does nothing when not allowed.
export async function markMessagesRead(projectId: string) {
  const ctx = await getContext();
  if (!ctx) return;
  const side = await threadSide(ctx, projectId);
  if (!side) return;
  await markThreadRead(ctx.studio.id, projectId, side);
}
