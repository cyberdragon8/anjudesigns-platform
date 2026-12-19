// Turning the studio's records into plain text for the knowledge index. Pure: each builder takes rows already
// read from the database (lib/knowledge/sources.ts reads them) and returns the documents to cut into passages.
//
// The cost rule lives here. Team documents carry client prices only. Trade cost, supplier discounts, pricing rules
// and margin go in separate documents marked "costs", and invoices and bills in documents marked "finance", so a
// search can never hand them to someone whose role does not include them. tests/knowledge.test.ts checks this.

import { formatDate, formatTimestamp } from "@/lib/format";
import { formatMoney, formatPercent } from "@/lib/pricing/money";
import type { KnowledgeDoc } from "./types";

// Lines with nothing after the label are left out, so a record with few details stays short.
const line = (label: string, value: string | number | null | undefined | false) => (value === null || value === undefined || value === false || value === "" ? null : `${label}: ${value}`);
const join = (...lines: (string | null | undefined | false)[]) => lines.filter((l): l is string => typeof l === "string" && l.trim() !== "").join("\n");
const section = (heading: string, body: string | null | undefined) => (body && body.trim() ? `## ${heading}\n${body.trim()}` : null);
const money = (cents: number | null | undefined) => (cents == null ? null : formatMoney(cents));
const date = (value: string | null | undefined) => (value ? formatDate(value) : null);
const stamp = (value: Date | null | undefined) => (value ? formatTimestamp(value) : null);
const words = (value: string | null | undefined) => (value ? value.replace(/_/g, " ") : null);

export const urls = {
  project: (id: string) => `/projects/${id}`,
  client: (id: string) => `/clients/${id}`,
  lead: (id: string) => `/leads/${id}`,
  selections: (projectId: string) => `/projects/${projectId}/schedule`,
  scheme: (projectId: string, id: string) => `/projects/${projectId}/schemes/${id}`,
  document: (projectId: string, id: string) => `/projects/${projectId}/documents/${id}`,
  meeting: (projectId: string, id: string) => `/projects/${projectId}/meetings/${id}`,
  visit: (projectId: string, id: string) => `/projects/${projectId}/visit/${id}`,
  mail: (projectId: string | null, threadId: string) => (projectId ? `/projects/${projectId}/mail?thread=${threadId}` : `/inbox/email?view=all&thread=${threadId}`),
  task: (projectId: string, id: string) => `/projects/${projectId}/tasks/${id}`,
  order: (projectId: string, id: string) => `/projects/${projectId}/orders/${id}`,
  money: (projectId: string) => `/projects/${projectId}/money`,
  supplier: (id: string) => `/suppliers/${id}`,
  help: (slug: string) => `/help/${slug}`,
};

// Projects

export type ProjectInput = {
  id: string;
  name: string;
  code: string | null;
  stage: string;
  stageLabel: string;
  clientName: string | null;
  designerName: string | null;
  siteAddress: string | null;
  brief: string | null;
  scope: string | null;
  constraints: string | null;
  budgetCents: number | null;
  gstInclusive: boolean;
  startDate: string | null;
  targetDate: string | null;
  rooms: string[];
  updatedAt: Date;
};

export function projectDoc(p: ProjectInput): KnowledgeDoc {
  return {
    sourceType: "project",
    sourceId: p.id,
    projectId: p.id,
    visibility: "team",
    title: p.name,
    url: urls.project(p.id),
    text: join(
      `Project: ${p.name}`,
      line("Project code", p.code),
      line("Stage", p.stageLabel),
      line("Client", p.clientName),
      line("Designer", p.designerName),
      line("Site address", p.siteAddress),
      line("Budget", p.budgetCents == null ? null : `${formatMoney(p.budgetCents)} ${p.gstInclusive ? "including" : "before"} GST`),
      line("Start date", date(p.startDate)),
      line("Target date", date(p.targetDate)),
      line("Rooms", p.rooms.join(", ")),
      line("Last updated", stamp(p.updatedAt)),
      section("Brief", p.brief),
      section("Scope", p.scope),
      section("Constraints", p.constraints),
    ),
  };
}

// Clients

export type ClientInput = { id: string; name: string; email: string | null; phone: string | null; address: string | null; notes: string | null; projects: string[] };

export function clientDoc(c: ClientInput): KnowledgeDoc {
  return {
    sourceType: "client",
    sourceId: c.id,
    projectId: null,
    visibility: "team",
    title: c.name,
    url: urls.client(c.id),
    text: join(`Client: ${c.name}`, line("Email", c.email), line("Phone", c.phone), line("Address", c.address), line("Projects", c.projects.join(", ")), section("Notes", c.notes)),
  };
}

