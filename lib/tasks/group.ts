import { brisbaneDate, weekStartOf } from "@/lib/weekly/week";
import { addDays, isOverdue, priorityRank, statusLabels, taskStatuses, type PhaseView, type TaskStatus, type TaskView } from "./model";

// Grouping, sorting and ordering tasks for the list, the board, My Tasks and the workload strip. Pure.

// ----- My Tasks -----

export const myBuckets = ["overdue", "today", "week", "later", "none"] as const;
export type MyBucket = (typeof myBuckets)[number];
export const myBucketLabels: Record<MyBucket, string> = { overdue: "Overdue", today: "Today", week: "This Week", later: "Later", none: "No Date" };

/** Where an open task sits on My Tasks. The week runs Monday to Sunday. today and weekEnd are YYYY-MM-DD. */
export function myBucket(dueDate: string | null, today: string, weekEnd: string): MyBucket {
  if (!dueDate) return "none";
  if (dueDate < today) return "overdue";
  if (dueDate === today) return "today";
  return dueDate <= weekEnd ? "week" : "later";
}

/**
 * Open tasks split into Overdue, Today, This Week, Later and No Date by the calendar in Brisbane, where the
 * studio works. Within a group the soonest comes first, then the higher priority. Empty groups are left out.
 */
export function groupMyTasks<T extends Pick<TaskView, "dueDate" | "status" | "priority" | "title">>(tasks: T[], now: Date): { bucket: MyBucket; label: string; tasks: T[] }[] {
  const today = brisbaneDate(now);
  const weekEnd = addDays(weekStartOf(now), 6);
  const groups = new Map<MyBucket, T[]>(myBuckets.map((b) => [b, []]));
  for (const task of tasks) if (task.status !== "done") groups.get(myBucket(task.dueDate, today, weekEnd))!.push(task);
  const order = (a: T, b: T) => (a.dueDate ?? "").localeCompare(b.dueDate ?? "") || priorityRank[a.priority] - priorityRank[b.priority] || a.title.localeCompare(b.title);
  return myBuckets.filter((b) => groups.get(b)!.length).map((bucket) => ({ bucket, label: myBucketLabels[bucket], tasks: groups.get(bucket)!.sort(order) }));
}

// ----- The list -----

export const sortKeys = ["due", "priority", "title", "assignee", "status"] as const;
export type SortKey = (typeof sortKeys)[number];
export const sortLabels: Record<SortKey, string> = { due: "Due Date", priority: "Priority", title: "Title", assignee: "Assignee", status: "Status" };

type Sortable = Pick<TaskView, "dueDate" | "priority" | "title" | "owner" | "status" | "createdAt">;

/** Sorted by one column. Tasks with no due date or nobody assigned always come last, whichever way the sort runs. */
export function sortTasks<T extends Sortable>(tasks: T[], key: SortKey, direction: "asc" | "desc" = "asc"): T[] {
  const flip = direction === "desc" ? -1 : 1;
  const lastWhenEmpty = (a: string | null, b: string | null) => (a && b ? flip * a.localeCompare(b) : a ? -1 : b ? 1 : 0);
  const compare: Record<SortKey, (a: T, b: T) => number> = {
    due: (a, b) => lastWhenEmpty(a.dueDate, b.dueDate),
    priority: (a, b) => flip * (priorityRank[a.priority] - priorityRank[b.priority]),
    title: (a, b) => flip * a.title.localeCompare(b.title),
    assignee: (a, b) => lastWhenEmpty(a.owner, b.owner),
    status: (a, b) => flip * (taskStatuses.indexOf(a.status) - taskStatuses.indexOf(b.status)),
  };
  return [...tasks].sort((a, b) => compare[key](a, b) || a.createdAt.localeCompare(b.createdAt) || a.title.localeCompare(b.title));
}

export type TaskGroup<T> = { key: string; label: string; phaseId: string | null; status: TaskStatus | null; current: boolean; tasks: T[] };

