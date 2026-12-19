import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { and, asc, desc, eq, inArray, isNotNull, ne, sql, type SQL } from "drizzle-orm";
import { helpArticles } from "@/content/help/registry";
import { allSteps, getModule } from "@/content/learn/modules";
import { mdxToText } from "@/lib/ask/shape";
import { db } from "@/lib/db";
import {
  bills,
  clients,
  documents,
  invoices,
  lineDeliveries,
  mailMessages,
  mailThreads,
  pricingRules,
  productVariants,
  products,
  projectMeetings,
  projectPhases,
  projects,
  projectTasks,
  roomSchemes,
  rooms,
  schemePieces,
  siteVisitItems,
  siteVisits,
  supplierRequestLines,
  supplierRequests,
  suppliers,
  studios,
  users,
  leads,
} from "@/lib/db/schema";
import { loadSchedule } from "@/lib/selection/queries";
import { stageLabel } from "@/lib/validation/projects";
import { billDoc, clientDoc, documentDoc, helpDoc, invoiceDoc, leadDoc, lessonDoc, mailDoc, meetingDoc, orderDoc, projectDoc, roomDocs, schemeDoc, siteVisitDoc, supplierDocs, taskDoc } from "./docs";
import type { KnowledgeDoc, SourceType } from "./types";

// Reads the studio's records for the knowledge index. Each group reads one kind of record (rooms also give their
// costs document, suppliers their trade terms) for the whole studio, one project, or a few ids. Every query names
// the studio. A group that cannot be read throws, so the indexer never mistakes a failed read for deleted records.

export type Scope = { projectId?: string; ids?: string[] };

export type SourceGroup = {
  key: string;
  types: SourceType[];
  // Whether its records belong to a project, so a project's records can be indexed together.
  projectScoped: boolean;
  load: (studioId: string, scope: Scope) => Promise<KnowledgeDoc[]>;
};

const scoped = (studioIdCol: SQL, projectCol: unknown, idCol: unknown, scope: Scope): SQL[] => {
  const where: SQL[] = [studioIdCol];
  if (scope.projectId) where.push(eq(projectCol as typeof projects.id, scope.projectId));
  if (scope.ids?.length) where.push(inArray(idCol as typeof projects.id, scope.ids));
  return where;
};

const byId = <T extends { id: string }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]));

const projectGroup: SourceGroup = {
  key: "projects",
  types: ["project"],
  projectScoped: true,
  load: async (studioId, scope) => {
    const rows = await db
      .select({ project: projects, clientName: clients.name, designerName: users.name })
      .from(projects)
      .leftJoin(clients, eq(projects.clientId, clients.id))
      .leftJoin(users, eq(projects.assignedTo, users.id))
      .where(and(...scoped(eq(projects.studioId, studioId), projects.id, projects.id, scope)));
    const ids = rows.map((r) => r.project.id);
    const roomRows = ids.length ? await db.select({ projectId: rooms.projectId, name: rooms.name }).from(rooms).where(and(eq(rooms.studioId, studioId), inArray(rooms.projectId, ids))).orderBy(asc(rooms.sortOrder)) : [];
    return rows.map(({ project: p, clientName, designerName }) =>
      projectDoc({ ...p, stageLabel: stageLabel(p.stage), clientName, designerName, rooms: roomRows.filter((r) => r.projectId === p.id).map((r) => r.name) }),
    );
  },
};

const clientGroup: SourceGroup = {
  key: "clients",
  types: ["client"],
  projectScoped: false,
  load: async (studioId, scope) => {
    const where = [eq(clients.studioId, studioId)];
    if (scope.ids?.length) where.push(inArray(clients.id, scope.ids));
    const rows = await db.select().from(clients).where(and(...where));
    if (!rows.length) return [];
    const projectRows = await db.select({ clientId: projects.clientId, name: projects.name }).from(projects).where(and(eq(projects.studioId, studioId), inArray(projects.clientId, rows.map((r) => r.id))));
    return rows.map((c) => clientDoc({ ...c, projects: projectRows.filter((p) => p.clientId === c.id).map((p) => p.name) }));
  },
};

