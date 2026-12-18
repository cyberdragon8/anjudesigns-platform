import { addDays, diffDays } from "./model";

// The arithmetic behind the timeline: which days it covers, how wide a day is, and where the labels go. Pure.

export const zooms = ["weeks", "months"] as const;
export type Zoom = (typeof zooms)[number];
export const zoomLabels: Record<Zoom, string> = { weeks: "Weeks", months: "Months" };
/** How many pixels one day takes at each zoom. */
export const dayWidth: Record<Zoom, number> = { weeks: 26, months: 8 };

const mondayOf = (date: string) => addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));

/**
 * The days the timeline covers: from the Monday a week before the earliest date to two weeks after the latest,
 * always including today and never shorter than twelve weeks, so there is room to drag into.
 */
export function timelineRange(dates: (string | null | undefined)[], today: string): { start: string; end: string; days: number } {
  const all = [...dates.filter((d): d is string => Boolean(d)), today].sort();
  const start = mondayOf(addDays(all[0], -7));
  const end = [addDays(all.at(-1)!, 14), addDays(start, 83)].sort().at(-1)!;
  return { start, end, days: diffDays(start, end) + 1 };
}

export type Tick = { date: string; label: string; offset: number; major: boolean };

const dayMonth = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
const monthYear = new Intl.DateTimeFormat("en-AU", { month: "short", year: "numeric", timeZone: "UTC" });

/**
 * The labels along the top. Zoomed to weeks, every Monday is labelled with its date. Zoomed to months, the first
 * of each month is labelled and Mondays are marked without a label. offset is in days from the start.
 */
export function timelineTicks(range: { start: string; days: number }, zoom: Zoom): Tick[] {
  const ticks: Tick[] = [];
  for (let i = 0; i < range.days; i++) {
    const date = addDays(range.start, i);
    const d = new Date(`${date}T00:00:00Z`);
    const monday = d.getUTCDay() === 1;
    const first = d.getUTCDate() === 1;
    if (zoom === "weeks" && monday) ticks.push({ date, label: dayMonth.format(d), offset: i, major: true });
    else if (zoom === "months" && first) ticks.push({ date, label: monthYear.format(d), offset: i, major: true });
    else if (zoom === "months" && monday) ticks.push({ date, label: "", offset: i, major: false });
  }
  return ticks;
}

/** Where a bar sits: its left edge and width in pixels. A bar covers its start day through to the end of its last day. */
export function barBox(range: { start: string }, start: string, end: string, zoom: Zoom): { left: number; width: number } {
  const w = dayWidth[zoom];
  return { left: diffDays(range.start, start) * w, width: (diffDays(start, end) + 1) * w };
}

/** How many whole days a drag of some pixels is. */
export const daysFromPixels = (pixels: number, zoom: Zoom) => Math.round(pixels / dayWidth[zoom]);

export type DragMode = "move" | "start" | "end";

/**
 * A bar's dates after dragging it by some days. Moving shifts both ends. Dragging one end changes only that end
 * and stops when it meets the other, so a bar is never less than a day long. A task with only a due date moves.
 */
export function draggedDates(dates: { startDate: string | null; dueDate: string | null }, mode: DragMode, days: number): { startDate: string | null; dueDate: string | null } {
  const { startDate, dueDate } = dates;
  if (!days) return dates;
  if (mode === "move" || !startDate || !dueDate) return { startDate: startDate ? addDays(startDate, days) : null, dueDate: dueDate ? addDays(dueDate, days) : null };
  if (mode === "start") {
    const next = addDays(startDate, days);
    return { startDate: next > dueDate ? dueDate : next, dueDate };
  }
  const next = addDays(dueDate, days);
  return { startDate, dueDate: next < startDate ? startDate : next };
}
