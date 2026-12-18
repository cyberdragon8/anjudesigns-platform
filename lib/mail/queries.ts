import "server-only";
import { and, asc, desc, eq, gt, ilike, inArray, isNotNull, isNull, lte, ne, notInArray, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  clients,
  contactProjects,
  contacts,
  invoices,
  mailAddressFlags,
  mailAttachments,
  mailMessages,
  mailReads,
  mailSignatures,
  mailTemplates,
  mailThreads,
  memberships,
  presentations,
  projectMembers,
  projects,
  supplierRequestLines,
  supplierRequests,
  suppliers,
  users,
} from "@/lib/db/schema";
import { formatDate, formatTimestamp } from "@/lib/format";
import { formatMoney } from "@/lib/pricing/money";
import type { DirectoryEntry } from "./compose-types";
import type { MailKind, MailView } from "./labels";
import { firstName, type MergeValues } from "./merge";
import { builtInTemplates } from "./templates";

// Reading project mail. Every query takes the studio id first and filters on it.

const draftStatuses = ["draft", "awaiting_approval"] as const;

const notSnoozed = () => or(isNull(mailThreads.snoozedUntil), lte(mailThreads.snoozedUntil, sql`now()`));
const hasMessage = (where: SQL) => sql`exists (select 1 from ${mailMessages} m where m.thread_id = ${mailThreads.id} and ${where})`;

export function viewCondition(view: MailView): SQL | undefined {
  switch (view) {
    case "needs_reply":
      return and(eq(mailThreads.status, "needs_reply"), eq(mailThreads.needsSorting, false), eq(mailThreads.system, false), notSnoozed());
    case "waiting":
      return and(eq(mailThreads.status, "waiting"), eq(mailThreads.needsSorting, false), eq(mailThreads.system, false), notSnoozed());
    case "drafts":
      return hasMessage(sql`m.delivery_status in ('draft', 'awaiting_approval')`);
    case "scheduled":
      return hasMessage(sql`m.delivery_status = 'scheduled'`);
    case "sent":
      return hasMessage(sql`m.direction = 'out' and m.delivery_status in ('sent', 'delivered', 'bounced', 'complained', 'failed')`);
    case "sorting":
      return eq(mailThreads.needsSorting, true);
    case "closed":
      return and(eq(mailThreads.status, "closed"), eq(mailThreads.system, false), eq(mailThreads.needsSorting, false));
    case "all":
      return undefined;
  }
}

export type ThreadFilters = { view: MailView; projectId?: string | null; kind?: MailKind | null; mine?: boolean; q?: string | null };

function filterConditions(studioId: string, userId: string, f: Omit<ThreadFilters, "view">): SQL[] {
  const where: SQL[] = [eq(mailThreads.studioId, studioId)];
  if (f.projectId) where.push(eq(mailThreads.projectId, f.projectId));
  if (f.kind) where.push(eq(mailThreads.kind, f.kind));
  if (f.mine) where.push(eq(mailThreads.assignedTo, userId));
  const q = f.q?.trim().slice(0, 100);
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    where.push(
      or(
        ilike(mailThreads.subject, like),
        sql`exists (select 1 from ${mailMessages} m where m.thread_id = ${mailThreads.id} and (m.from_address ilike ${like} or m.from_name ilike ${like} or m.body_text ilike ${like} or m.to_addresses::text ilike ${like}))`,
        sql`exists (select 1 from ${projects} p where p.id = ${mailThreads.projectId} and (p.name ilike ${like} or p.code ilike ${like}))`,
      )!,
    );
  }
  return where;
}

export type ThreadRow = {
  id: string;
  subject: string;
  kind: MailKind;
  status: "needs_reply" | "waiting" | "closed";
  needsSorting: boolean;
  system: boolean;
  projectId: string | null;
  projectName: string | null;
  projectCode: string | null;
  assignedTo: string | null;
  assignedName: string | null;
  lastMessageAt: Date;
  snoozedUntil: Date | null;
  followUpAt: Date | null;
  unread: boolean;
  sender: string;
  snippet: string;
  hasAttachments: boolean;
  draftCount: number;
  scheduledFor: Date | null;
};

