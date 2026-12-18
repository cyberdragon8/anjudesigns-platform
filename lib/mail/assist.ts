import "server-only";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import { analyseEmail, draftReply, suggestProject, summariseThread, type ThreadContext } from "@/lib/ai/mail";
import { db } from "@/lib/db";
import { clients, invoices, mailMessages, mailThreads, presentations, projects, studios, supplierRequests, suppliers } from "@/lib/db/schema";
import { formatMoney } from "@/lib/pricing/money";
import { loadSchedule } from "@/lib/selection/queries";
import type { MailAction } from "@/lib/db/schema";
import { parseMailbox } from "./address";
import { baseSubject } from "./codes";
import { requestLines } from "./queries";
import { getMailSettings } from "./settings";
import { clearStaleAiDrafts } from "./send";

// AI help on a thread after mail arrives: what the email wants with safe next steps, a summary of the thread, a
// suggested project for unfiled mail, and a draft reply that waits for a person to approve it.

async function threadContext(studioId: string, threadId: string) {
  const [row] = await db
    .select({ thread: mailThreads, studioName: studios.name, project: projects })
    .from(mailThreads)
    .innerJoin(studios, eq(mailThreads.studioId, studios.id))
    .leftJoin(projects, and(eq(mailThreads.projectId, projects.id), eq(projects.studioId, studioId)))
    .where(and(eq(mailThreads.studioId, studioId), eq(mailThreads.id, threadId)))
    .limit(1);
  if (!row) return null;
  const { thread, project } = row;
  const [messages, settings, roomRows, orderRows, invoiceRows, presentationRows, lines] = await Promise.all([
    db.select().from(mailMessages).where(and(eq(mailMessages.studioId, studioId), eq(mailMessages.threadId, threadId))).orderBy(asc(mailMessages.createdAt)),
    getMailSettings(studioId),
    project ? loadSchedule(studioId, project.id).then((schedule) => schedule.rooms).catch(() => []) : [],
    project
      ? db
          .select({ kind: supplierRequests.kind, status: supplierRequests.status, poNumber: supplierRequests.poNumber, supplier: suppliers.name })
          .from(supplierRequests)
          .innerJoin(suppliers, eq(supplierRequests.supplierId, suppliers.id))
          .where(and(eq(supplierRequests.studioId, studioId), eq(supplierRequests.projectId, project.id), ne(supplierRequests.status, "draft")))
          .orderBy(desc(supplierRequests.createdAt))
          .limit(10)
      : [],
    project ? db.select({ title: invoices.title, status: invoices.status, total: invoices.totalCents, paid: invoices.amountPaidCents, number: invoices.xeroNumber }).from(invoices).where(and(eq(invoices.studioId, studioId), eq(invoices.projectId, project.id), ne(invoices.status, "draft"))).limit(10) : [],
    project ? db.select({ id: presentations.id }).from(presentations).where(and(eq(presentations.studioId, studioId), eq(presentations.projectId, project.id), eq(presentations.status, "published"))).limit(1) : [],
    thread.supplierRequestId ? requestLines(studioId, thread.supplierRequestId) : [],
  ]);
  const context: ThreadContext = {
    studioName: row.studioName,
    voice: settings.voice,
    kind: thread.kind,
    projectName: project?.name ?? null,
    projectBrief: project ? [project.brief, project.scope].filter(Boolean).join("\n") || null : null,
    // What is chosen for each room, by name only. Never prices, so nothing about cost reaches a draft.
    selections: roomRows.length
      ? roomRows
          .slice(0, 20)
          .map((room) => {
            const chosen = room.slots.flatMap((slot) => slot.options.filter((o) => o.selected).map((o) => `${slot.name}: ${o.variantName === "Standard" ? o.productName : `${o.productName}, ${o.variantName}`}`));
            return `${room.name}${chosen.length ? `: ${chosen.slice(0, 15).join("; ")}` : ""}`;
          })
          .join("\n")
      : null,
    orders: orderRows.length ? orderRows.map((o) => `${o.kind === "order" ? `Order ${o.poNumber ?? ""}` : "Stock check"} with ${o.supplier}: ${o.status}`).join("\n") : null,
    invoices: invoiceRows.length ? invoiceRows.map((i) => `${i.number ?? i.title}: ${i.status}, ${formatMoney(Math.max(0, i.total - i.paid))} to pay`).join("\n") : null,
    messages: messages
      .filter((m) => m.direction !== "out" || ["sent", "delivered", "bounced", "complained"].includes(m.deliveryStatus ?? ""))
      .map((m) => ({ direction: m.direction, from: m.fromName ? `${m.fromName} <${m.fromAddress}>` : m.fromAddress, text: m.bodyText, at: (m.sentAt ?? m.createdAt).toISOString() })),
  };
  return { thread, project, context, messages, settings, lines, hasInvoice: invoiceRows.length > 0, presentationId: presentationRows[0]?.id ?? null };
}

