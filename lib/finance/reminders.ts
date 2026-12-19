import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/pricing/money";
import { addDays } from "./cashflow";
import { holidayName, isWeekend } from "./holidays";
import { daysBetween } from "./periods";

// Payment reminders for client invoices: the schedule, the quiet rules, the wording and the key that stops a
// reminder being sent twice. Pure functions on YYYY-MM-DD text, so the daily job, the screens and the tests agree.

export type ReminderStepKey = "before_due" | "on_due" | "overdue_7" | "overdue_14" | "final";
export type ReminderStep = { key: ReminderStepKey; label: string; when: string; offsetDays: number; enabled: boolean; subject: string; body: string };

/** Days between reminders on one invoice, and how long to stay quiet after a payment. */
export const MIN_DAYS_BETWEEN = 3;
export const QUIET_DAYS_AFTER_PAYMENT = 2;

const signOff = "\n\nThank you,\n{studio.name}";

export const defaultReminderSteps: ReminderStep[] = [
  {
    key: "before_due",
    label: "Friendly Reminder",
    when: "3 days before the due date",
    offsetDays: -3,
    enabled: true,
    subject: "A Friendly Reminder: Invoice {invoice.number} Is Due on {invoice.dueDate}",
    body: `Hi {client.firstName},\n\nA quick reminder that invoice {invoice.number} for {invoice.amount} is due on {invoice.dueDate}. If you have already paid, thank you, and please ignore this note.${signOff}`,
  },
  {
    key: "on_due",
    label: "Due Today",
    when: "On the due date",
    offsetDays: 0,
    enabled: true,
    subject: "Invoice {invoice.number} Is Due Today",
    body: `Hi {client.firstName},\n\nInvoice {invoice.number} for {invoice.amount} is due today, {invoice.dueDate}. The details and ways to pay are below.${signOff}`,
  },
  {
    key: "overdue_7",
    label: "First Overdue Reminder",
    when: "7 days overdue",
    offsetDays: 7,
    enabled: true,
    subject: "Invoice {invoice.number} Is Now Overdue",
    body: `Hi {client.firstName},\n\nInvoice {invoice.number} for {invoice.amount} was due on {invoice.dueDate} and is now {days.overdue} days overdue. Could you let us know when we can expect payment? If it is already on its way, thank you.${signOff}`,
  },
  {
    key: "overdue_14",
    label: "Second Overdue Reminder",
    when: "14 days overdue",
    offsetDays: 14,
    enabled: true,
    subject: "Second Reminder: Invoice {invoice.number} Is {days.overdue} Days Overdue",
    body: `Hi {client.firstName},\n\nWe have not yet received payment for invoice {invoice.number}. {invoice.amount} was due on {invoice.dueDate}, {days.overdue} days ago. Please arrange payment, or reply to this email if there is anything we should know.${signOff}`,
  },
  {
    key: "final",
    label: "Final Notice",
    when: "30 days overdue",
    offsetDays: 30,
    enabled: true,
    subject: "Final Notice: Invoice {invoice.number}",
    body: `Hi {client.firstName},\n\nThis is a final notice for invoice {invoice.number}. {invoice.amount} was due on {invoice.dueDate} and is now {days.overdue} days overdue. Please pay in full, or contact us today to talk it through.${signOff}`,
  },
];

export const stepLabel = (key: string) => defaultReminderSteps.find((s) => s.key === key)?.label ?? "Reminder";
export const isStepKey = (value: unknown): value is ReminderStepKey => defaultReminderSteps.some((s) => s.key === value);

/** The studio's saved steps laid over the defaults. Offsets and names are fixed. Only on or off and the wording are saved. */
export function reminderStepsFrom(stored: { key: string; enabled?: boolean; subject?: string; body?: string }[] | null | undefined): ReminderStep[] {
  return defaultReminderSteps.map((step) => {
    const saved = stored?.find((s) => s.key === step.key);
    if (!saved) return step;
    return { ...step, enabled: saved.enabled !== false, subject: saved.subject?.trim() || step.subject, body: saved.body?.trim() || step.body };
  });
}

export type ReminderSettings = { enabled: boolean; steps: ReminderStep[]; copyTo: string[]; bankDetails: string; saved: boolean };
export const defaultReminderSettings: ReminderSettings = { enabled: false, steps: defaultReminderSteps, copyTo: [], bankDetails: "", saved: false };

// ---------- Merge fields ----------

export const mergeFields = [
  { key: "client.firstName", meaning: "The client's first name" },
  { key: "invoice.number", meaning: "The invoice number" },
  { key: "invoice.amount", meaning: "The amount still owing" },
  { key: "invoice.dueDate", meaning: "The date payment was due" },
  { key: "days.overdue", meaning: "How many days past due" },
  { key: "pay.link", meaning: "Where to pay online" },
  { key: "studio.name", meaning: "Your studio's name" },
] as const;
export type MergeFieldKey = (typeof mergeFields)[number]["key"];
export type MergeValues = Record<MergeFieldKey, string>;

const fieldPattern = /\{([a-zA-Z]+\.[a-zA-Z]+)\}/g;