export async function listThreads(studioId: string, userId: string, filters: ThreadFilters, limit = 100): Promise<ThreadRow[]> {
  const where = [...filterConditions(studioId, userId, filters)];
  const view = viewCondition(filters.view);
  if (view) where.push(view);
  const rows = await db
    .select({
      thread: mailThreads,
      projectName: projects.name,
      projectCode: projects.code,
      assignedName: users.name,
      readAt: mailReads.readAt,
    })
    .from(mailThreads)
    .leftJoin(projects, and(eq(mailThreads.projectId, projects.id), eq(projects.studioId, studioId)))
    .leftJoin(users, eq(mailThreads.assignedTo, users.id))
    .leftJoin(mailReads, and(eq(mailReads.threadId, mailThreads.id), eq(mailReads.userId, userId)))
    .where(and(...where))
    .orderBy(desc(mailThreads.lastMessageAt))
    .limit(limit);
  if (!rows.length) return [];
  const ids = rows.map((r) => r.thread.id);
  const [latest, attachments, drafts] = await Promise.all([
    db
      .selectDistinctOn([mailMessages.threadId], { threadId: mailMessages.threadId, direction: mailMessages.direction, fromName: mailMessages.fromAddress, name: mailMessages.fromName, to: mailMessages.toAddresses, text: mailMessages.bodyText })
      .from(mailMessages)
      .where(and(eq(mailMessages.studioId, studioId), inArray(mailMessages.threadId, ids), ne(mailMessages.direction, "note"), or(isNull(mailMessages.deliveryStatus), notInArray(mailMessages.deliveryStatus, [...draftStatuses, "scheduled"]))))
      .orderBy(mailMessages.threadId, desc(mailMessages.createdAt)),
    db
      .selectDistinct({ threadId: mailMessages.threadId })
      .from(mailAttachments)
      .innerJoin(mailMessages, eq(mailAttachments.messageId, mailMessages.id))
      .where(and(eq(mailAttachments.studioId, studioId), inArray(mailMessages.threadId, ids))),
    db
      .select({ threadId: mailMessages.threadId, status: mailMessages.deliveryStatus, scheduledFor: mailMessages.scheduledFor })
      .from(mailMessages)
      .where(and(eq(mailMessages.studioId, studioId), inArray(mailMessages.threadId, ids), inArray(mailMessages.deliveryStatus, [...draftStatuses, "scheduled"]))),
  ]);
  const latestBy = new Map(latest.map((l) => [l.threadId, l]));
  const withFiles = new Set(attachments.map((a) => a.threadId));
  return rows.map(({ thread, projectName, projectCode, assignedName, readAt }) => {
    const last = latestBy.get(thread.id);
    const sender = last ? (last.direction === "in" ? last.name || last.fromName : `To ${last.to[0] ?? "nobody"}`) : "Draft";
    const pending = drafts.filter((d) => d.threadId === thread.id);
    return {
      id: thread.id,
      subject: thread.subject,
      kind: thread.kind,
      status: thread.status,
      needsSorting: thread.needsSorting,
      system: thread.system,
      projectId: thread.projectId,
      projectName,
      projectCode,
      assignedTo: thread.assignedTo,
      assignedName,
      lastMessageAt: thread.lastMessageAt,
      snoozedUntil: thread.snoozedUntil && thread.snoozedUntil > new Date() ? thread.snoozedUntil : null,
      followUpAt: thread.followUpAt,
      unread: Boolean(thread.lastInboundAt && (!readAt || thread.lastInboundAt > readAt)),
      sender,
      snippet: (last?.text ?? "").replace(/\s+/g, " ").trim().slice(0, 160),
      hasAttachments: withFiles.has(thread.id),
      draftCount: pending.filter((d) => d.status === "draft" || d.status === "awaiting_approval").length,
      scheduledFor: pending.find((d) => d.status === "scheduled")?.scheduledFor ?? null,
    };
  });
}