// Leads and website enquiries. A website enquiry's answers and message are kept in the lead's notes.

export type LeadInput = {
  id: string;
  clientName: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  siteAddress: string | null;
  source: string;
  proposalType: string | null;
  rooms: string[];
  budgetCents: number | null;
  status: string;
  lostReason: string | null;
  notes: string | null;
  projectId: string | null;
  createdAt: Date;
};

export function leadDoc(l: LeadInput): KnowledgeDoc {
  return {
    sourceType: "lead",
    sourceId: l.id,
    projectId: null,
    visibility: "team",
    title: `Lead: ${l.clientName}`,
    url: urls.lead(l.id),
    text: join(
      `Lead: ${l.clientName}`,
      line("Contact", l.contactName),
      line("Email", l.email),
      line("Phone", l.phone),
      line("Site address", l.siteAddress),
      line("Came from", l.source === "website" ? "Website enquiry" : words(l.source)),
      line("Wants", words(l.proposalType)),
      line("Rooms", l.rooms.join(", ")),
      line("Rough budget", l.budgetCents == null ? null : `${formatMoney(l.budgetCents)} including GST`),
      line("Status", words(l.status)),
      line("Reason lost", l.lostReason),
      line("Received", stamp(l.createdAt)),
      section("Enquiry and notes", l.notes),
    ),
  };
}

// Rooms and their selections. The team document has client prices only. The costs document has trade cost and margin.

export type RoomItemInput = {
  name: string;
  quantity: number;
  category: string | null;
  docCode: string | null;
  notes: string | null;
  shortlisted: number;
  selected: {
    productName: string;
    variantName: string | null;
    brand: string | null;
    supplierName: string;
    leadTimeDays: number | null;
    available: boolean;
    discontinued: boolean;
    sellCents: number | null;
    costCents: number | null;
    marginExGstCents: number | null;
  } | null;
};

export type RoomInput = {
  id: string;
  projectId: string;
  projectName: string;
  name: string;
  type: string | null;
  notes: string | null;
  budgetCents: number | null;
  gstInclusive: boolean;
  lengthMm: number | null;
  widthMm: number | null;
  items: RoomItemInput[];
  totals: { sellCents: number; costCents: number; marginExGstCents: number };
};

export function roomDocs(r: RoomInput): KnowledgeDoc[] {
  const base = { projectId: r.projectId, url: urls.selections(r.projectId) };
  const title = `${r.name}, ${r.projectName}`;
  const items = r.items.map((i) => {
    const s = i.selected;
    const chosen = s
      ? [
          `selected ${s.productName}${s.variantName && s.variantName !== "Default" ? ` (${s.variantName})` : ""}${s.brand ? ` by ${s.brand}` : ""} from ${s.supplierName}`,
          s.sellCents == null ? null : `client price ${formatMoney(s.sellCents)} each, ${formatMoney(s.sellCents * i.quantity)} in total`,
          s.leadTimeDays == null ? null : `lead time ${s.leadTimeDays} days`,
          s.discontinued ? "discontinued" : !s.available ? "not available" : null,
        ]
          .filter(Boolean)
          .join(", ")
      : `nothing selected yet${i.shortlisted ? `, ${i.shortlisted} shortlisted` : ""}`;
    return `- ${i.docCode ? `${i.docCode} ` : ""}${i.name} x ${i.quantity}${i.category ? ` (${words(i.category)})` : ""}: ${chosen}${i.notes ? `. Notes: ${i.notes}` : ""}`;
  });
  const team: KnowledgeDoc = {
    ...base,
    sourceType: "room",
    sourceId: r.id,
    visibility: "team",
    title,
    text: join(
      `Room: ${r.name} in project ${r.projectName}`,
      line("Room type", r.type),
      line("Size", r.lengthMm && r.widthMm ? `${(r.lengthMm / 1000).toFixed(1)} m by ${(r.widthMm / 1000).toFixed(1)} m` : null),
      line("Room budget", r.budgetCents == null ? null : `${formatMoney(r.budgetCents)} ${r.gstInclusive ? "including" : "before"} GST`),
      line("Selected spend at client prices", formatMoney(r.totals.sellCents)),
      section("Notes", r.notes),
      section("Items", items.join("\n")),
    ),
  };
  const costLines = r.items
    .filter((i) => i.selected && (i.selected.costCents != null || i.selected.marginExGstCents != null))
    .map((i) => `- ${i.name} x ${i.quantity}: ${i.selected!.productName}, trade cost ${money(i.selected!.costCents) ?? "not set"} each, margin ${money(i.selected!.marginExGstCents == null ? null : i.selected!.marginExGstCents * i.quantity) ?? "not set"} before GST`);
  const costs: KnowledgeDoc = {
    ...base,
    sourceType: "room_costs",
    sourceId: r.id,
    visibility: "costs",
    title: `${title}, Costs`,
    text: join(`Trade cost and margin for room ${r.name} in project ${r.projectName}`, line("Total trade cost including GST", formatMoney(r.totals.costCents)), line("Total margin before GST", formatMoney(r.totals.marginExGstCents)), section("Items", costLines.join("\n"))),
  };
  return [team, costs];
}

