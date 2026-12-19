import { addDays, diffDays } from "./model";

// Moving dates around: a task that follows another moves when that one moves, and the tasks in a phase can move
// with the phase. Pure, so the same rules run on the server and in the timeline while dragging, and can be tested.

export type Dated = { id: string; startDate: string | null; dueDate: string | null; dependsOnId: string | null; phaseId?: string | null; done?: boolean };
export type DateChange = { startDate: string | null; dueDate: string | null };

const shift = (task: Dated, days: number): DateChange => ({ startDate: task.startDate ? addDays(task.startDate, days) : null, dueDate: task.dueDate ? addDays(task.dueDate, days) : null });

/**
 * The tasks that move when one task's due date moves by a number of days: every task set to come after it, and
 * the tasks after those, each by the same number of days. Finished tasks keep their dates, though tasks after
 * them still move. Tasks with no dates have nothing to move. The moved task itself is not in the result.
 */
export function shiftDependents(tasks: Dated[], movedId: string, days: number): Map<string, DateChange> {
  const changes = new Map<string, DateChange>();
  if (!days) return changes;
  const after = new Map<string, Dated[]>();
  for (const t of tasks) if (t.dependsOnId) after.set(t.dependsOnId, [...(after.get(t.dependsOnId) ?? []), t]);
  const seen = new Set([movedId]);
  const queue = [movedId];
  while (queue.length) {
    for (const t of after.get(queue.shift()!) ?? []) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      queue.push(t.id);
      if (!t.done && (t.startDate || t.dueDate)) changes.set(t.id, shift(t, days));
    }
  }
  return changes;
}

/** How far a task moved, measured on its due date, or on its start when it has no due date. 0 when it had no date before. */
export function movedBy(before: DateChange, after: DateChange): number {
  if (before.dueDate && after.dueDate) return diffDays(before.dueDate, after.dueDate);
  if (!before.dueDate && !after.dueDate && before.startDate && after.startDate) return diffDays(before.startDate, after.startDate);
  return 0;
}

/** True when making a task come after another would loop back on itself, directly or through other tasks. */
export function wouldLoop(tasks: Pick<Dated, "id" | "dependsOnId">[], taskId: string, afterId: string): boolean {
  if (taskId === afterId) return true;
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const seen = new Set<string>();
  for (let cursor: string | null = afterId; cursor && !seen.has(cursor); cursor = byId.get(cursor)?.dependsOnId ?? null) {
    if (cursor === taskId) return true;
    seen.add(cursor);
  }
  return false;
}

/**
 * The tasks in a phase that move when the phase moves by a number of days. Finished and undated tasks stay put.
 * A task that follows another task in the same phase moves once, with the phase, not twice.
 */
export function shiftPhaseTasks(tasks: Dated[], phaseId: string, days: number): Map<string, DateChange> {
  const changes = new Map<string, DateChange>();
  if (!days) return changes;
  for (const t of tasks) if (t.phaseId === phaseId && !t.done && (t.startDate || t.dueDate)) changes.set(t.id, shift(t, days));
  return changes;
}

/** How far a phase moved: by its start when both are set, otherwise by its end. */
export function phaseMovedBy(before: { plannedStart: string | null; plannedEnd: string | null }, after: { plannedStart: string | null; plannedEnd: string | null }): number {
  if (before.plannedStart && after.plannedStart) return diffDays(before.plannedStart, after.plannedStart);
  if (before.plannedEnd && after.plannedEnd) return diffDays(before.plannedEnd, after.plannedEnd);
  return 0;
}

/** A phase's dates as drawn: its planned dates, or failing those the span of the dated tasks inside it. */
export function phaseSpan(phase: { plannedStart: string | null; plannedEnd: string | null }, tasks: { startDate: string | null; dueDate: string | null }[]): { start: string; end: string } | null {
  const dates = tasks.flatMap((t) => [t.startDate, t.dueDate]).filter((d): d is string => Boolean(d)).sort();
  const start = phase.plannedStart ?? dates[0] ?? phase.plannedEnd;
  const end = phase.plannedEnd ?? dates.at(-1) ?? phase.plannedStart;
  if (!start || !end) return null;
  return start <= end ? { start, end } : { start: end, end: start };
}