/** How many threads each view holds, for the side list. */
export async function viewCounts(studioId: string, userId: string, filters: Omit<ThreadFilters, "view">): Promise<Record<MailView, number>> {
  const where = and(...filterConditions(studioId, userId, filters));
  const count = (view: MailView) => {
    const c = viewCondition(view);
    return c ? sql<number>`count(*) filter (where ${c})::int` : sql<number>`count(*)::int`;
  };
  const [row] = await db
    .select({
      needs_reply: count("needs_reply"),
      waiting: count("waiting"),
      drafts: count("drafts"),
      scheduled: count("scheduled"),
      sent: count("sent"),
      sorting: count("sorting"),
      closed: count("closed"),
      all: count("all"),
    })
    .from(mailThreads)
    .where(where);
  return row ?? { needs_reply: 0, waiting: 0, drafts: 0, scheduled: 0, sent: 0, sorting: 0, closed: 0, all: 0 };
}

/**
 * Threads with mail this person has not read: those assigned to them, plus unassigned ones on projects they run
 * (or any unassigned ones for a studio admin), and anything waiting in Needs Sorting.
 */
export async function unreadMailCount(studioId: string, userId: string, isAdmin: boolean): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(mailThreads)
    .leftJoin(mailReads, and(eq(mailReads.threadId, mailThreads.id), eq(mailReads.userId, userId)))
    .leftJoin(projects, eq(mailThreads.projectId, projects.id))
    .where(
      and(
        eq(mailThreads.studioId, studioId),
        isNotNull(mailThreads.lastInboundAt),
        or(isNull(mailReads.readAt), gt(mailThreads.lastInboundAt, mailReads.readAt)),
        notSnoozed(),
        or(eq(mailThreads.assignedTo, userId), and(isNull(mailThreads.assignedTo), isAdmin ? sql`true` : or(isNull(mailThreads.projectId), sql`coalesce(${projects.assignedTo}, ${projects.createdBy}) = ${userId}`, and(isNull(projects.assignedTo), isNull(projects.createdBy))))),
      ),
    );
  return row?.n ?? 0;
}

/** Conversations on one project with mail this person has not read yet, for the project's Email tab. */
export async function unreadProjectMailCount(studioId: string, userId: string, projectId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(mailThreads)
    .leftJoin(mailReads, and(eq(mailReads.threadId, mailThreads.id), eq(mailReads.userId, userId)))
    .where(and(eq(mailThreads.studioId, studioId), eq(mailThreads.projectId, projectId), isNotNull(mailThreads.lastInboundAt), or(isNull(mailReads.readAt), gt(mailThreads.lastInboundAt, mailReads.readAt)), notSnoozed()));
  return row?.n ?? 0;
}

export async function getThread(studioId: string, threadId: string) {
  const [row] = await db
    .select({ thread: mailThreads, project: projects, clientName: clients.name, clientEmail: clients.email, assignedName: users.name })
    .from(mailThreads)
    .leftJoin(projects, and(eq(mailThreads.projectId, projects.id), eq(projects.studioId, studioId)))
    .leftJoin(clients, eq(projects.clientId, clients.id))
    .leftJoin(users, eq(mailThreads.assignedTo, users.id))
    .where(and(eq(mailThreads.studioId, studioId), eq(mailThreads.id, threadId)))
    .limit(1);
  if (!row) return null;
  const messages = await db
    .select({ message: mailMessages, senderName: users.name })
    .from(mailMessages)
    .leftJoin(users, eq(mailMessages.sentBy, users.id))
    .where(and(eq(mailMessages.studioId, studioId), eq(mailMessages.threadId, threadId)))
    .orderBy(asc(mailMessages.createdAt));
  const ids = messages.map((m) => m.message.id);
  const [files, suggested, request, flags] = await Promise.all([
    ids.length ? db.select().from(mailAttachments).where(and(eq(mailAttachments.studioId, studioId), inArray(mailAttachments.messageId, ids))).orderBy(asc(mailAttachments.createdAt)) : [],
    row.thread.suggestedProjectId ? db.select({ id: projects.id, name: projects.name, code: projects.code }).from(projects).where(and(eq(projects.studioId, studioId), eq(projects.id, row.thread.suggestedProjectId))).limit(1) : [],
    row.thread.supplierRequestId
      ? db
          .select({ id: supplierRequests.id, kind: supplierRequests.kind, poNumber: supplierRequests.poNumber, projectId: supplierRequests.projectId, supplierName: suppliers.name })
          .from(supplierRequests)
          .innerJoin(suppliers, eq(supplierRequests.supplierId, suppliers.id))
          .where(and(eq(supplierRequests.studioId, studioId), eq(supplierRequests.id, row.thread.supplierRequestId)))
          .limit(1)
      : [],
    addressFlags(studioId, messages.flatMap((m) => [m.message.fromAddress, ...m.message.toAddresses])),
  ]);
  return {
    ...row,
    messages: messages.map((m) => ({ ...m.message, senderName: m.senderName, attachments: files.filter((f) => f.messageId === m.message.id) })),
    suggestedProject: suggested[0] ?? null,
    request: request[0] ?? null,
    flags,
  };
}

