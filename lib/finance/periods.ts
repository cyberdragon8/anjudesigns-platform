// Date ranges for the Finance page: this month, this quarter, financial years, BAS periods and the months of
// a trend. Pure, working on YYYY-MM-DD text so there are no time zone surprises. Unit tested.

export type DateRange = { from: string; to: string };
export type PeriodKey = "month" | "quarter" | "fy" | "last-fy" | "custom";
export type Period = DateRange & { key: PeriodKey; label: string };

export const periodChoices: { key: Exclude<PeriodKey, "custom">; label: string }[] = [
  { key: "month", label: "This Month" },
  { key: "quarter", label: "This Quarter" },
  { key: "fy", label: "This Financial Year" },
  { key: "last-fy", label: "Last Financial Year" },
];

const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const shortMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const pad = (n: number) => String(n).padStart(2, "0");
export const isoDate = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`;
const parts = (date: string) => ({ year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)), day: Number(date.slice(8, 10)) });
export const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
const monthEnd = (year: number, month: number) => isoDate(year, month, daysInMonth(year, month));

export const isIsoDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);

// Moves a year and month by a number of months.
export function shiftMonth(year: number, month: number, by: number) {
  const index = year * 12 + (month - 1) + by;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export const inRange = (date: string, range: DateRange) => date >= range.from && date <= range.to;

// The financial year a date falls in. startMonth is 7 in Australia: 1 July to 30 June.
export function financialYear(date: string, startMonth = 7): DateRange & { label: string } {
  const { year, month } = parts(date);
  const startYear = month >= startMonth ? year : year - 1;
  const end = shiftMonth(startYear, startMonth, 11);
  const from = isoDate(startYear, startMonth, 1);
  const to = monthEnd(end.year, end.month);
  return { from, to, label: startMonth === 1 ? `Year ${startYear}` : `Financial Year ${startYear} to ${end.year}` };
}

// The calendar quarter a date falls in, which is also its BAS quarter: Jul to Sep, Oct to Dec, Jan to Mar, Apr to Jun.
export function basQuarter(date: string): DateRange & { key: string; label: string } {
  const { year, month } = parts(date);
  const first = month - ((month - 1) % 3);
  return { key: `${year}-${pad(first)}`, from: isoDate(year, first, 1), to: monthEnd(year, first + 2), label: `${shortMonths[first - 1]} to ${shortMonths[first + 1]} ${year}` };
}

export function basMonth(date: string): DateRange & { key: string; label: string } {
  const { year, month } = parts(date);
  return { key: `${year}-${pad(month)}`, from: isoDate(year, month, 1), to: monthEnd(year, month), label: `${monthNames[month - 1]} ${year}` };
}

// Every BAS period that overlaps the range, oldest first.
export function basPeriodsIn(range: DateRange, basPeriod: "quarterly" | "monthly"): (DateRange & { key: string; label: string })[] {
  const pick = basPeriod === "monthly" ? basMonth : basQuarter;
  const out: (DateRange & { key: string; label: string })[] = [];
  let cursor = pick(range.from);
  // A guard against a very long custom range: ten years of months at most.
  for (let i = 0; i < 120 && cursor.from <= range.to; i++) {
    out.push(cursor);
    const next = parts(cursor.to);
    const after = shiftMonth(next.year, next.month, 1);
    cursor = pick(isoDate(after.year, after.month, 1));
  }
  return out;
}

// The twelve months ending with the month of the given date, oldest first.
export function lastMonths(date: string, count = 12): (DateRange & { key: string; label: string; short: string })[] {
  const { year, month } = parts(date);
  const out = [];
  for (let i = count - 1; i >= 0; i--) {
    const m = shiftMonth(year, month, -i);
    out.push({ key: `${m.year}-${pad(m.month)}`, from: isoDate(m.year, m.month, 1), to: monthEnd(m.year, m.month), label: `${monthNames[m.month - 1]} ${m.year}`, short: shortMonths[m.month - 1] });
  }
  return out;
}

export const rangeLabel = (range: DateRange) => {
  const f = parts(range.from);
  const t = parts(range.to);
  return `${f.day} ${shortMonths[f.month - 1]} ${f.year} to ${t.day} ${shortMonths[t.month - 1]} ${t.year}`;
};

// The period chosen in the page address. Anything missing or invalid falls back to this financial year.
export function resolvePeriod(params: { period?: string; from?: string; to?: string }, today: string, startMonth = 7): Period {
  const key = params.period;
  if (key === "month") {
    const m = basMonth(today);
    return { key, from: m.from, to: m.to, label: m.label };
  }
  if (key === "quarter") {
    const q = basQuarter(today);
    return { key, from: q.from, to: q.to, label: q.label };
  }
  if (key === "last-fy") {
    const current = financialYear(today, startMonth);
    const last = financialYear(previousDay(current.from), startMonth);
    return { key, from: last.from, to: last.to, label: last.label };
  }
  const custom = key === "custom" ? parseCustomPeriod(params.from, params.to) : null;
  if (custom) return { key: "custom", ...custom, label: rangeLabel(custom) };
  const fy = financialYear(today, startMonth);
  return { key: "fy", from: fy.from, to: fy.to, label: fy.label };
}

/** A custom From and To, when both are real dates and From is not after To. Null otherwise. */
export function parseCustomPeriod(from: unknown, to: unknown): DateRange | null {
  if (!isIsoDate(from) || !isIsoDate(to) || from > to) return null;
  return { from, to };
}

/**
 * Whether a custom range being typed is ready to show. A date field reports a date as soon as the year has one
 * digit, such as 0002, so a range only applies once both years look like a real year.
 */
export function customPeriodReady(from: string, to: string): DateRange | null {
  const range = parseCustomPeriod(from, to);
  if (!range) return null;
  const year = (date: string) => Number(date.slice(0, 4));
  return year(range.from) >= 1900 && year(range.to) <= 2200 ? range : null;
}

/** The short line under the period picker: the dates, and what the changes compare with. */
export function periodSummary(period: Period): string {
  const against: Record<PeriodKey, string> = { month: "the month before", quarter: "the quarter before", fy: "the year before", "last-fy": "the year before", custom: "" };
  const days = daysBetween(period.from, period.to) + 1;
  const compared = period.key === "custom" ? `the ${days === 1 ? "day" : `${days} days`} before` : against[period.key];
  return `${rangeLabel(period)}, compared with ${compared}`;
}

export function previousDay(date: string) {
  return new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

// Whole days from a to b. Positive when b is later.
export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export const brisbaneDate = (moment: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane" }).format(moment);