// Schemes

export type SchemeInput = { id: string; projectId: string; projectName: string; roomName: string; name: string; description: string | null; status: string; palette: string[]; materials: string[]; direction: string | null; pieces: string[] };

export function schemeDoc(s: SchemeInput): KnowledgeDoc {
  return {
    sourceType: "scheme",
    sourceId: s.id,
    projectId: s.projectId,
    visibility: "team",
    title: `${s.name}, ${s.roomName}`,
    url: urls.scheme(s.projectId, s.id),
    text: join(
      `Scheme: ${s.name} for ${s.roomName} in project ${s.projectName}`,
      line("Status", s.status === "chosen" ? "Chosen" : s.status === "set_aside" ? "Set aside" : words(s.status)),
      line("Palette", s.palette.join(", ")),
      line("Materials", s.materials.join(", ")),
      line("Direction given", s.direction),
      section("Description", s.description),
      section("Pieces", s.pieces.map((p) => `- ${p}`).join("\n")),
    ),
  };
}

// Documents with their extracted text

export type DocumentInput = { id: string; projectId: string; projectName: string; filename: string; kind: string; text: string | null; createdAt: Date };

export function documentDoc(d: DocumentInput): KnowledgeDoc {
  return {
    sourceType: "document",
    sourceId: d.id,
    projectId: d.projectId,
    visibility: "team",
    title: d.filename,
    url: urls.document(d.projectId, d.id),
    text: join(`Document: ${d.filename} (${words(d.kind)}) in project ${d.projectName}`, line("Added", stamp(d.createdAt)), section("Text", d.text)),
  };
}

// Meetings: notes, summary and transcript

export type MeetingInput = { id: string; projectId: string; projectName: string; title: string; kind: string; heldAt: Date; summary: string | null; notes: string | null; transcript: string | null };

export function meetingDoc(m: MeetingInput): KnowledgeDoc {
  return {
    sourceType: "meeting",
    sourceId: m.id,
    projectId: m.projectId,
    visibility: "team",
    title: m.title,
    url: urls.meeting(m.projectId, m.id),
    text: join(`Meeting: ${m.title} (${words(m.kind)}) for project ${m.projectName}`, line("Held", stamp(m.heldAt)), section("Summary", m.summary), section("Notes", m.notes), section("Transcript", m.transcript)),
  };
}

// Site visits: summary, notes, voice note transcripts and measurements

export type SiteVisitInput = { id: string; projectId: string; projectName: string; title: string; startedAt: Date; summary: string | null; items: { room: string | null; text: string | null; measurement: string | null }[] };

export function siteVisitDoc(v: SiteVisitInput): KnowledgeDoc {
  const notes = v.items.filter((i) => i.text || i.measurement).map((i) => `- ${i.room ? `${i.room}: ` : ""}${[i.text, i.measurement].filter(Boolean).join(", ")}`);
  return {
    sourceType: "site_visit",
    sourceId: v.id,
    projectId: v.projectId,
    visibility: "team",
    title: v.title,
    url: urls.visit(v.projectId, v.id),
    text: join(`Site visit: ${v.title} for project ${v.projectName}`, line("Visited", stamp(v.startedAt)), section("Summary", v.summary), section("Notes and measurements", notes.join("\n"))),
  };
}

// Project email: one document per thread, newest messages last.

export type MailInput = {
  id: string;
  projectId: string | null;
  projectName: string | null;
  subject: string;
  kind: string;
  status: string;
  summary: string | null;
  messages: { direction: string; from: string; sentAt: Date | null; body: string }[];
};

