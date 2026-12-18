import { csvAmount, csvLine } from "./figures";
import { brisbaneDate, daysBetween, daysInMonth, isoDate, shiftMonth } from "./periods";

// The sums behind the Cash Flow Forecast: what is expected in and out, bucketed by week or month, with a running
// balance and its lowest point. Pure functions on YYYY-MM-DD text and integer cents, so the page, the CSV, the
// dashboard summary and the tests all share them. Weeks start on Monday, by the calendar in Brisbane.

export type Likelihood = "likely" | "unsure" | "unlikely";
export const likelihoods: { value: Likelihood; label: string }[] = [
  { value: "likely", label: "Likely" },
  { value: "unsure", label: "Unsure" },
  { value: "unlikely", label: "Unlikely" },
];
export const likelihoodLabel = (value: Likelihood | null | undefined) => likelihoods.find((l) => l.value === value)?.label ?? "Likely";
export const asLikelihood = (value: unknown): Likelihood | null => (value === "likely" || value === "unsure" || value === "unlikely" ? value : null);

export type FlowKind = "invoice" | "draft_invoice" | "still_to_invoice" | "design_fee" | "variation" | "supplier_deposit" | "supplier_balance" | "bill";
export const flowKindLabels: Record<FlowKind, string> = {
  invoice: "Client Invoice",
  draft_invoice: "Draft Invoice",
  still_to_invoice: "Still to Invoice",
  design_fee: "Design Fee",
  variation: "Approved Variation",
  supplier_deposit: "Supplier Deposit",
  supplier_balance: "Supplier Balance",
  bill: "Supplier Bill",
};

export type FlowItem = {
  /** Stable, such as "invoice:<id>", so rows keep their place and the CSV can be matched to the screen. */
  id: string;
  direction: "in" | "out";
  kind: FlowKind;
  label: string;
  projectId: string;
  projectName: string;
  amountCents: number;
  /** When the money is expected to move. Null when nobody knows yet. */
  date: string | null;
  /** The date on the document itself, when that differs from when the money is expected. */
  dueDate?: string | null;
  href: string;
  /** Set on client invoices, so the page can offer an expected date and a likelihood. */
  invoiceId?: string;
  likelihood?: Likelihood | null;
};

const DAY = 86_400_000;
export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** Today's date in Brisbane, whatever time zone the server runs in. */
export const brisbaneToday = (now: Date = new Date()) => brisbaneDate(now);

/** The Monday that starts the week a day is in. */
export function weekStart(date: string) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((day + 6) % 7));
}

const shortMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const longMonths = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dayMonth = (date: string) => `${Number(date.slice(8, 10))} ${shortMonths[Number(date.slice(5, 7)) - 1]}`;

export type Bucket = { key: string; from: string; to: string; label: string; short: string };

/** The weeks of the forecast, starting with the week today is in. Thirteen weeks is one quarter. */
export function weekBuckets(today: string, count = 13): Bucket[] {
  const first = weekStart(today);
  return Array.from({ length: count }, (_, i) => {
    const from = addDays(first, i * 7);
    const to = addDays(from, 6);
    return { key: from, from, to, label: `Week of ${dayMonth(from)}`, short: dayMonth(from) };
  });
}

/** The months of the forecast, starting with the month today is in. */
export function monthBuckets(today: string, count = 6): Bucket[] {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return Array.from({ length: count }, (_, i) => {
    const m = shiftMonth(year, month, i);
    const from = isoDate(m.year, m.month, 1);
    return { key: from.slice(0, 7), from, to: isoDate(m.year, m.month, daysInMonth(m.year, m.month)), label: `${longMonths[m.month - 1]} ${m.year}`, short: shortMonths[m.month - 1] };
  });
}

// ---------- Receivables ----------

export type ReceivableInput = { dueDate: string; expectedDate?: string | null; likelihood?: Likelihood | null };
export type ReceivableOutcome = {
  /** The day the money is expected. An overdue invoice with no expected date is expected today. */
  date: string;
  overdue: boolean;
  counted: boolean;
  /** Why it is left out, in a few words, or null when it is counted. */
  leftOut: string | null;
};

/**
 * When an unpaid client invoice is expected to be paid, and whether the forecast counts it. An invoice not yet due
 * is expected on its due date. An overdue one is expected on the date the studio gave, otherwise now. Likely is
 * counted, Unlikely never is, and Unsure is counted only when the person looking has asked for that.
 */
export function resolveReceivable(input: ReceivableInput, today: string, options: { countUnsure?: boolean } = {}): ReceivableOutcome {
  const overdue = input.dueDate < today;
  const likelihood = input.likelihood ?? "likely";
  const date = input.expectedDate && (overdue || input.expectedDate > input.dueDate) ? input.expectedDate : input.dueDate;
  if (!overdue) return { date, overdue, counted: true, leftOut: null };
  if (likelihood === "unlikely") return { date, overdue, counted: false, leftOut: "Marked Unlikely" };
  if (likelihood === "unsure" && !options.countUnsure) return { date, overdue, counted: false, leftOut: "Marked Unsure" };
  return { date, overdue, counted: true, leftOut: null };
}

