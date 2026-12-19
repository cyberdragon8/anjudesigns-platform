import { getKind } from "./kinds";
import { statusLabel } from "./rules";

// Small pure helpers shared by the Email Log screens and its CSV download.

export type LogParams = { q?: string; kind?: string; status?: string; project?: string; from?: string; to?: string; channel?: string; page?: string; open?: string };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export function readLogParams(raw: Record<string, string | string[] | undefined>): LogParams {
  return { q: one(raw.q), kind: one(raw.kind), status: one(raw.status), project: one(raw.project), from: one(raw.from), to: one(raw.to), channel: one(raw.channel), page: one(raw.page), open: one(raw.open) };
}

/** The address of a log page with these filters, leaving out anything empty. */
export function logHref(base: string, params: LogParams, change: Partial<LogParams> = {}): string {
  const merged = { ...params, ...change };
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) if (value) query.set(key, value);
  const text = query.toString();
  return text ? `${base}?${text}` : base;
}

export const kindName = (id: string) => getKind(id)?.name ?? id;

const relatedLabels: Record<string, string> = {
  thread: "Mail Conversation",
  message: "Message",
  signature_request: "Signing Request",
  agreement: "Agreement",
  invoice: "Invoice",
  presentation: "Presentation",
  supplier_request: "Supplier Request",
  calendar_event: "Calendar Event",
  card_payment: "Card Payment",
  support_request: "Support Request",
  lead: "Lead",
};
export const relatedLabel = (type: string | null) => (type ? (relatedLabels[type] ?? type) : null);

// A cell that starts with a formula character is given a leading apostrophe, so a spreadsheet shows it as text.
const cell = (value: string | number | null | undefined) => {
  const text = value == null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export type CsvRow = { createdAt: Date; channel: string; kind: string; messageClass: string; toAddresses: string[]; toAddress: string; ccCount: number; subject: string; projectName: string | null; status: string; skipReason: string | null; error: string | null; providerId: string | null; triggeredByName: string | null };

export function logCsv(rows: CsvRow[]): string {
  const head = ["Date (UTC)", "Channel", "Kind", "Class", "To", "Copied To", "Subject", "Project", "Status", "Error", "Provider Id", "Sent By"];
  const lines = rows.map((r) =>
    [
      r.createdAt.toISOString(),
      r.channel === "sms" ? "Text" : "Email",
      kindName(r.kind),
      r.messageClass === "optional" ? "Optional" : "Service",
      r.toAddresses.length ? r.toAddresses.join("; ") : r.toAddress,
      r.ccCount,
      r.subject,
      r.projectName ?? "",
      statusLabel(r.status, r.skipReason),
      r.error ?? "",
      r.providerId ?? "",
      r.triggeredByName ?? "Sent Automatically",
    ]
      .map(cell)
      .join(","),
  );
  return [head.join(","), ...lines].join("\r\n");
}