// Quoted replies repeat earlier messages, so each message keeps only its own words.
export function stripQuoted(body: string): string {
  const lines = body.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  for (const l of lines) {
    if (/^On .{4,200} wrote:\s*$/.test(l.trim()) || /^-{2,}\s*Original Message\s*-{2,}/i.test(l.trim()) || /^From: .+/.test(l.trim())) break;
    if (l.trim().startsWith(">")) continue;
    out.push(l);
  }
  return out.join("\n").trim();
}

export function mailDoc(t: MailInput): KnowledgeDoc {
  const body = t.messages
    .map((m) => section(`${m.direction === "in" ? "From" : m.direction === "note" ? "Note by" : "Sent by"} ${m.from}${m.sentAt ? `, ${formatTimestamp(m.sentAt)}` : ""}`, stripQuoted(m.body).slice(0, 4000)))
    .filter(Boolean)
    .join("\n\n");
  return {
    sourceType: "mail",
    sourceId: t.id,
    projectId: t.projectId,
    visibility: "team",
    title: t.subject,
    url: urls.mail(t.projectId, t.id),
    text: join(
      `Email: ${t.subject}`,
      line("Project", t.projectName),
      line("With", words(t.kind)),
      line("Status", t.status === "needs_reply" ? "Needs a reply" : t.status === "waiting" ? "Waiting on them" : "Closed"),
      section("Summary", t.summary),
      body,
    ),
  };
}

// Tasks

export type TaskInput = { id: string; projectId: string; projectName: string; title: string; notes: string | null; owner: string | null; status: string; priority: string; startDate: string | null; dueDate: string | null; phase: string | null; done: boolean; tags: string[] };

export function taskDoc(t: TaskInput): KnowledgeDoc {
  return {
    sourceType: "task",
    sourceId: t.id,
    projectId: t.projectId,
    visibility: "team",
    title: t.title,
    url: urls.task(t.projectId, t.id),
    text: join(
      `Task: ${t.title} for project ${t.projectName}`,
      line("Status", t.done ? "Done" : words(t.status)),
      line("Priority", t.priority === "normal" ? null : t.priority),
      line("Who", t.owner),
      line("Starts", date(t.startDate)),
      line("Due", date(t.dueDate)),
      line("Phase", t.phase),
      line("Tags", t.tags.join(", ")),
      section("Notes", t.notes),
    ),
  };
}

// Supplier requests and orders, with each line's delivery dates. Unit costs are left out: they are trade cost.

export type OrderInput = {
  id: string;
  projectId: string;
  projectName: string;
  supplierName: string;
  kind: string;
  status: string;
  poNumber: string | null;
  subject: string;
  sentAt: Date | null;
  lines: { room: string; item: string; product: string; sku: string | null; quantity: number; status: string; note: string | null; expectedDelivery: string | null; booked: string | null }[];
};

export function orderDoc(o: OrderInput): KnowledgeDoc {
  const what = o.kind === "order" ? `Order${o.poNumber ? ` ${o.poNumber}` : ""}` : "Availability request";
  return {
    sourceType: "order",
    sourceId: o.id,
    projectId: o.projectId,
    visibility: "team",
    title: `${what}, ${o.supplierName}`,
    url: urls.order(o.projectId, o.id),
    text: join(
      `${what} to ${o.supplierName} for project ${o.projectName}`,
      line("Subject", o.subject),
      line("Status", words(o.status)),
      line("Sent", stamp(o.sentAt)),
      section(
        "Lines",
        o.lines
          .map((l) =>
            `- ${l.item} in ${l.room}: ${l.product}${l.sku ? ` (${l.sku})` : ""} x ${l.quantity}, ${words(l.status)}${l.expectedDelivery ? `, expected ${formatDate(l.expectedDelivery)}` : ""}${l.booked ? `, delivery booked ${l.booked}` : ""}${l.note ? `. ${l.note}` : ""}`,
          )
          .join("\n"),
      ),
    ),
  };
}

// Invoices and bills: finance only.

export type InvoiceInput = { id: string; projectId: string; projectName: string; clientName: string; kind: string; status: string; title: string; number: string | null; issueDate: string; dueDate: string; totalCents: number; paidCents: number };