const leadGroup: SourceGroup = {
  key: "leads",
  types: ["lead"],
  projectScoped: false,
  load: async (studioId, scope) => {
    const where = [eq(leads.studioId, studioId)];
    if (scope.ids?.length) where.push(inArray(leads.id, scope.ids));
    const rows = await db.select().from(leads).where(and(...where));
    return rows.map((l) => leadDoc(l));
  },
};

const roomGroup: SourceGroup = {
  key: "rooms",
  types: ["room", "room_costs"],
  projectScoped: true,
  load: async (studioId, scope) => {
    const projectRows = await db
      .select({ id: projects.id, name: projects.name, gstInclusive: projects.gstInclusive })
      .from(projects)
      .where(and(eq(projects.studioId, studioId), scope.projectId ? eq(projects.id, scope.projectId) : undefined));
    const docs: KnowledgeDoc[] = [];
    for (const project of projectRows) {
      const [schedule, roomRows] = await Promise.all([
        loadSchedule(studioId, project.id),
        db.select({ id: rooms.id, type: rooms.type, notes: rooms.notes }).from(rooms).where(and(eq(rooms.studioId, studioId), eq(rooms.projectId, project.id))),
      ]);
      const extra = byId(roomRows);
      for (const room of schedule.rooms) {
        if (scope.ids?.length && !scope.ids.includes(room.id)) continue;
        docs.push(
          ...roomDocs({
            id: room.id,
            projectId: project.id,
            projectName: project.name,
            name: room.name,
            type: extra.get(room.id)?.type ?? null,
            notes: extra.get(room.id)?.notes ?? null,
            budgetCents: room.budgetCents,
            gstInclusive: project.gstInclusive,
            lengthMm: room.lengthMm,
            widthMm: room.widthMm,
            totals: room.totals,
            items: room.slots.map((slot) => {
              const chosen = slot.options.find((o) => o.selected) ?? null;
              return {
                name: slot.name,
                quantity: slot.quantity,
                category: slot.category,
                docCode: slot.docCode,
                notes: slot.notes,
                shortlisted: slot.options.length,
                selected: chosen
                  ? {
                      productName: chosen.productName,
                      variantName: chosen.variantName,
                      brand: chosen.brand,
                      supplierName: chosen.supplierName,
                      leadTimeDays: chosen.leadTimeDays,
                      available: chosen.available,
                      discontinued: chosen.discontinued,
                      sellCents: chosen.figures.sellCents,
                      costCents: chosen.figures.costCents,
                      marginExGstCents: chosen.figures.marginExGstCents,
                    }
                  : null,
              };
            }),
          }),
        );
      }
    }
    return docs;
  },
};

const schemeGroup: SourceGroup = {
  key: "schemes",
  types: ["scheme"],
  projectScoped: true,
  load: async (studioId, scope) => {
    const rows = await db
      .select({ scheme: roomSchemes, roomName: rooms.name, projectName: projects.name })
      .from(roomSchemes)
      .innerJoin(rooms, eq(roomSchemes.roomId, rooms.id))
      .innerJoin(projects, eq(roomSchemes.projectId, projects.id))
      .where(and(...scoped(eq(roomSchemes.studioId, studioId), roomSchemes.projectId, roomSchemes.id, scope), inArray(roomSchemes.status, ["ready", "chosen", "set_aside"])));
    const ids = rows.map((r) => r.scheme.id);
    const pieces = ids.length
      ? await db
          .select({ schemeId: schemePieces.schemeId, name: schemePieces.name, quantity: schemePieces.quantity, productName: products.name })
          .from(schemePieces)
          .leftJoin(productVariants, eq(schemePieces.variantId, productVariants.id))
          .leftJoin(products, eq(productVariants.productId, products.id))
          .where(and(eq(schemePieces.studioId, studioId), inArray(schemePieces.schemeId, ids)))
          .orderBy(asc(schemePieces.sortOrder))
      : [];
    return rows.map(({ scheme: s, roomName, projectName }) =>
      schemeDoc({
        id: s.id,
        projectId: s.projectId,
        projectName,
        roomName,
        name: s.name,
        description: s.description,
        status: s.status,
        palette: s.palette.map((c) => c.name),
        materials: s.materials,
        direction: s.direction,
        pieces: pieces.filter((p) => p.schemeId === s.id).map((p) => `${p.name} x ${p.quantity}${p.productName ? `: ${p.productName}` : ""}`),
      }),
    );
  },
};