// ---------- Supplier payments and bills ----------

/**
 * An order that has a supplier bill is forecast from the bill, which carries the supplier's own total and due date.
 * Its deposit and balance from the order are dropped, so nothing is counted twice.
 */
export function withoutBilledOrders<T extends { requestId: string }>(orderPayments: T[], billedRequestIds: Iterable<string | null | undefined>): T[] {
  const billed = new Set([...billedRequestIds].filter((id): id is string => Boolean(id)));
  return orderPayments.filter((p) => !billed.has(p.requestId));
}

// ---------- Opening balance ----------

export type OpeningBalance = { cents: number; date: string };

/**
 * The balance to start the forecast from: what the studio entered, moved on by every payment recorded after that
 * day up to today. Null when the studio has not entered one, and the forecast then shows a running net from zero.
 */
export function balanceToday(opening: OpeningBalance | null, movements: { direction: "in" | "out"; date: string; amountCents: number }[], today: string): number | null {
  if (!opening) return null;
  return movements.filter((m) => m.date > opening.date && m.date <= today).reduce((sum, m) => sum + (m.direction === "in" ? m.amountCents : -m.amountCents), opening.cents);
}

// ---------- The forecast ----------

export type PlacedItem = FlowItem & { late: boolean };
export type ForecastBucket = Bucket & {
  inCents: number;
  outCents: number;
  netCents: number;
  /** The running balance at the end of the bucket. */
  closingCents: number;
  items: PlacedItem[];
  lowest: boolean;
};

export type Forecast = {
  view: "weeks" | "months";
  today: string;
  /** True when the studio entered an opening balance, so closing figures are a bank balance and not just a running net. */
  hasOpening: boolean;
  startCents: number;
  buckets: ForecastBucket[];
  lowest: { key: string; label: string; cents: number } | null;
  /** Items with no date yet. Never part of the balance. */
  undated: FlowItem[];
  /** Dated after the last bucket. */
  later: FlowItem[];
  /** Overdue receivables marked Unsure or Unlikely. */
  leftOut: (FlowItem & { reason: string })[];
  totals: { inCents: number; outCents: number; netCents: number; lateInCents: number; lateOutCents: number; undatedInCents: number; undatedOutCents: number };
};

const byDateThenLabel = (a: FlowItem, b: FlowItem) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || (a.direction === b.direction ? 0 : a.direction === "in" ? -1 : 1) || a.label.localeCompare(b.label) || a.id.localeCompare(b.id);
const sum = (items: { amountCents: number }[]) => items.reduce((total, i) => total + i.amountCents, 0);

/**
 * Places every item in its week or month. Anything dated before today is late: it has not happened yet, so it is
 * carried into the current bucket and marked. Undated items and those past the horizon are listed on their own.
 */
export function buildForecast(input: { items: FlowItem[]; today: string; view?: "weeks" | "months"; count?: number; startCents?: number | null; countUnsure?: boolean; projectId?: string | null }): Forecast {
  const view = input.view ?? "weeks";
  const frames = view === "months" ? monthBuckets(input.today, input.count ?? 6) : weekBuckets(input.today, input.count ?? 13);
  const horizon = frames.at(-1)!.to;
  const items = input.items.filter((i) => i.amountCents !== 0 && (!input.projectId || i.projectId === input.projectId));

  const placed = new Map<string, PlacedItem[]>(frames.map((f) => [f.key, []]));
  const undated: FlowItem[] = [];
  const later: FlowItem[] = [];
  const leftOut: (FlowItem & { reason: string })[] = [];

  for (const raw of items) {
    let item = raw;
    if (raw.kind === "invoice" && raw.dueDate) {
      const outcome = resolveReceivable({ dueDate: raw.dueDate, expectedDate: raw.date !== raw.dueDate ? raw.date : null, likelihood: raw.likelihood }, input.today, { countUnsure: input.countUnsure });
      if (!outcome.counted) {
        leftOut.push({ ...raw, reason: outcome.leftOut ?? "Left Out" });
        continue;
      }
      item = { ...raw, date: outcome.date };
    }
    if (item.date == null) {
      undated.push(item);
      continue;
    }
    if (item.date > horizon) {
      later.push(item);
      continue;
    }
    const late = item.date < input.today;
    const frame = late ? frames[0] : frames.find((f) => item.date! >= f.from && item.date! <= f.to) ?? frames[0];
    placed.get(frame.key)!.push({ ...item, late });
  }

  const startCents = input.startCents ?? 0;
  let running = startCents;
  const buckets: ForecastBucket[] = frames.map((frame) => {
    const list = placed.get(frame.key)!.sort((a, b) => Number(b.late) - Number(a.late) || byDateThenLabel(a, b));
    const inCents = sum(list.filter((i) => i.direction === "in"));
    const outCents = sum(list.filter((i) => i.direction === "out"));
    running += inCents - outCents;
    return { ...frame, inCents, outCents, netCents: inCents - outCents, closingCents: running, items: list, lowest: false };
  });

  // The lowest point is the earliest bucket with the smallest closing balance.
  let low: ForecastBucket | null = null;
  for (const b of buckets) if (!low || b.closingCents < low.closingCents) low = b;
  if (low) low.lowest = true;

  const all = buckets.flatMap((b) => b.items);
  const inCents = sum(all.filter((i) => i.direction === "in"));
  const outCents = sum(all.filter((i) => i.direction === "out"));
  return {
    view,
    today: input.today,
    hasOpening: input.startCents != null,
    startCents,
    buckets,
    lowest: low ? { key: low.key, label: low.label, cents: low.closingCents } : null,
    undated: undated.sort(byDateThenLabel),
    later: later.sort(byDateThenLabel),
    leftOut: leftOut.sort(byDateThenLabel),
    totals: {
      inCents,
      outCents,
      netCents: inCents - outCents,
      lateInCents: sum(all.filter((i) => i.late && i.direction === "in")),
      lateOutCents: sum(all.filter((i) => i.late && i.direction === "out")),
      undatedInCents: sum(undated.filter((i) => i.direction === "in")),
      undatedOutCents: sum(undated.filter((i) => i.direction === "out")),
    },
  };
}

