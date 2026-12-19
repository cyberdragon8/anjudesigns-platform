import type { DateRange } from "./periods";
import { daysBetween, previousDay } from "./periods";

// One way of writing money and change across Finance, Cash Flow and a project's Money page. Summaries show whole
// dollars, tables show cents, and anything negative carries a minus sign: never brackets. Pure, so it is tested.

const whole = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", minimumFractionDigits: 0, maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Whole dollars, for headline figures and summary tables: $12,346 or -$250. */
export const wholeDollars = (cents: number) => whole.format(Math.round(cents / 100));

/** Dollars and cents, for tables that list documents: $12,345.60. */
export const dollarsAndCents = (cents: number) => exact.format(cents / 100);

/** The period of the same length that ends the day before this one starts, for comparisons. */
export function periodBefore(range: DateRange): DateRange {
  const to = previousDay(range.from);
  const length = daysBetween(range.from, range.to);
  return { from: new Date(Date.parse(`${to}T00:00:00Z`) - length * 86_400_000).toISOString().slice(0, 10), to };
}

export type Change = { text: string; direction: "up" | "down" | "flat" | "none" };

/** How a figure moved against the period before, in a few words. Percentages to a whole number, capped so a tiny base does not shout. */
export function changeFrom(current: number, previous: number): Change {
  if (previous === 0 && current === 0) return { text: "Same as the period before", direction: "flat" };
  if (previous <= 0) return { text: "Nothing to compare in the period before", direction: "none" };
  const bps = Math.round(((current - previous) * 1000) / previous);
  if (bps === 0) return { text: "Same as the period before", direction: "flat" };
  const size = Math.abs(bps) / 10;
  const shown = size >= 1000 ? "over 1,000" : String(Number(size.toFixed(size < 10 ? 1 : 0)));
  return { text: `${bps > 0 ? "Up" : "Down"} ${shown}% on the period before`, direction: bps > 0 ? "up" : "down" };
}