const documentGroup: SourceGroup = {
  key: "documents",
  types: ["document"],
  projectScoped: true,
  load: async (studioId, scope) => {
    const rows = await db
      .select({ id: documents.id, projectId: documents.projectId, filename: documents.filename, kind: documents.kind, text: documents.textContent, createdAt: documents.createdAt, projectName: projects.name })
      .from(documents)
      .innerJoin(projects, eq(documents.projectId, projects.id))
      .where(and(...scoped(eq(documents.studioId, studioId), documents.projectId, documents.id, scope), ne(documents.status, "extracting")));
    return rows.map((d) => documentDoc(d));
  },
};

const meetingGroup: SourceGroup = {
  key: "meetings",
  types: ["meeting"],
  projectScoped: true,
  load: async (studioId, scope) => {
    const rows = await db
      .select({ m: projectMeetings, projectName: projects.name })
      .from(projectMeetings)
      .innerJoin(projects, eq(projectMeetings.projectId, projects.id))
      .where(and(...scoped(eq(projectMeetings.studioId, studioId), projectMeetings.projectId, projectMeetings.id, scope)));
    return rows.map(({ m, projectName }) => meetingDoc({ id: m.id, projectId: m.projectId, projectName, title: m.title, kind: m.kind, heldAt: m.heldAt, summary: m.summary, notes: m.notes, transcript: m.transcript }));
  },
};

const visitGroup: SourceGroup = {
  key: "site_visits",
  types: ["site_visit"],
  projectScoped: true,
  load: async (studioId, scope) => {
    const rows = await db
      .select({ v: siteVisits, projectName: projects.name })
      .from(siteVisits)
      .innerJoin(projects, eq(siteVisits.projectId, projects.id))
      .where(and(...scoped(eq(siteVisits.studioId, studioId), siteVisits.projectId, siteVisits.id, scope)));
    const ids = rows.map((r) => r.v.id);
    const items = ids.length
      ? await db
          .select({ visitId: siteVisitItems.visitId, text: siteVisitItems.text, measurement: siteVisitItems.measurement, roomName: siteVisitItems.roomName, room: rooms.name })
          .from(siteVisitItems)
          .leftJoin(rooms, eq(siteVisitItems.roomId, rooms.id))
          .where(and(eq(siteVisitItems.studioId, studioId), inArray(siteVisitItems.visitId, ids)))
          .orderBy(asc(siteVisitItems.createdAt))
      : [];
    return rows.map(({ v, projectName }) =>
      siteVisitDoc({
        id: v.id,
        projectId: v.projectId,
        projectName,
        title: v.title,
        startedAt: v.startedAt,
        summary: v.summary,
        items: items.filter((i) => i.visitId === v.id).map((i) => ({ room: i.room ?? i.roomName, text: i.text, measurement: i.measurement ? `${i.measurement.label} ${i.measurement.valueMm} mm` : null })),
      }),
    );
  },
};

// Threads are read a page at a time, with their newest messages, so a studio with years of mail still fits.
const MAIL_PAGE = 200;
const MESSAGES_PER_THREAD = 25;

const mailGroup: SourceGroup = {
  key: "mail",
  types: ["mail"],
  projectScoped: true,
  load: async (studioId, scope) => {
    const threads = await db
      .select({ t: mailThreads, projectName: projects.name })
      .from(mailThreads)
      .leftJoin(projects, eq(mailThreads.projectId, projects.id))
      .where(and(...scoped(eq(mailThreads.studioId, studioId), mailThreads.projectId, mailThreads.id, scope), eq(mailThreads.system, false)));
    const docs: KnowledgeDoc[] = [];
    for (let i = 0; i < threads.length; i += MAIL_PAGE) {
      const page = threads.slice(i, i + MAIL_PAGE);
      const messages = await db
        .select({ threadId: mailMessages.threadId, direction: mailMessages.direction, fromName: mailMessages.fromName, fromAddress: mailMessages.fromAddress, sentAt: mailMessages.sentAt, createdAt: mailMessages.createdAt, body: mailMessages.bodyText, delivery: mailMessages.deliveryStatus })
        .from(mailMessages)
        .where(and(eq(mailMessages.studioId, studioId), inArray(mailMessages.threadId, page.map((p) => p.t.id))))
        .orderBy(asc(mailMessages.createdAt));
      for (const { t, projectName } of page) {
        // Drafts not yet sent are left out: they may change.
        const mine = messages.filter((m) => m.threadId === t.id && (m.direction !== "out" || (m.delivery && !["draft", "awaiting_approval", "scheduled"].includes(m.delivery))));
        docs.push(
          mailDoc({
            id: t.id,
            projectId: t.projectId,
            projectName,
            subject: t.subject,
            kind: t.kind,
            status: t.status,
            summary: t.summary,
            messages: mine.slice(-MESSAGES_PER_THREAD).map((m) => ({ direction: m.direction, from: m.fromName || m.fromAddress || "Unknown", sentAt: m.sentAt ?? m.createdAt, body: m.body })),
          }),
        );
      }
    }
    return docs;
  },
};

