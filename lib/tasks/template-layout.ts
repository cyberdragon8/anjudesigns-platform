import { planFromTemplate } from "@/lib/planning/rules";
import type { TemplateContent, TemplatePhase, TemplateTask } from "@/lib/validation/tasks";
import { diffDays } from "./model";

// The pure parts of the project template editor: weeks and days, the timeline's geometry, dragging a phase bar,
// reordering phases and the template's milestones. Nothing here touches the page, so it is tested.

export const MAX_DAYS = 1500;
export type Unit = "weeks" | "days";

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/** Weeks when the days are whole weeks (or empty), otherwise days. */
export const preferredUnit = (days: number | null): Unit => (days == null || days % 7 === 0 ? "weeks" : "days");

/** "22 weeks", "1 week", "3 weeks 2 days" or "5 days". */
export function weeksText(days: number): string {
  const w = Math.floor(days / 7);
  const d = days % 7;
  const weeks = w === 1 ? "1 week" : `${w} weeks`;
  const rest = d === 1 ? "1 day" : `${d} days`;
  if (!w) return rest;
  return d ? `${weeks} ${rest}` : weeks;
}

/** The number shown for a length in a unit. Weeks may be a fraction, rounded to one place. */
export const lengthIn = (days: number | null, unit: Unit) => (days == null ? null : unit === "weeks" ? Math.round((days / 7) * 10) / 10 : days);
export const lengthFrom = (value: number | null, unit: Unit) => (value == null ? null : clamp(Math.round(unit === "weeks" ? value * 7 : value), 0, MAX_DAYS));

/** A start shown as a week or day number counted from 1: day 0 is the start of week 1 and day 1. */
export const startIn = (offset: number | null, unit: Unit) => (offset == null ? null : unit === "weeks" ? Math.round((offset / 7 + 1) * 10) / 10 : offset + 1);
export const startFrom = (value: number | null, unit: Unit) => (value == null ? null : clamp(Math.round(unit === "weeks" ? (value - 1) * 7 : value - 1), 0, MAX_DAYS));

/** The day the last dated phase ends, so the length of the whole template. 0 when nothing is dated. */
export function templateSpan(content: TemplateContent): number {
  return Math.max(0, ...content.phases.filter((p) => p.startOffsetDays != null).map((p) => p.startOffsetDays! + (p.lengthDays ?? 0)));
}

export type DragMode = "move" | "start" | "end";

/**
 * A phase's dates after dragging its bar by some days: the body moves the whole phase, the left edge moves the start
 * and keeps the end, the right edge changes the length. Never before the project start, and never shorter than a day.
 */
export function dragPhase(phase: Pick<TemplatePhase, "startOffsetDays" | "lengthDays">, mode: DragMode, days: number): { startOffsetDays: number; lengthDays: number } {
  const start = phase.startOffsetDays ?? 0;
  const length = phase.lengthDays ?? 7;
  if (mode === "move") return { startOffsetDays: clamp(start + days, 0, MAX_DAYS), lengthDays: length };
  if (mode === "end") return { startOffsetDays: start, lengthDays: clamp(length + days, 1, MAX_DAYS) };
  const end = start + length;
  const nextStart = clamp(start + days, 0, end - 1);
  return { startOffsetDays: nextStart, lengthDays: end - nextStart };
}

/** Whole days moved for a pointer moved some pixels, at a number of pixels a day. */
export const daysForPixels = (px: number, pxPerDay: number) => (pxPerDay > 0 ? Math.round(px / pxPerDay) : 0);

/** The list with one item moved from one place to another. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(clamp(to, 0, next.length), 0, item);
  return next;
}

/** Where the Installation and Target Completion milestones fall, in days from the project start. */
export function templateMilestones(content: TemplateContent): { key: "installation" | "target_completion"; label: string; day: number }[] {
  if (!templateSpan(content)) return [];
  const start = "2027-01-04";
  const plan = planFromTemplate(content, { start, target: null });
  return [
    { key: "installation", label: "Installation", day: diffDays(start, plan.installation) },
    { key: "target_completion", label: "Target Completion", day: diffDays(start, plan.targetCompletion) },
  ];
}

/** Every task with the phase it is in, for the Tasks tab. */
export function allTasks(content: TemplateContent): { phase: number; index: number; task: TemplateTask }[] {
  return content.phases.flatMap((p, phase) => p.tasks.map((task, index) => ({ phase, index, task })));
}

/** The week numbers to label along the top: every week, or every second or fourth on a long template. */
export function weekTicks(totalWeeks: number): number[] {
  const step = totalWeeks > 40 ? 4 : totalWeeks > 20 ? 2 : 1;
  return Array.from({ length: Math.ceil(totalWeeks / step) }, (_, i) => i * step + 1);
}
