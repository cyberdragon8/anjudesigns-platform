import { GST_RATE_BPS, formatMoney } from "@/lib/pricing/money";

// The sums behind time tracking: how much of a design fee has been used, what out of scope time is worth, and
// which revision rounds are billable. Pure functions, whole minutes and integer cents, so tests cover all of it.

export const timeCategories = [
  { value: "design", label: "Design" },
  { value: "sourcing", label: "Sourcing" },
  { value: "client_meeting", label: "Client Meeting" },
  { value: "site_visit", label: "Site Visit" },
  { value: "admin", label: "Admin" },
  { value: "revision", label: "Revision" },
  { value: "additional_work", label: "Additional Work" },
] as const;
export type TimeCategory = (typeof timeCategories)[number]["value"];
export const categoryLabel = (value: string) => timeCategories.find((c) => c.value === value)?.label ?? value;

export const DEFAULT_HOURLY_RATE_CENTS = 20_000;
export const DEFAULT_REVISION_ROUNDS = 2;
// A single entry can be at most a full day.
export const MAX_ENTRY_MINUTES = 24 * 60;

// Reads time as people type it: "1.5" and "1.5h" are hours, "1:30" is hours and minutes, "90m" is minutes,
// and "1h 30m" is both. Returns whole minutes, or null when the text is not a time from 1 minute to 24 hours.
export function parseDuration(input: string | null | undefined): number | null {
  const text = (input ?? "").trim().toLowerCase();
  if (!text) return null;
  let minutes: number | null = null;
  const clock = text.match(/^(\d{1,2}):([0-5]\d)$/);
  const both = text.match(/^(\d{1,2})\s*h(?:ours?|rs?)?\s*(\d{1,2})\s*m(?:in(?:ute)?s?)?$/);
  const mins = text.match(/^(\d{1,4})\s*m(?:in(?:ute)?s?)?$/);
  const hours = text.match(/^(\d{1,2}(?:\.\d{1,2})?|\.\d{1,2})\s*(?:h(?:ours?|rs?)?)?$/);
  if (clock) minutes = Number(clock[1]) * 60 + Number(clock[2]);
  else if (both) minutes = Number(both[1]) * 60 + Number(both[2]);
  else if (mins) minutes = Number(mins[1]);
  else if (hours) minutes = Math.round(Number(hours[1]) * 60);
  return minutes != null && minutes >= 1 && minutes <= MAX_ENTRY_MINUTES ? minutes : null;
}

