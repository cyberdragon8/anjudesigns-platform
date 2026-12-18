// Weeks for the weekly project summary. A week runs Monday to Sunday in Brisbane, where the studio works.
// Brisbane has no daylight saving, so its clock is always ten hours ahead of UTC. Pure, so it can be tested.

const DAY = 24 * 60 * 60 * 1000;
const BRISBANE_OFFSET = 10 * 60 * 60 * 1000;

/** The calendar date in Brisbane at a moment, as YYYY-MM-DD. */
export function brisbaneDate(at: Date): string {
  return new Date(at.getTime() + BRISBANE_OFFSET).toISOString().slice(0, 10);
}

const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** The Monday of the week a moment falls in, in Brisbane, as YYYY-MM-DD. */
export function weekStartOf(at: Date): string {
  const today = brisbaneDate(at);
  // getUTCDay gives 0 for Sunday. Monday is the first day of the week here.
  const sinceMonday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(today, -sinceMonday);
}

/** The Monday of the week before the one a moment falls in. This is the week the Monday morning run reports on. */
export function previousWeekStart(at: Date): string {
  return addDays(weekStartOf(at), -7);
}

/** The moments a week starts and ends: midnight Monday in Brisbane to midnight the next Monday. The end is not included. */
export function weekRange(weekStart: string): { from: Date; to: Date } {
  const from = new Date(Date.parse(`${weekStart}T00:00:00Z`) - BRISBANE_OFFSET);
  return { from, to: new Date(from.getTime() + 7 * DAY) };
}

export const isWeekStart = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).getUTCDay() === 1;

const dayMonth = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
const dayMonthYear = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** "14 to 20 Dec 2026", or "28 Dec 2026 to 3 Jan 2027" when the week crosses a month or year. */
export function weekLabel(weekStart: string): string {
  const first = new Date(`${weekStart}T00:00:00Z`);
  const last = new Date(first.getTime() + 6 * DAY);
  if (first.getUTCFullYear() !== last.getUTCFullYear()) return `${dayMonthYear.format(first)} to ${dayMonthYear.format(last)}`;
  if (first.getUTCMonth() !== last.getUTCMonth()) return `${dayMonth.format(first)} to ${dayMonthYear.format(last)}`;
  return `${first.getUTCDate()} to ${dayMonthYear.format(last)}`;
}

/** Whole calendar days in Brisbane from one moment to a later one. Never negative. */
export function daysBetween(from: Date, to: Date): number {
  return Math.max(0, Math.round((Date.parse(`${brisbaneDate(to)}T00:00:00Z`) - Date.parse(`${brisbaneDate(from)}T00:00:00Z`)) / DAY));
}

/** Whole days from a date only value (YYYY-MM-DD) to today in Brisbane. Never negative. */
export function daysSinceDate(date: string, now: Date): number {
  return Math.max(0, Math.round((Date.parse(`${brisbaneDate(now)}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / DAY));
}