// ---------- Next Four Weeks ----------

export type NextFourWeeks = {
  hasOpening: boolean;
  startCents: number;
  inCents: number;
  outCents: number;
  netCents: number;
  endCents: number;
  lowest: { label: string; cents: number } | null;
  lateInCents: number;
  weeks: { key: string; label: string; inCents: number; outCents: number; netCents: number; closingCents: number }[];
};

/** The first four weeks of a weekly forecast, for the dashboard. */
export function nextFourWeeks(forecast: Forecast): NextFourWeeks {
  const weeks = forecast.buckets.slice(0, 4);
  const inCents = weeks.reduce((s, w) => s + w.inCents, 0);
  const outCents = weeks.reduce((s, w) => s + w.outCents, 0);
  let low: ForecastBucket | null = null;
  for (const w of weeks) if (!low || w.closingCents < low.closingCents) low = w;
  return {
    hasOpening: forecast.hasOpening,
    startCents: forecast.startCents,
    inCents,
    outCents,
    netCents: inCents - outCents,
    endCents: weeks.at(-1)?.closingCents ?? forecast.startCents,
    lowest: low ? { label: low.label, cents: low.closingCents } : null,
    lateInCents: weeks.flatMap((w) => w.items).filter((i) => i.late && i.direction === "in").reduce((s, i) => s + i.amountCents, 0),
    weeks: weeks.map((w) => ({ key: w.key, label: w.label, inCents: w.inCents, outCents: w.outCents, netCents: w.netCents, closingCents: w.closingCents })),
  };
}

// ---------- CSV ----------

/** The forecast as a spreadsheet: one summary row per bucket, then every item. Money out is a negative amount. */
export function forecastCsv(forecast: Forecast, studioName: string): string[] {
  const balance = forecast.hasOpening ? "Balance" : "Running Net";
  const signed = (i: FlowItem) => csvAmount(i.direction === "in" ? i.amountCents : -i.amountCents);
  const row = (bucket: string, i: FlowItem, note: string) => csvLine([bucket, i.date ?? "", i.direction === "in" ? "Money In" : "Money Out", flowKindLabels[i.kind], i.label, i.projectName, signed(i), i.dueDate ?? "", note]);
  return [
    csvLine([`Cash flow forecast for ${studioName}, from ${forecast.today}, by ${forecast.view === "months" ? "month" : "week"}. A forecast from what is recorded here, not a bank statement.`]),
    "",
    csvLine([forecast.view === "months" ? "Month" : "Week", "From", "To", "Money In", "Money Out", "Net", balance, "Lowest Point"]),
    ...forecast.buckets.map((b) => csvLine([b.label, b.from, b.to, csvAmount(b.inCents), csvAmount(b.outCents), csvAmount(b.netCents), csvAmount(b.closingCents), b.lowest ? "Yes" : ""])),
    "",
    csvLine([forecast.view === "months" ? "Month" : "Week", "Expected", "Direction", "Kind", "Item", "Project", "Amount", "Due", "Note"]),
    ...forecast.buckets.flatMap((b) => b.items.map((i) => row(b.label, i, i.late ? "Late" : ""))),
    ...forecast.later.map((i) => row("Later", i, "")),
    ...forecast.undated.map((i) => row("Undated", i, "No date yet")),
    ...forecast.leftOut.map((i) => row("Not Counted", i, i.reason)),
  ];
}

/** How late an item is, in words, for the table. */
export function lateText(date: string, today: string) {
  const days = daysBetween(date, today);
  return days <= 0 ? "" : days === 1 ? "1 day late" : `${days} days late`;
}

/** The working day a number of business days before a date, skipping weekends. For a design fee balance due before the start. */
export function businessDaysBefore(date: string, days: number) {
  let cursor = date;
  let left = Math.max(0, Math.round(days));
  while (left > 0) {
    cursor = addDays(cursor, -1);
    const day = new Date(`${cursor}T00:00:00Z`).getUTCDay();
    if (day !== 0 && day !== 6) left--;
  }
  return cursor;
}
