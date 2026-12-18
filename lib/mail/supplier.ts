import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { mailAttachments, mailMessages, mailThreads } from "@/lib/db/schema";
import { createThread } from "./send";

// Supplier requests (stock checks and purchase orders) are sent from the ordering pages. Each one gets a mail
// thread linked to the request, sharing the request's reply token, so the supplier's replies land in both places.
// The request's own email_messages rows are still written, and the ordering pages still read them.

export async function supplierRequestThread(input: { studioId: string; projectId: string; requestId: string; token: string; subject: string; createdBy: string }) {
  const [existing] = await db.select().from(mailThreads).where(and(eq(mailThreads.studioId, input.studioId), eq(mailThreads.supplierRequestId, input.requestId))).limit(1);
  return existing ?? (await createThread({ studioId: input.studioId, projectId: input.projectId, subject: input.subject, kind: "supplier", status: "waiting", token: input.token, supplierRequestId: input.requestId, createdBy: input.createdBy, assignedTo: input.createdBy }));
}

/** Records a sent supplier request on its mail thread. Never throws: the email has already gone. */
export async function recordSupplierRequestEmail(input: {
  studioId: string;
  projectId: string;
  requestId: string;
  token: string;
  userId: string;
  from: { email: string; name: string };
  to: string;
  subject: string;
  body: string;
  providerId: string | null;
  messageId: string;
  attachments: { filename: string; contentType: string; sizeBytes: number }[];
}) {
  try {
    const thread = await supplierRequestThread({ studioId: input.studioId, projectId: input.projectId, requestId: input.requestId, token: input.token, subject: input.subject, createdBy: input.userId });
    const now = new Date();
    const [message] = await db
      .insert(mailMessages)
      .values({
        studioId: input.studioId,
        threadId: thread.id,
        direction: "out",
        fromAddress: input.from.email,
        fromName: input.from.name,
        toAddresses: [input.to],
        subject: input.subject,
        bodyText: input.body,
        messageId: input.messageId,
        providerId: input.providerId,
        deliveryStatus: "sent",
        sentBy: input.userId,
        sentAt: now,
      })
      .onConflictDoNothing()
      .returning({ id: mailMessages.id });
    if (message && input.attachments.length) {
      // A purchase order PDF is made fresh each time, so only its name is kept. It downloads from the order.
      await db.insert(mailAttachments).values(input.attachments.map((a) => ({ studioId: input.studioId, messageId: message.id, filename: a.filename, contentType: a.contentType, sizeBytes: a.sizeBytes })));
    }
    await db.update(mailThreads).set({ status: "waiting", lastMessageAt: now, updatedAt: now }).where(eq(mailThreads.id, thread.id));
  } catch (error) {
    console.error("Recording a supplier email on its thread failed", (error as Error).message);
  }
}

/** A reply typed in by hand on the ordering page, added to the thread too. */
export async function recordPastedSupplierReply(input: { studioId: string; projectId: string; requestId: string; token: string; userId: string; supplierName: string; subject: string; text: string }) {
  try {
    const thread = await supplierRequestThread({ studioId: input.studioId, projectId: input.projectId, requestId: input.requestId, token: input.token, subject: input.subject, createdBy: input.userId });
    const now = new Date();
    await db.insert(mailMessages).values({ studioId: input.studioId, threadId: thread.id, direction: "in", source: "pasted", fromAddress: "", fromName: input.supplierName, subject: input.subject, bodyText: input.text, sentAt: now, sentBy: input.userId });
    await db.update(mailThreads).set({ lastMessageAt: now, updatedAt: now }).where(eq(mailThreads.id, thread.id));
  } catch (error) {
    console.error("Recording a pasted supplier reply failed", (error as Error).message);
  }
}