export type ThreadDetail = NonNullable<Awaited<ReturnType<typeof getThread>>>;

/** Bounced or complained addresses among these, by address. */
export async function addressFlags(studioId: string, emails: string[]): Promise<Record<string, { status: string; detail: string | null }>> {
  const list = [...new Set(emails.map((e) => e.toLowerCase()).filter((e) => e.includes("@")))].slice(0, 200);
  if (!list.length) return {};
  const rows = await db.select().from(mailAddressFlags).where(and(eq(mailAddressFlags.studioId, studioId), inArray(mailAddressFlags.email, list)));
  return Object.fromEntries(rows.map((r) => [r.email, { status: r.status, detail: r.detail }]));
}

export function listTeam(studioId: string) {
  return db
    .select({ id: users.id, name: users.name, email: users.email, role: memberships.role })
    .from(memberships)
    .innerJoin(users, eq(memberships.userId, users.id))
    .where(and(eq(memberships.studioId, studioId), inArray(memberships.role, ["studio_admin", "designer"])))
    .orderBy(asc(users.name));
}

export function listProjectChoices(studioId: string) {
  return db
    .select({ id: projects.id, name: projects.name, code: projects.code, stage: projects.stage, clientName: clients.name })
    .from(projects)
    .leftJoin(clients, eq(projects.clientId, clients.id))
    .where(eq(projects.studioId, studioId))
    .orderBy(desc(projects.updatedAt))
    .limit(400);
}


/**
 * Everyone the studio can email, for the To, Cc and Bcc boxes: clients and the people invited to their portal,
 * supplier contacts and the addresses orders went to, tradespeople and the team.
 */