/** Any {field} in the text that is not one of the merge fields, so the form can point it out. */
export function unknownMergeFields(text: string): string[] {
  const known = new Set<string>(mergeFields.map((f) => f.key));
  return [...new Set([...text.matchAll(fieldPattern)].map((m) => m[1]).filter((name) => !known.has(name)))];
}

/** Puts the values into the wording. A field with no value is left empty, and anything unknown is left as typed. */
export function renderTemplate(text: string, values: MergeValues): string {
  return text.replace(fieldPattern, (whole, name: string) => (name in values ? values[name as MergeFieldKey] : whole)).replace(/[ \t]+\n/g, "\n").trim();
}

/** A person's first name. A couple such as "Sam and Alex Reed" keeps both first names. */
export function firstNameOf(name: string | null | undefined): string {
  const clean = (name ?? "").trim();
  if (!clean) return "there";
  const couple = clean.match(/^(\S+)\s+(?:and|&)\s+(\S+)/i);
  if (couple) return `${couple[1]} and ${couple[2]}`;
  return clean.split(/\s+/)[0];
}

export function mergeValues(input: { clientName: string | null; invoiceNumber: string | null; invoiceTitle: string; owingCents: number; dueDate: string; today: string; payLink: string | null; studioName: string }): MergeValues {
  return {
    "client.firstName": firstNameOf(input.clientName),
    "invoice.number": input.invoiceNumber || input.invoiceTitle,
    "invoice.amount": formatMoney(input.owingCents),
    "invoice.dueDate": formatDate(input.dueDate),
    "days.overdue": String(Math.max(0, daysBetween(input.dueDate, input.today))),
    "pay.link": input.payLink ?? "",
    "studio.name": input.studioName,
  };
}

// ---------- The schedule ----------

export type ReminderInvoice = {
  id: string;
  status: string;
  /** Xero's own status. An invoice still a draft in Xero has not reached the client. */
  xeroStatus?: string | null;
  dueDate: string;
  totalCents: number;
  amountPaidCents: number;
  clientEmail: string | null;
};

/** What has already happened on an invoice: reminders sent, steps skipped, and any still going out. */
export type ReminderRecord = { stepKey: string; status: string; sentOn: string };

export type ReminderHold = "paused_invoice" | "paused_client" | "disputed";

export type ReminderDecision =
  | { action: "send"; step: ReminderStep; sequence: number }
  | { action: "wait"; step: ReminderStep; reason: string }
  | { action: "none"; reason: string };

const handled = (r: ReminderRecord) => r.status === "sent" || r.status === "skipped" || r.status === "sending";

export const sentReminders = (records: ReminderRecord[]) => records.filter((r) => r.status === "sent").sort((a, b) => a.sentOn.localeCompare(b.sentOn));

/** Why reminders are not running for an invoice at all, or null when they can. */
export function reminderBlock(invoice: ReminderInvoice, hold: ReminderHold | null): string | null {
  if (invoice.status === "paid" || invoice.totalCents - invoice.amountPaidCents <= 0) return "Paid";
  if (invoice.status === "voided") return "Voided";
  if (invoice.status === "draft") return "Still a draft";
  if (invoice.xeroStatus === "DRAFT") return "Still a draft in the accounting system";
  if (hold === "disputed") return "Disputed";
  if (hold === "paused_invoice") return "Paused for this invoice";
  if (hold === "paused_client") return "Paused for this client";
  if (!invoice.clientEmail) return "The client has no email address";
  return null;
}

/**
 * The step an invoice is up to on a given day: the latest step that is switched on and whose day has arrived.
 * Earlier steps that were never sent are passed over, so a client never gets a backlog.
 */
export function currentStep(steps: ReminderStep[], dueDate: string, day: string): ReminderStep | null {
  const reached = steps.filter((s) => s.enabled && addDays(dueDate, s.offsetDays) <= day).sort((a, b) => a.offsetDays - b.offsetDays);
  return reached.at(-1) ?? null;
}

/**
 * What to do about one invoice on one day. Send means every rule passed. Wait means a step is due but a quiet
 * rule holds it today, and it goes on the next day the rules allow. None means nothing is due.
 */
export function decideReminder(input: { invoice: ReminderInvoice; steps: ReminderStep[]; records: ReminderRecord[]; hold: ReminderHold | null; lastPaymentOn: string | null; day: string }): ReminderDecision {
  const { invoice, records, day } = input;
  const block = reminderBlock(invoice, input.hold);
  if (block) return { action: "none", reason: block };
  if (records.some((r) => r.stepKey === "final" && handled(r))) return { action: "none", reason: "The final notice has gone" };
  const step = currentStep(input.steps, invoice.dueDate, day);
  if (!step) return { action: "none", reason: "Nothing is due yet" };
  if (records.some((r) => r.stepKey === step.key && handled(r))) return { action: "none", reason: `${step.label} is done` };

  const holiday = holidayName(day);
  if (isWeekend(day)) return { action: "wait", step, reason: "Weekend" };
  if (holiday) return { action: "wait", step, reason: `Public holiday: ${holiday}` };
  if (input.lastPaymentOn && daysBetween(input.lastPaymentOn, day) >= 0 && daysBetween(input.lastPaymentOn, day) <= QUIET_DAYS_AFTER_PAYMENT) return { action: "wait", step, reason: "A payment was recorded in the last 2 days" };
  const sent = sentReminders(records);
  const last = sent.at(-1);
  if (last && daysBetween(last.sentOn, day) < MIN_DAYS_BETWEEN) return { action: "wait", step, reason: "A reminder went in the last 3 days" };
  return { action: "send", step, sequence: sent.length + 1 };
}