const taskGroup: SourceGroup = {
  key: "tasks",
  types: ["task"],
  projectScoped: true,
  load: async (studioId, scope) => {
    const rows = await db
      .select({ t: projectTasks, projectName: projects.name, phase: projectPhases.name })
      .from(projectTasks)
      .innerJoin(projects, eq(projectTasks.projectId, projects.id))
      .leftJoin(projectPhases, eq(projectTasks.phaseId, projectPhases.id))
      .where(and(...scoped(eq(projectTasks.studioId, studioId), projectTasks.projectId, projectTasks.id, scope)));
    return rows.map(({ t, projectName, phase }) => taskDoc({ ...t, projectName, phase }));
  },
};

const orderGroup: SourceGroup = {
  key: "orders",
  types: ["order"],
  projectScoped: true,
  load: async (studioId, scope) => {
    const rows = await db
      .select({ r: supplierRequests, projectName: projects.name, supplierName: suppliers.name })
      .from(supplierRequests)
      .innerJoin(projects, eq(supplierRequests.projectId, projects.id))
      .innerJoin(suppliers, eq(supplierRequests.supplierId, suppliers.id))
      .where(and(...scoped(eq(supplierRequests.studioId, studioId), supplierRequests.projectId, supplierRequests.id, scope)));
    const ids = rows.map((r) => r.r.id);
    const lines = ids.length
      ? await db
          .select({ line: supplierRequestLines, delivery: lineDeliveries })
          .from(supplierRequestLines)
          .leftJoin(lineDeliveries, eq(lineDeliveries.lineId, supplierRequestLines.id))
          .where(and(eq(supplierRequestLines.studioId, studioId), inArray(supplierRequestLines.requestId, ids)))
      : [];
    return rows.map(({ r, projectName, supplierName }) =>
      orderDoc({
        id: r.id,
        projectId: r.projectId,
        projectName,
        supplierName,
        kind: r.kind,
        status: r.status,
        poNumber: r.poNumber,
        subject: r.subject,
        sentAt: r.sentAt,
        lines: lines
          .filter((l) => l.line.requestId === r.id)
          .map(({ line: l, delivery: d }) => ({
            room: l.roomName,
            item: l.itemName,
            product: l.productName,
            sku: l.sku,
            quantity: l.quantity,
            status: l.status,
            note: l.note,
            expectedDelivery: d?.expectedDeliveryDate ?? null,
            booked: d?.bookedDate ? `${d.bookedDate}${d.bookedFrom ? ` ${d.bookedFrom}` : ""}${d.bookedTo ? ` to ${d.bookedTo}` : ""}` : null,
          })),
      }),
    );
  },
};

const invoiceGroup: SourceGroup = {
  key: "invoices",
  types: ["invoice"],
  projectScoped: true,
  load: async (studioId, scope) => {
    const rows = await db
      .select({ i: invoices, projectName: projects.name, clientName: clients.name })
      .from(invoices)
      .innerJoin(projects, eq(invoices.projectId, projects.id))
      .innerJoin(clients, eq(invoices.clientId, clients.id))
      .where(and(...scoped(eq(invoices.studioId, studioId), invoices.projectId, invoices.id, scope)));
    return rows.map(({ i, projectName, clientName }) =>
      invoiceDoc({ id: i.id, projectId: i.projectId, projectName, clientName, kind: i.kind, status: i.status, title: i.title, number: i.xeroNumber, issueDate: i.issueDate, dueDate: i.dueDate, totalCents: i.totalCents, paidCents: i.amountPaidCents }),
    );
  },
};