export async function contactDirectory(studioId: string): Promise<DirectoryEntry[]> {
  const [clientRows, portalRows, supplierRows, requestRows, tradeRows, team, flags] = await Promise.all([
    db.select({ name: clients.name, email: clients.email, projectId: projects.id, projectName: projects.name }).from(clients).leftJoin(projects, eq(projects.clientId, clients.id)).where(and(eq(clients.studioId, studioId), isNotNull(clients.email))).limit(1000),
    db.select({ name: users.name, email: users.email, projectId: projectMembers.projectId, projectName: projects.name }).from(projectMembers).innerJoin(users, eq(projectMembers.userId, users.id)).innerJoin(projects, eq(projectMembers.projectId, projects.id)).where(eq(projectMembers.studioId, studioId)).limit(1000),
    db.select({ name: suppliers.name, contactName: suppliers.contactName, email: suppliers.orderEmail }).from(suppliers).where(and(eq(suppliers.studioId, studioId), isNotNull(suppliers.orderEmail))).limit(1000),
    db.selectDistinct({ email: supplierRequests.toEmail, name: suppliers.name, projectId: supplierRequests.projectId }).from(supplierRequests).innerJoin(suppliers, eq(supplierRequests.supplierId, suppliers.id)).where(and(eq(supplierRequests.studioId, studioId), isNotNull(supplierRequests.toEmail))).limit(1000),
    db.select({ contact: contacts, projectId: contactProjects.projectId }).from(contacts).leftJoin(contactProjects, eq(contactProjects.contactId, contacts.id)).where(and(eq(contacts.studioId, studioId), isNotNull(contacts.email))).limit(2000),
    listTeam(studioId),
    db.select().from(mailAddressFlags).where(eq(mailAddressFlags.studioId, studioId)).limit(2000),
  ]);
  const flagged = new Map(flags.map((f) => [f.email, f.status === "complained" ? "Marked as spam" : "Bounced"]));
  const out = new Map<string, DirectoryEntry>();
  const add = (email: string | null, name: string, group: DirectoryEntry["group"], detail: string, projectId?: string | null) => {
    const key = (email ?? "").trim().toLowerCase();
    if (!key.includes("@")) return;
    const existing = out.get(`${group}|${key}`);
    if (existing) {
      if (projectId && !existing.projectIds.includes(projectId)) existing.projectIds.push(projectId);
      return;
    }
    out.set(`${group}|${key}`, { email: key, name, group, detail, projectIds: projectId ? [projectId] : [], flagged: flagged.get(key) ?? null });
  };
  for (const c of clientRows) add(c.email, c.name, "Client", c.projectName ? `Client, ${c.projectName}` : "Client", c.projectId);
  for (const p of portalRows) add(p.email, p.name, "Client Portal", `Client portal, ${p.projectName}`, p.projectId);
  for (const s of supplierRows) add(s.email, s.contactName ? `${s.contactName}, ${s.name}` : s.name, "Supplier", `Supplier, ${s.name}`);
  for (const r of requestRows) add(r.email, r.name, "Supplier", `Supplier, ${r.name}`, r.projectId);
  for (const t of tradeRows) add(t.contact.email, t.contact.company ? `${t.contact.name}, ${t.contact.company}` : t.contact.name, "Trade", t.contact.tradeType, t.projectId);
  for (const m of team) add(m.email, m.name, "Team", "Studio team");
  return [...out.values()];
}

/** Who a new email on a project usually goes to: the client, its suppliers and its trades. */
export async function projectRecipients(studioId: string, projectId: string) {
  const directory = await contactDirectory(studioId);
  const on = directory.filter((d) => d.projectIds.includes(projectId));
  return {
    client: on.filter((d) => d.group === "Client" || d.group === "Client Portal"),
    suppliers: on.filter((d) => d.group === "Supplier"),
    trades: on.filter((d) => d.group === "Trade"),
    directory,
  };
}

/** Which kind of contact an address is to this studio. */
export async function kindForAddress(studioId: string, email: string): Promise<MailKind> {
  const e = email.toLowerCase();
  const [client, portal, supplier, request, trade] = await Promise.all([
    db.select({ id: clients.id }).from(clients).where(and(eq(clients.studioId, studioId), sql`lower(${clients.email}) = ${e}`)).limit(1),
    db.select({ id: projectMembers.id }).from(projectMembers).innerJoin(users, eq(projectMembers.userId, users.id)).where(and(eq(projectMembers.studioId, studioId), sql`lower(${users.email}) = ${e}`)).limit(1),
    db.select({ id: suppliers.id }).from(suppliers).where(and(eq(suppliers.studioId, studioId), sql`lower(${suppliers.orderEmail}) = ${e}`)).limit(1),
    db.select({ id: supplierRequests.id }).from(supplierRequests).where(and(eq(supplierRequests.studioId, studioId), sql`lower(${supplierRequests.toEmail}) = ${e}`)).limit(1),
    db.select({ id: contacts.id }).from(contacts).where(and(eq(contacts.studioId, studioId), sql`lower(${contacts.email}) = ${e}`)).limit(1),
  ]);
  if (client.length || portal.length) return "client";
  if (supplier.length || request.length) return "supplier";
  if (trade.length) return "trade";
  return "other";
}