// "1 h 30 min", "45 min", "2 h".
export function formatDuration(minutes: number): string {
  const whole = Math.max(0, Math.round(minutes));
  const h = Math.floor(whole / 60);
  const m = whole % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

// Hours as a plain decimal for sentences and form fields: 90 minutes is "1.5".
export const hoursText = (minutes: number) => String(Number((minutes / 60).toFixed(2)));

// Whole minutes a timer has run, at least one so a quick start and stop is still recorded.
export function elapsedMinutes(startedAt: Date, now: Date = new Date()): number {
  return Math.min(MAX_ENTRY_MINUTES, Math.max(1, Math.round((now.getTime() - startedAt.getTime()) / 60_000)));
}

// What time is worth at an hourly rate, before GST.
export const billableValue = (minutes: number, rateCents: number) => Math.round((minutes * rateCents) / 60);

// Adds GST to an amount that does not include it. A studio that is not registered charges none.
export function plusGst(exGst: number, gstRegistered: boolean): { exGst: number; gst: number; incGst: number } {
  const gst = gstRegistered ? Math.round((exGst * GST_RATE_BPS) / 10_000) : 0;
  return { exGst, gst, incGst: exGst + gst };
}

export type BurnEntry = { minutes: number; category: string; billable: boolean; invoiced: boolean; userId: string; userName: string };
export type BurnGroup = { key: string; label: string; minutes: number; outOfScopeMinutes: number; shareBps: number };
export type FeeBurn = {
  totalMinutes: number;
  // Time the design fee covers.
  inScopeMinutes: number;
  outOfScopeMinutes: number;
  allowedMinutes: number | null;
  // In scope time as a share of the time allowed, in basis points. Over 10,000 means the allowance is used up.
  usedBps: number | null;
  remainingMinutes: number | null;
  overMinutes: number;
  // The fee divided by the in scope hours worked so far, before GST. Empty until there is a fee and some time.
  effectiveRateCents: number | null;
  // True when the fee is earning less per hour than the studio's hourly rate.
  belowRate: boolean;
  unbilledMinutes: number;
  unbilled: { exGst: number; gst: number; incGst: number };
  invoicedMinutes: number;
  byPerson: BurnGroup[];
  byCategory: BurnGroup[];
};

function groups(entries: BurnEntry[], key: (e: BurnEntry) => string, label: (e: BurnEntry) => string, total: number): BurnGroup[] {
  const map = new Map<string, BurnGroup>();
  for (const e of entries) {
    const g = map.get(key(e)) ?? { key: key(e), label: label(e), minutes: 0, outOfScopeMinutes: 0, shareBps: 0 };
    g.minutes += e.minutes;
    if (e.billable) g.outOfScopeMinutes += e.minutes;
    map.set(g.key, g);
  }
  return [...map.values()].map((g) => ({ ...g, shareBps: total > 0 ? Math.round((g.minutes * 10_000) / total) : 0 })).sort((a, b) => b.minutes - a.minutes || a.label.localeCompare(b.label));
}

export function feeBurn(input: { entries: BurnEntry[]; designFeeCents: number | null; allowedMinutes: number | null; hourlyRateCents: number; gstRegistered: boolean }): FeeBurn {
  const entries = input.entries.filter((e) => e.minutes > 0);
  const sum = (list: BurnEntry[]) => list.reduce((n, e) => n + e.minutes, 0);
  const totalMinutes = sum(entries);
  const outOfScopeMinutes = sum(entries.filter((e) => e.billable));
  const inScopeMinutes = totalMinutes - outOfScopeMinutes;
  const unbilledMinutes = sum(entries.filter((e) => e.billable && !e.invoiced));
  const allowed = input.allowedMinutes != null && input.allowedMinutes > 0 ? input.allowedMinutes : null;
  const effectiveRateCents = input.designFeeCents != null && input.designFeeCents > 0 && inScopeMinutes > 0 ? Math.round((input.designFeeCents * 60) / inScopeMinutes) : null;
  return {
    totalMinutes,
    inScopeMinutes,
    outOfScopeMinutes,
    allowedMinutes: allowed,
    usedBps: allowed ? Math.round((inScopeMinutes * 10_000) / allowed) : null,
    remainingMinutes: allowed ? Math.max(0, allowed - inScopeMinutes) : null,
    overMinutes: allowed ? Math.max(0, inScopeMinutes - allowed) : 0,
    effectiveRateCents,
    belowRate: effectiveRateCents != null && effectiveRateCents < input.hourlyRateCents,
    unbilledMinutes,
    unbilled: plusGst(billableValue(unbilledMinutes, input.hourlyRateCents), input.gstRegistered),
    invoicedMinutes: outOfScopeMinutes - unbilledMinutes,
    byPerson: groups(entries, (e) => e.userId, (e) => e.userName, totalMinutes),
    byCategory: groups(entries, (e) => e.category, (e) => categoryLabel(e.category), totalMinutes),
  };
}

// ----- Revision rounds -----

export type RevisionRound = { key: string; number: number; source: "presentation" | "manual"; title: string; date: string; billable: boolean };
export type RevisionSummary = {
  rounds: RevisionRound[];
  used: number;
  included: number;
  // True when every included round has been used, so the next one is charged by the hour.
  nextBillable: boolean;
  billableRounds: number;
  label: string;
};

// A project's first published presentation is the design plan itself. Every presentation published after it is a
// revision round, and so is each round the studio recorded by hand. Rounds are numbered in date order, and the
// ones past the number the fee includes are billable.
export function revisionSummary(input: { presentations: { id: string; title: string; publishedOn: string }[]; manual: { id: string; roundDate: string; note: string }[]; included: number }): RevisionSummary {
  const included = Math.max(0, Math.round(input.included));
  const published = [...input.presentations].sort((a, b) => a.publishedOn.localeCompare(b.publishedOn) || a.id.localeCompare(b.id));
  const all = [
    ...published.slice(1).map((p) => ({ key: `presentation:${p.id}`, source: "presentation" as const, title: p.title, date: p.publishedOn })),
    ...input.manual.map((m) => ({ key: `manual:${m.id}`, source: "manual" as const, title: m.note, date: m.roundDate })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
  const rounds = all.map((r, i) => ({ ...r, number: i + 1, billable: i + 1 > included }));
  const used = rounds.length;
  const billableRounds = Math.max(0, used - included);
  const label = used === 0 ? `No Rounds Used, ${included} Included` : billableRounds > 0 ? `Round ${used}, ${billableRounds} Beyond the ${included} Included` : `Round ${used} of ${included}`;
  return { rounds, used, included, nextBillable: used >= included, billableRounds, label };
}

// ----- Invoicing extra hours -----

export type UnbilledEntry = { id: string; minutes: number; category: string };
export type ExtraHoursDraft = { ok: true; title: string; lines: { description: string; quantity: number; unitCents: number }[]; totalCents: number; exGstCents: number; minutes: number; entryIds: string[] } | { ok: false; problem: string };

// The lines of an invoice for out of scope time: one line for each kind of work, at the hourly rate plus GST.
// Invoice amounts include GST, like every other invoice.
export function draftExtraHoursInvoice(input: { entries: UnbilledEntry[]; hourlyRateCents: number; gstRegistered: boolean; projectName: string }): ExtraHoursDraft {
  const entries = input.entries.filter((e) => e.minutes > 0);
  if (!entries.length) return { ok: false, problem: "There is no out of scope time waiting to be invoiced." };
  if (input.hourlyRateCents <= 0) return { ok: false, problem: "Set an hourly rate for extra work on this project first." };
  const byCategory = new Map<string, number>();
  for (const e of entries) byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.minutes);
  const rate = `${formatMoney(input.hourlyRateCents)} an hour${input.gstRegistered ? " plus GST" : ""}`;
  let exGstCents = 0;
  const lines = [...byCategory.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([category, minutes]) => {
      const amount = plusGst(billableValue(minutes, input.hourlyRateCents), input.gstRegistered);
      exGstCents += amount.exGst;
      return { description: `Additional design work: ${categoryLabel(category)}, ${hoursText(minutes)} ${minutes === 60 ? "hour" : "hours"} at ${rate}`.slice(0, 500), quantity: 1, unitCents: amount.incGst };
    });
  const totalCents = lines.reduce((sum, l) => sum + l.unitCents, 0);
  if (totalCents <= 0) return { ok: false, problem: "That time comes to nothing at the hourly rate." };
  return { ok: true, title: `Extra Design Hours: ${input.projectName}`.slice(0, 200), lines, totalCents, exGstCents, minutes: entries.reduce((n, e) => n + e.minutes, 0), entryIds: entries.map((e) => e.id) };
}

// How much of a project's selections earlier invoices have covered. Lines that are not selected items, such as
// extra design hours, are left out, so they never eat into what is left to invoice for furniture and finishes.
export function scheduleInvoicedCents(invoices: { totalCents: number; offScheduleCents: number }[]): number {
  return invoices.reduce((sum, i) => sum + i.totalCents - i.offScheduleCents, 0);
}

// The Monday to Sunday week a date falls in, as YYYY-MM-DD dates.
export function weekOf(date: string): { start: string; end: string; days: string[] } {
  const base = Date.parse(`${date}T00:00:00Z`);
  const weekday = (new Date(base).getUTCDay() + 6) % 7;
  const day = (offset: number) => new Date(base + (offset - weekday) * 86_400_000).toISOString().slice(0, 10);
  const days = [0, 1, 2, 3, 4, 5, 6].map(day);
  return { start: days[0], end: days[6], days };
}
