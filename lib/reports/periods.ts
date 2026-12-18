import { daysBetween, daysInMonth, isoDate, previousDay, shiftMonth, type DateRange, type Period } from "@/lib/finance/periods";

// Date maths for Reports: the period to compare against, the months a period covers, and the twelve months a
// small trend line shows. Pure, on YYYY-MM-DD text like lib/finance/periods.ts, and unit tested.

export type Month = DateRange & { key: string; label: string; short: string };
export type Comparison = DateRange & { label: string; partial: boolean };

const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const shortMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number) => String(n).padStart(2, "0");
const parts = (date: string) => ({ year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)), day: Number(date.slice(8, 10)) });

export function addDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

// Moves a date by whole months, keeping the day where the month has it: 31 March back one month is the last day of February.
export function shiftDate(date: string, months: number) {
  const { year, month, day } = parts(date);
  const to = shiftMonth(year, month, months);
  return isoDate(to.year, to.month, Math.min(day, daysInMonth(to.year, to.month)));
}

export function rangeLabel(range: DateRange) {
  const f = parts(range.from);
  const t = parts(range.to);
  if (range.from === range.to) return `${t.day} ${shortMonths[t.month - 1]} ${t.year}`;
  return f.year === t.year ? `${f.day} ${shortMonths[f.month - 1]} to ${t.day} ${shortMonths[t.month - 1]} ${t.year}` : `${f.day} ${shortMonths[f.month - 1]} ${f.year} to ${t.day} ${shortMonths[t.month - 1]} ${t.year}`;
}

const monthsInKey: Partial<Record<Period["key"], number>> = { month: 1, quarter: 3, fy: 12, "last-fy": 12 };

// The stretch to compare a period with. For a month, quarter or year it is the one before. While a period is still
// running, the comparison is cut to the same number of days, so 1 to 18 December compares with 1 to 18 November
// rather than all of November. A custom range compares with the same number of days just before it.
export function previousPeriod(period: Period, today: string): Comparison {
  const running = period.to > today && period.from <= today;
  const end = running ? today : period.to;
  const months = monthsInKey[period.key];
  let range: DateRange;
  if (months) {
    const from = shiftDate(period.from, -months);
    range = { from, to: running ? shiftDate(end, -months) : previousDay(period.from) };
  } else {
    const length = daysBetween(period.from, end);
    const to = previousDay(period.from);
    range = { from: addDays(to, -length), to };
  }
  return { ...range, label: rangeLabel(range), partial: running };
}

// The part of the period that has happened, for "so far" wording. A period wholly in the future has none.
export function elapsed(period: DateRange, today: string): DateRange | null {
  if (period.from > today) return null;
  return { from: period.from, to: period.to < today ? period.to : today };
}

function monthOf(year: number, month: number): Month {
  return { key: `${year}-${pad(month)}`, from: isoDate(year, month, 1), to: isoDate(year, month, daysInMonth(year, month)), label: `${monthNames[month - 1]} ${year}`, short: shortMonths[month - 1] };
}

// Each calendar month the range touches, oldest first, cut to the range at either end. Ten years at most.
export function monthsIn(range: DateRange): Month[] {
  const out: Month[] = [];
  const start = parts(range.from);
  for (let i = 0; i < 120; i++) {
    const m = shiftMonth(start.year, start.month, i);
    const whole = monthOf(m.year, m.month);
    if (whole.from > range.to) break;
    out.push({ ...whole, from: whole.from < range.from ? range.from : whole.from, to: whole.to > range.to ? range.to : whole.to });
  }
  return out;
}

// The twelve whole months ending with the month of the given date, for the small trend lines.
export function trendMonths(date: string, count = 12): Month[] {
  const { year, month } = parts(date);
  return Array.from({ length: count }, (_, i) => {
    const m = shiftMonth(year, month, i - (count - 1));
    return monthOf(m.year, m.month);
  });
}

// The month before the one a date falls in: what the monthly summary email reports on.
export function lastMonth(today: string): Month {
  const { year, month } = parts(today);
  const m = shiftMonth(year, month, -1);
  return monthOf(m.year, m.month);
}

// The link to a report or the hub for a period, keeping a custom range and any other settings.
export function periodQuery(period: Period, extra: Record<string, string | undefined> = {}) {
  const query = new URLSearchParams(period.key === "custom" ? { period: "custom", from: period.from, to: period.to } : { period: period.key });
  for (const [key, value] of Object.entries(extra)) if (value) query.set(key, value);
  return query.toString();
}
