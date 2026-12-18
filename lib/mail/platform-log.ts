import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { mailMessages, mailThreads, projects } from "@/lib/db/schema";
import { parseMailbox } from "./address";
import { redactPrivateLinks } from "./codes";
import { kindForAddress } from "./queries";
import { createThread } from "./send";

/**
 * Keeps a read only copy of an email the platform sent on its own about a project, such as Presentation Ready or
 * a signing request, on the project's mail timeline. Repeats of the same email to the same person share a thread.
 * Called by sendEmail when it is given a project; a failure here never affects the email itself.
 */
export async function logPlatformEmail(input: { studioId: string; projectId: string; to: string[]; subject: string; text: string; providerId: string | null }) {
  const [project] = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.studioId, input.studioId), eq(projects.id, input.projectId))).limit(1);
  if (!project) return;
  const recipient = parseMailbox(input.to[0])?.email ?? input.to[0] ?? "";
  const subject = input.subject.replace(/\s+/g, " ").trim().slice(0, 300);
  const [existing] = await db
    .select()
    .from(mailThreads)
    .where(and(eq(mailThreads.studioId, input.studioId), eq(mailThreads.projectId, input.projectId), eq(mailThreads.system, true), eq(mailThreads.subject, subject)))
    .limit(1);
  const thread = existing ?? (await createThread({ studioId: input.studioId, projectId: input.projectId, subject, kind: recipient ? await kindForAddress(input.studioId, recipient) : "other", status: "closed", system: true }));
  const from = parseMailbox(process.env.EMAIL_FROM ?? "Studio Anju <no-reply@studioanju.com.au>");
  const now = new Date();
  await db
    .insert(mailMessages)
    .values({
      studioId: input.studioId,
      threadId: thread.id,
      direction: "out",
      source: "platform",
      fromAddress: from?.email ?? "no-reply@studioanju.com.au",
      fromName: from?.name ?? "Studio Anju",
      toAddresses: input.to.slice(0, 50),
      subject,
      bodyText: redactPrivateLinks(input.text).slice(0, 50_000),
      providerId: input.providerId,
      deliveryStatus: "sent",
      sentAt: now,
    })
    .onConflictDoNothing();
  await db.update(mailThreads).set({ lastMessageAt: now, updatedAt: now }).where(eq(mailThreads.id, thread.id));
}