/**
 * Tasks grouped by phase (in the project's order, with tasks in no phase last) or by status. Every phase and
 * every status gets a group even when empty, so there is always somewhere to add a task.
 */
export function groupTasks<T extends Pick<TaskView, "phaseId" | "status">>(tasks: T[], phases: PhaseView[], by: "phase" | "status"): TaskGroup<T>[] {
  if (by === "status") return taskStatuses.map((status) => ({ key: status, label: statusLabels[status], phaseId: null, status, current: false, tasks: tasks.filter((t) => t.status === status) }));
  const known = new Set(phases.map((p) => p.id));
  const groups: TaskGroup<T>[] = [...phases].sort((a, b) => a.sortOrder - b.sortOrder).map((p) => ({ key: p.id, label: p.name, phaseId: p.id, status: null, current: p.current, tasks: tasks.filter((t) => t.phaseId === p.id) }));
  const loose = tasks.filter((t) => !t.phaseId || !known.has(t.phaseId));
  if (loose.length || !groups.length) groups.push({ key: "none", label: "No Phase", phaseId: null, status: null, current: false, tasks: loose });
  return groups;
}

// ----- The board -----

type Card = Pick<TaskView, "id" | "status" | "sortOrder" | "dueDate" | "createdAt">;

const boardOrder = (a: Card, b: Card) => a.sortOrder - b.sortOrder || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

/** The board's columns, one per status, each in its saved order. Cards never placed by hand fall in by due date. */
export function boardColumns<T extends Card>(tasks: T[]): { status: TaskStatus; label: string; tasks: T[] }[] {
  return taskStatuses.map((status) => ({ status, label: statusLabels[status], tasks: tasks.filter((t) => t.status === status).sort(boardOrder) }));
}

/**
 * Moves a card to a place in a column. Returns the new status and position of every card whose saved place
 * changes: the destination column is numbered again from 1 so the order survives a reload. An index past the end
 * puts the card last.
 */
export function moveOnBoard<T extends Card>(tasks: T[], taskId: string, toStatus: TaskStatus, toIndex: number): { id: string; status: TaskStatus; sortOrder: number }[] {
  const card = tasks.find((t) => t.id === taskId);
  if (!card) return [];
  const column = tasks.filter((t) => t.status === toStatus && t.id !== taskId).sort(boardOrder);
  const index = Math.max(0, Math.min(toIndex, column.length));
  const next = [...column.slice(0, index), card, ...column.slice(index)];
  return next.flatMap((t, i) => (t.id === taskId || t.sortOrder !== i + 1 ? [{ id: t.id, status: toStatus, sortOrder: i + 1 }] : []));
}

/** Applies the result of moveOnBoard to a list of cards, for showing the move before the server confirms it. */
export function applyBoardMoves<T extends Card>(tasks: T[], moves: { id: string; status: TaskStatus; sortOrder: number }[]): T[] {
  const byId = new Map(moves.map((m) => [m.id, m]));
  return tasks.map((t) => (byId.has(t.id) ? { ...t, status: byId.get(t.id)!.status, sortOrder: byId.get(t.id)!.sortOrder } : t));
}

// ----- Workload -----

export type Workload = { userId: string; name: string; open: number; overdue: number; dueThisWeek: number };

/** For each person: tasks still open, how many are overdue, and how many fall due from today to Sunday. */
export function workload(tasks: Pick<TaskView, "assigneeId" | "status" | "dueDate">[], people: { id: string; name: string }[], now: Date): Workload[] {
  const today = brisbaneDate(now);
  const weekEnd = addDays(weekStartOf(now), 6);
  return people.map((person) => {
    const mine = tasks.filter((t) => t.assigneeId === person.id && t.status !== "done");
    return { userId: person.id, name: person.name, open: mine.length, overdue: mine.filter((t) => isOverdue(t, today)).length, dueThisWeek: mine.filter((t) => t.dueDate && t.dueDate >= today && t.dueDate <= weekEnd).length };
  });
}