export function invoiceDoc(i: InvoiceInput): KnowledgeDoc {
  return {
    sourceType: "invoice",
    sourceId: i.id,
    projectId: i.projectId,
    visibility: "finance",
    title: `Invoice${i.number ? ` ${i.number}` : ""}: ${i.title}`,
    url: urls.money(i.projectId),
    text: join(
      `Client invoice ${i.number ?? ""} "${i.title}" to ${i.clientName} for project ${i.projectName}`.replace(/\s+/g, " "),
      line("Kind", words(i.kind)),
      line("Status", words(i.status)),
      line("Issued", formatDate(i.issueDate)),
      line("Due", formatDate(i.dueDate)),
      line("Total including GST", formatMoney(i.totalCents)),
      line("Paid", formatMoney(i.paidCents)),
      line("Owing", formatMoney(Math.max(0, i.totalCents - i.paidCents))),
    ),
  };
}

export type BillInput = { id: string; projectId: string; projectName: string; supplierName: string; reference: string; status: string; issueDate: string; dueDate: string; totalCents: number; paidCents: number };

export function billDoc(b: BillInput): KnowledgeDoc {
  return {
    sourceType: "bill",
    sourceId: b.id,
    projectId: b.projectId,
    visibility: "finance",
    title: `Bill ${b.reference}, ${b.supplierName}`,
    url: urls.money(b.projectId),
    text: join(
      `Supplier bill ${b.reference} from ${b.supplierName} for project ${b.projectName}`,
      line("Status", words(b.status)),
      line("Issued", formatDate(b.issueDate)),
      line("Due", formatDate(b.dueDate)),
      line("Total including GST", formatMoney(b.totalCents)),
      line("Paid", formatMoney(b.paidCents)),
      line("Owing", formatMoney(Math.max(0, b.totalCents - b.paidCents))),
    ),
  };
}

// Suppliers. Trade terms (discounts and pricing rules) go in a separate costs document.

export type SupplierInput = {
  id: string;
  name: string;
  website: string | null;
  contactName: string | null;
  orderEmail: string | null;
  phone: string | null;
  leadTimeDays: number | null;
  freightNote: string | null;
  notes: string | null;
  active: boolean;
  productCount: number;
  defaultDiscountBps: number;
  accountNumber: string | null;
  rules: { matchType: string; matchValue: string; discountBps: number }[];
};

export function supplierDocs(s: SupplierInput): KnowledgeDoc[] {
  const supplier: KnowledgeDoc = {
    sourceType: "supplier",
    sourceId: s.id,
    projectId: null,
    visibility: "catalogue",
    title: s.name,
    url: urls.supplier(s.id),
    text: join(
      `Supplier: ${s.name}`,
      line("Website", s.website),
      line("Contact", s.contactName),
      line("Order email", s.orderEmail),
      line("Phone", s.phone),
      line("Lead time", s.leadTimeDays == null ? null : `${s.leadTimeDays} days`),
      line("Freight", s.freightNote),
      line("Products in the catalogue", s.productCount),
      line("Active", s.active ? "Yes" : "No"),
      section("Notes", s.notes),
    ),
  };
  const terms: KnowledgeDoc = {
    sourceType: "supplier_terms",
    sourceId: s.id,
    projectId: null,
    visibility: "costs",
    title: `${s.name}, Trade Terms`,
    url: urls.supplier(s.id),
    text: join(
      `Trade terms with supplier ${s.name}`,
      line("Default trade discount", formatPercent(s.defaultDiscountBps)),
      line("Account number", s.accountNumber),
      section("Pricing rules", s.rules.map((r) => `- ${words(r.matchType)} "${r.matchValue}": ${formatPercent(r.discountBps)} off retail`).join("\n")),
    ),
  };
  return [supplier, terms];
}

// Help articles and Learn lessons. Written for everyone in the studio, or for clients too.

// Learn lessons: one passage per step, linking to the step. Steps only for studio admins are marked admin.

export type LessonInput = { id: string; module: string; moduleTitle: string; slug: string; title: string; caption: string; line: string | null; forDesigners: boolean };

export function lessonDoc(l: LessonInput): KnowledgeDoc {
  return {
    sourceType: "lesson",
    sourceId: l.id,
    projectId: null,
    visibility: l.forDesigners ? "team" : "admin",
    title: l.title,
    url: `/learn/${l.module}/${l.slug}`,
    text: join(`Learn lesson: ${l.title}, in ${l.moduleTitle}`, l.caption, l.line),
  };
}

export type ArticleInput = { slug: string; title: string; summary: string; text: string; forClients: boolean };

export function helpDoc(a: ArticleInput): KnowledgeDoc {
  return {
    sourceType: "help",
    sourceId: a.slug,
    projectId: null,
    visibility: a.forClients ? "client" : "team",
    title: a.title,
    url: urls.help(a.slug),
    text: join(`Help article: ${a.title}`, a.summary, a.text),
  };
}