const billGroup: SourceGroup = {
  key: "bills",
  types: ["bill"],
  projectScoped: true,
  load: async (studioId, scope) => {
    const rows = await db
      .select({ b: bills, projectName: projects.name, supplierName: suppliers.name })
      .from(bills)
      .innerJoin(projects, eq(bills.projectId, projects.id))
      .innerJoin(suppliers, eq(bills.supplierId, suppliers.id))
      .where(and(...scoped(eq(bills.studioId, studioId), bills.projectId, bills.id, scope)));
    return rows.map(({ b, projectName, supplierName }) =>
      billDoc({ id: b.id, projectId: b.projectId, projectName, supplierName, reference: b.supplierReference, status: b.status, issueDate: b.issueDate, dueDate: b.dueDate, totalCents: b.totalCents, paidCents: b.amountPaidCents }),
    );
  },
};

const supplierGroup: SourceGroup = {
  key: "suppliers",
  types: ["supplier", "supplier_terms"],
  projectScoped: false,
  load: async (studioId, scope) => {
    const where = [eq(suppliers.studioId, studioId)];
    if (scope.ids?.length) where.push(inArray(suppliers.id, scope.ids));
    const rows = await db.select().from(suppliers).where(and(...where));
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const [rules, counts] = await Promise.all([
      db.select().from(pricingRules).where(and(eq(pricingRules.studioId, studioId), inArray(pricingRules.supplierId, ids))),
      db
        .select({ supplierId: products.supplierId, n: sql<number>`count(*)::int` })
        .from(products)
        .where(and(eq(products.studioId, studioId), inArray(products.supplierId, ids), isNotNull(products.supplierId)))
        .groupBy(products.supplierId),
    ]);
    const countOf = new Map(counts.map((c) => [c.supplierId, Number(c.n)]));
    return rows.flatMap((s) => supplierDocs({ ...s, productCount: countOf.get(s.id) ?? 0, rules: rules.filter((r) => r.supplierId === s.id) }));
  },
};

/** Where help articles are read from. Included in the server bundle by next.config.ts. */
export const HELP_DIR = () => join(process.cwd(), "content", "help");

const helpGroup: SourceGroup = {
  key: "help",
  types: ["help"],
  projectScoped: false,
  load: async (_studioId, scope) => {
    const list = helpArticles.filter((a) => !scope.ids?.length || scope.ids.includes(a.slug));
    const read = await Promise.all(list.map((a) => readFile(join(HELP_DIR(), `${a.slug}.mdx`), "utf8").then((s) => ({ a, source: s }), () => ({ a, source: null }))));
    // If the articles cannot be read at all here, keep what is already indexed rather than removing it.
    if (list.length && read.every((r) => r.source === null)) throw new Error("Help articles could not be read");
    return read.filter((r) => r.source !== null).map(({ a, source }) => helpDoc({ slug: a.slug, title: a.title, summary: a.summary, text: mdxToText(source!, 40_000), forClients: a.audience !== "studio" }));
  },
};

const lessonGroup: SourceGroup = {
  key: "lessons",
  types: ["lesson"],
  projectScoped: false,
  load: async (_studioId, scope) =>
    allSteps
      .filter((s) => (!scope.ids?.length || scope.ids.includes(s.id)) && !getModule(s.module)?.pendingCapture)
      .map((s) => lessonDoc({ id: s.id, module: s.module, moduleTitle: getModule(s.module)?.title ?? s.module, slug: s.slug, title: s.title, caption: s.caption, line: s.line ?? null, forDesigners: s.roles.includes("designer") })),
};

export const SOURCE_GROUPS: SourceGroup[] = [projectGroup, clientGroup, leadGroup, roomGroup, schemeGroup, documentGroup, meetingGroup, visitGroup, mailGroup, taskGroup, orderGroup, invoiceGroup, billGroup, supplierGroup, helpGroup, lessonGroup];

export const groupFor = (type: SourceType) => SOURCE_GROUPS.find((g) => g.types.includes(type));

/** Every studio, newest last, for the nightly sweep. */
export async function allStudioIds(): Promise<string[]> {
  const rows = await db.select({ id: studios.id }).from(studios).orderBy(desc(studios.createdAt));
  return rows.map((r) => r.id);
}