export type NextReminder = { step: ReminderStep; date: string; sequence: number; waitingBecause: string | null };

/**
 * The next reminder an invoice will get, and the day, by running the rules forward one day at a time. Null when
 * nothing more will be sent. Looks far enough ahead to reach the final notice from before the due date.
 */
export function nextReminder(input: { invoice: ReminderInvoice; steps: ReminderStep[]; records: ReminderRecord[]; hold: ReminderHold | null; lastPaymentOn: string | null; today: string }, horizonDays = 75): NextReminder | null {
  let waitingBecause: string | null = null;
  for (let i = 0; i <= horizonDays; i++) {
    const day = addDays(input.today, i);
    const decision = decideReminder({ ...input, day });
    if (decision.action === "send") return { step: decision.step, date: day, sequence: decision.sequence, waitingBecause };
    if (decision.action === "wait" && i === 0) waitingBecause = decision.reason;
    if (decision.action === "none" && i === 0 && decision.reason !== "Nothing is due yet" && !decision.reason.endsWith("is done")) return null;
  }
  return null;
}

/** One reminder per invoice per step, ever. The daily job can run again and again and send nothing twice. */
export const reminderKey = (invoiceId: string, stepKey: string) => `${invoiceId}:${stepKey}`;
/** Send Now after the whole schedule has run still sends, at most once a day. */
export const manualReminderKey = (invoiceId: string, day: string) => `${invoiceId}:manual:${day}`;

/** "Reminder 2 Sent 12 Jan", for the timeline on the Money page. */
export function timelineText(record: { status: string; sequence: number | null; stepKey: string; sentOn: string; manual?: boolean; error?: string | null }): string {
  const day = formatDate(record.sentOn).replace(/ \d{4}$/, "");
  // Held back by the email rules, such as "Not Sent, Unsubscribed". Different from a step someone chose to skip.
  if (record.status === "skipped" && record.error?.startsWith("Not Sent")) return `${stepLabel(record.stepKey)} ${record.error} ${day}`;
  if (record.status === "skipped") return `${stepLabel(record.stepKey)} Skipped ${day}`;
  if (record.status === "failed") return `${stepLabel(record.stepKey)} Could Not Be Sent ${day}`;
  if (record.status === "sending") return `${stepLabel(record.stepKey)} Sending ${day}`;
  return `Reminder ${record.sequence ?? ""} Sent ${day}${record.stepKey === "final" ? ", Final Notice" : ""}`.replace(/\s+/g, " ");
}

// ---------- The email ----------

export type ReminderEmail = { subject: string; text: string; paragraphs: string[]; summary: { label: string; value: string }[]; payLink: string | null; onlineUrl: string | null; bankDetails: string | null };

/** The whole reminder, ready to send or to preview: the studio's wording, then the invoice summary and ways to pay. */
export function composeReminder(input: {
  step: ReminderStep;
  values: MergeValues;
  invoice: { title: string; number: string | null; totalCents: number; amountPaidCents: number; dueDate: string };
  projectName: string;
  payLink: string | null;
  onlineUrl: string | null;
  bankDetails: string | null;
}): ReminderEmail {
  const subject = renderTemplate(input.step.subject, input.values).replace(/\s+/g, " ");
  const body = renderTemplate(input.step.body, input.values);
  const owing = input.invoice.totalCents - input.invoice.amountPaidCents;
  const summary = [
    { label: "Invoice", value: input.invoice.number ? `${input.invoice.number}, ${input.invoice.title}` : input.invoice.title },
    { label: "Project", value: input.projectName },
    { label: "Invoice Total", value: formatMoney(input.invoice.totalCents) },
    ...(input.invoice.amountPaidCents > 0 ? [{ label: "Paid So Far", value: formatMoney(input.invoice.amountPaidCents) }] : []),
    { label: "Amount Owing", value: formatMoney(owing) },
    { label: "Due", value: formatDate(input.invoice.dueDate) },
  ];
  const bank = input.bankDetails?.trim() || null;
  const text = [
    body,
    summary.map((s) => `${s.label}: ${s.value}`).join("\n"),
    input.payLink ? `Pay by card: ${input.payLink}` : null,
    input.onlineUrl ? `View the invoice online: ${input.onlineUrl}` : null,
    bank ? `Pay by bank transfer:\n${bank}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");
  return { subject, text, paragraphs: body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean), summary, payLink: input.payLink, onlineUrl: input.onlineUrl, bankDetails: bank };
}