/** The active projects an address is a known contact on, for routing mail by its sender. */
export async function projectsForSender(studioId: string, email: string): Promise<string[]> {
  const e = email.toLowerCase();
  const active = and(eq(projects.studioId, studioId), ne(projects.stage, "complete"));
  const [a, b, c, d, f, g] = await Promise.all([
    db.select({ id: projects.id }).from(projects).innerJoin(clients, eq(projects.clientId, clients.id)).where(and(active, sql`lower(${clients.email}) = ${e}`)).limit(20),
    db.select({ id: projects.id }).from(projectMembers).innerJoin(users, eq(projectMembers.userId, users.id)).innerJoin(projects, eq(projectMembers.projectId, projects.id)).where(and(active, sql`lower(${users.email}) = ${e}`)).limit(20),
    db.select({ id: projects.id }).from(supplierRequests).innerJoin(projects, eq(supplierRequests.projectId, projects.id)).where(and(active, sql`lower(${supplierRequests.toEmail}) = ${e}`)).limit(20),
    db.select({ id: projects.id }).from(supplierRequests).innerJoin(suppliers, eq(supplierRequests.supplierId, suppliers.id)).innerJoin(projects, eq(supplierRequests.projectId, projects.id)).where(and(active, sql`lower(${suppliers.orderEmail}) = ${e}`)).limit(20),
    db.select({ id: projects.id }).from(contactProjects).innerJoin(contacts, eq(contactProjects.contactId, contacts.id)).innerJoin(projects, eq(contactProjects.projectId, projects.id)).where(and(active, sql`lower(${contacts.email}) = ${e}`)).limit(20),
    db.selectDistinct({ id: projects.id }).from(mailMessages).innerJoin(mailThreads, eq(mailMessages.threadId, mailThreads.id)).innerJoin(projects, eq(mailThreads.projectId, projects.id)).where(and(active, eq(mailMessages.studioId, studioId), eq(mailMessages.direction, "in"), eq(mailMessages.fromAddress, e))).limit(20),
  ]);
  return [...new Set([...a, ...b, ...c, ...d, ...f, ...g].map((r) => r.id))];
}

/** Lines of the order or stock check a thread is about, so AI can offer to mark one as on back order. */
export function requestLines(studioId: string, requestId: string) {
  return db
    .select({ id: supplierRequestLines.id, productName: supplierRequestLines.productName, status: supplierRequestLines.status, note: supplierRequestLines.note })
    .from(supplierRequestLines)
    .where(and(eq(supplierRequestLines.studioId, studioId), eq(supplierRequestLines.requestId, requestId)));
}

