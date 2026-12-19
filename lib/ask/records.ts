// Small pure pieces of the assistant's tools: how a found passage is handed to the model, which tasks a question
// is about, and the finance summary. Pure, so they are unit tested.

import { formatDate } from "@/lib/format";
import { sourceTypeLabels, type AssistantSource, type KnowledgeHit } from "@/lib/knowledge/types";
import { formatMoney } from "@/lib/pricing/money";

// How much of each passage the model reads. Passages are about 600 tokens, so this rarely cuts.
const PASSAGE_CHARS = 2800;

export function hitForModel(h: KnowledgeHit) {
  return { kind: sourceTypeLabels[h.sourceType] ?? h.sourceType, title: h.title, project: h.projectName, href: h.url, text: h.text.slice(0, PASSAGE_CHARS) };
}

/** The source card for a found passage. */
export const sourceOf = (h: KnowledgeHit): AssistantSource => ({ id: `${h.sourceType}:${h.sourceId}`, type: h.sourceType, title: h.title, url: h.url, project: h.projectName });

/** The cards for a set of passages, one per record, in order. */
export function sourcesOf(hits: KnowledgeHit[]): AssistantSource[] {
  const seen = new Set<string>();
  const out: AssistantSource[] = [];
  for (const h of hits) {
    const s = sourceOf(h);
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    out.push(s);
  }
  return out;
}

const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export function taskMatches(t: { dueDate: string | null }, today: string, f: { overdue?: boolean; dueWithinDays?: number }): boolean {
  if (f.overdue && !(t.dueDate && t.dueDate < today)) return false;
  if (f.dueWithinDays != null && !(t.dueDate && t.dueDate <= addDays(today, f.dueWithinDays))) return false;
  return true;
}

type Money = { id: string; projectId: string; status: string; dueDate: string; totalCents: number; amountPaidCents: number };

export function financeFigures(input: {
  invoices: (Money & { title: string; clientName: string; xeroNumber: string | null })[];
  bills: (Money & { supplierName: string; supplierReference: string })[];
  projectNames: Map<string, string>;
  projectId: string | null;
  today: string;
}) {
  const { today } = input;
  const open = <T extends Money>(rows: T[]) => rows.filter((r) => (!input.projectId || r.projectId === input.projectId) && !["draft", "voided", "paid"].includes(r.status) && r.totalCents - r.amountPaidCents > 0);
  const owing = (r: Money) => r.totalCents - r.amountPaidCents;
  const sum = (rows: Money[]) => rows.reduce((n, r) => n + owing(r), 0);
  const invoices = open(input.invoices).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const bills = open(input.bills).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const overdueInvoices = invoices.filter((r) => r.dueDate < today);
  const overdueBills = bills.filter((r) => r.dueDate < today);
  const href = (projectId: string) => `/projects/${projectId}/money`;
  return {
    clientsOwe: formatMoney(sum(invoices)),
    clientsOweOverdue: formatMoney(sum(overdueInvoices)),
    openInvoices: invoices.length,
    overdueInvoices: overdueInvoices.length,
    studioOwesSuppliers: formatMoney(sum(bills)),
    studioOwesSuppliersOverdue: formatMoney(sum(overdueBills)),
    openBills: bills.length,
    overdueBills: overdueBills.length,
    invoices: invoices.slice(0, 20).map((r) => ({ invoice: r.xeroNumber ?? r.title, client: r.clientName, project: input.projectNames.get(r.projectId) ?? null, owing: formatMoney(owing(r)), due: formatDate(r.dueDate), overdue: r.dueDate < today, href: href(r.projectId) })),
    bills: bills.slice(0, 20).map((r) => ({ bill: r.supplierReference, supplier: r.supplierName, project: input.projectNames.get(r.projectId) ?? null, owing: formatMoney(owing(r)), due: formatDate(r.dueDate), overdue: r.dueDate < today, href: href(r.projectId) })),
    financeHref: "/finance",
  };
}