function hrefFor(kind: string, input: { projectId: string | null; requestId: string | null; presentationId: string | null }): string | undefined {
  if (!input.projectId) return undefined;
  if (kind === "open_order" && input.requestId) return `/projects/${input.projectId}/orders/${input.requestId}`;
  if (kind === "open_money") return `/projects/${input.projectId}/money`;
  if (kind === "open_presentation" && input.presentationId) return `/projects/${input.projectId}/presentations/${input.presentationId}`;
  return undefined;
}

/** Writes an AI draft reply into the thread, waiting for approval. Returns the new message id. */
export async function writeAiDraft(studioId: string, threadId: string): Promise<string | null> {
  const loaded = await threadContext(studioId, threadId);
  if (!loaded) return null;
  const latest = [...loaded.messages].reverse().find((m) => m.direction === "in");
  if (!latest) return null;
  const { body } = await draftReply(loaded.context, (latest.intent as Parameters<typeof draftReply>[1]) ?? "other");
  await clearStaleAiDrafts(studioId, threadId);
  const replyTo = parseMailbox(latest.fromName ? `${latest.fromName} <${latest.fromAddress}>` : latest.fromAddress);
  const [draft] = await db
    .insert(mailMessages)
    .values({
      studioId,
      threadId,
      direction: "out",
      fromAddress: "",
      toAddresses: replyTo?.email ? [replyTo.email] : [],
      subject: `Re: ${baseSubject(loaded.thread.subject)}`,
      bodyText: body,
      deliveryStatus: "awaiting_approval",
      aiDrafted: true,
    })
    .returning({ id: mailMessages.id });
  return draft.id;
}

/**
 * Everything AI does when an email arrives. Runs after the webhook has answered, so a slow model never makes the
 * provider retry. Failures are logged without the email's content.
 */
export async function assistInbound(studioId: string, threadId: string, messageId: string, options: { draft: boolean }) {
  const loaded = await threadContext(studioId, threadId);
  if (!loaded) return;
  const message = loaded.messages.find((m) => m.id === messageId);
  if (!message || message.direction !== "in") return;

  const analysis = await analyseEmail({
    subject: message.subject,
    text: message.bodyText,
    kind: loaded.thread.kind,
    lines: loaded.lines.map((l) => ({ id: l.id, productName: l.productName, status: l.status })),
    hasOrder: Boolean(loaded.thread.supplierRequestId),
    hasInvoice: loaded.hasInvoice,
    hasPresentation: Boolean(loaded.presentationId),
  });
  const actions: MailAction[] = analysis.actions.map((a) => ({ ...a, href: hrefFor(a.kind, { projectId: loaded.thread.projectId, requestId: loaded.thread.supplierRequestId, presentationId: loaded.presentationId }) }));
  await db.update(mailMessages).set({ intent: analysis.intent, actions, updatedAt: new Date() }).where(and(eq(mailMessages.studioId, studioId), eq(mailMessages.id, messageId)));
  message.intent = analysis.intent;

  const summary = await summariseThread(loaded.thread.subject, loaded.context);
  const update: Partial<typeof mailThreads.$inferInsert> = { summary, updatedAt: new Date() };

  if (loaded.thread.needsSorting) {
    const candidates = await db
      .select({ id: projects.id, name: projects.name, code: projects.code, clientName: clients.name, clientEmail: clients.email, address: projects.siteAddress })
      .from(projects)
      .leftJoin(clients, eq(projects.clientId, clients.id))
      .where(and(eq(projects.studioId, studioId), ne(projects.stage, "complete")))
      .orderBy(desc(projects.updatedAt))
      .limit(60);
    const suggestion = await suggestProject({ subject: message.subject, text: message.bodyText, fromEmail: message.fromAddress, fromName: message.fromName }, candidates);
    update.suggestedProjectId = suggestion?.projectId ?? null;
    update.suggestionReason = suggestion?.reason ?? null;
  }
  await db.update(mailThreads).set(update).where(and(eq(mailThreads.studioId, studioId), eq(mailThreads.id, threadId)));

  const wantsDraft = options.draft && loaded.settings.aiDrafts && (loaded.thread.kind === "client" || loaded.thread.kind === "supplier") && message.source === "mail";
  if (wantsDraft) await writeAiDraft(studioId, threadId);
}