/** The values for merge fields on one project, for one recipient. */
export async function mergeValuesFor(input: { studioId: string; studioName: string; projectId: string | null; user: { name: string; email: string }; recipientEmail?: string | null; origin: string }): Promise<MergeValues> {
  const values: MergeValues = {
    "studio.name": input.studioName,
    "designer.name": input.user.name,
    "designer.firstName": firstName(input.user.name),
    "designer.email": input.user.email,
    today: formatTimestamp(new Date()),
  };
  const recipient = input.recipientEmail?.toLowerCase() ?? null;
  if (recipient) {
    const directory = await contactDirectory(input.studioId);
    const entry = directory.find((d) => d.email === recipient);
    if (entry) {
      const person = entry.name.split(",")[0].trim();
      values["recipient.name"] = person;
      values["recipient.firstName"] = firstName(person);
      if (entry.group === "Supplier") values["supplier.name"] = entry.detail.replace(/^Supplier, /, "");
      if (entry.group === "Trade") values["trade.company"] = entry.name.split(",")[1]?.trim() || person;
    }
  }
  if (!input.projectId) return values;
  const [row] = await db
    .select({ project: projects, client: clients })
    .from(projects)
    .leftJoin(clients, eq(projects.clientId, clients.id))
    .where(and(eq(projects.studioId, input.studioId), eq(projects.id, input.projectId)))
    .limit(1);
  if (!row) return values;
  values["project.name"] = row.project.name;
  values["project.code"] = row.project.code;
  values["project.address"] = row.project.siteAddress;
  values["client.name"] = row.client?.name;
  values["client.firstName"] = firstName(row.client?.name);
  if (!values["recipient.firstName"] && recipient && row.client?.email?.toLowerCase() === recipient) {
    values["recipient.firstName"] = firstName(row.client.name);
    values["recipient.name"] = row.client.name;
  }
  const [presentation, invoice, order] = await Promise.all([
    db.select({ id: presentations.id, title: presentations.title }).from(presentations).where(and(eq(presentations.studioId, input.studioId), eq(presentations.projectId, input.projectId), eq(presentations.status, "published"))).orderBy(desc(presentations.publishedAt)).limit(1),
    db.select().from(invoices).where(and(eq(invoices.studioId, input.studioId), eq(invoices.projectId, input.projectId), ne(invoices.status, "voided"), ne(invoices.status, "draft"))).orderBy(desc(invoices.issueDate)).limit(1),
    db.select({ poNumber: supplierRequests.poNumber, supplierName: suppliers.name, toEmail: supplierRequests.toEmail }).from(supplierRequests).innerJoin(suppliers, eq(supplierRequests.supplierId, suppliers.id)).where(and(eq(supplierRequests.studioId, input.studioId), eq(supplierRequests.projectId, input.projectId), isNotNull(supplierRequests.poNumber))).orderBy(desc(supplierRequests.createdAt)).limit(5),
  ]);
  if (presentation[0]) {
    values["presentation.title"] = presentation[0].title;
    values["presentation.link"] = `${input.origin}/present/view/${presentation[0].id}`;
  }
  if (invoice[0]) {
    values["invoice.number"] = invoice[0].xeroNumber ?? invoice[0].title;
    values["invoice.amount"] = formatMoney(Math.max(0, invoice[0].totalCents - invoice[0].amountPaidCents));
    values["invoice.dueDate"] = formatDate(invoice[0].dueDate);
    values["invoice.link"] = invoice[0].onlineUrl;
  }
  const forRecipient = order.find((o) => recipient && o.toEmail?.toLowerCase() === recipient) ?? order[0];
  if (forRecipient) values["order.number"] = forRecipient.poNumber;
  return values;
}

/** The studio's templates, with the built-in ones added the first time. */
export async function listTemplates(studioId: string) {
  const existing = await db.select().from(mailTemplates).where(eq(mailTemplates.studioId, studioId)).orderBy(asc(mailTemplates.category), asc(mailTemplates.sortOrder), asc(mailTemplates.name));
  const missing = builtInTemplates.filter((t) => !existing.some((e) => e.key === t.key));
  // Only seed a studio that has never had templates, so a built-in one the studio deleted stays deleted.
  if (missing.length && !existing.some((e) => e.key)) {
    await db
      .insert(mailTemplates)
      .values(builtInTemplates.map((t, i) => ({ studioId, key: t.key, name: t.name, category: t.category, subject: t.subject, body: t.body, sortOrder: i })))
      .onConflictDoNothing();
    return db.select().from(mailTemplates).where(eq(mailTemplates.studioId, studioId)).orderBy(asc(mailTemplates.category), asc(mailTemplates.sortOrder), asc(mailTemplates.name));
  }
  return existing;
}

export type MailTemplate = typeof mailTemplates.$inferSelect;

export function listSignatures(studioId: string) {
  return db.select().from(mailSignatures).where(eq(mailSignatures.studioId, studioId));
}

export type MailSignature = typeof mailSignatures.$inferSelect;

export function listTrades(studioId: string) {
  return db.select().from(contacts).where(eq(contacts.studioId, studioId)).orderBy(asc(contacts.name)).limit(1000);
}

export async function tradeProjects(studioId: string, contactIds: string[]) {
  if (!contactIds.length) return [];
  return db
    .select({ contactId: contactProjects.contactId, projectId: projects.id, name: projects.name, code: projects.code })
    .from(contactProjects)
    .innerJoin(projects, eq(contactProjects.projectId, projects.id))
    .where(and(eq(contactProjects.studioId, studioId), inArray(contactProjects.contactId, contactIds)));
}
