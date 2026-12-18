import type { Accent } from "@/lib/ui/accents";

// The words and small rules for tasks, shared by the server, the browser and the tests. Nothing here touches
// the database.

export const taskStatuses = ["todo", "in_progress", "waiting", "done"] as const;
export type TaskStatus = (typeof taskStatuses)[number];
export const statusLabels: Record<TaskStatus, string> = { todo: "To Do", in_progress: "In Progress", waiting: "Waiting", done: "Done" };
export const isStatus = (value: unknown): value is TaskStatus => typeof value === "string" && (taskStatuses as readonly string[]).includes(value);

export const taskPriorities = ["low", "normal", "high"] as const;
export type TaskPriority = (typeof taskPriorities)[number];
export const priorityLabels: Record<TaskPriority, string> = { low: "Low", normal: "Normal", high: "High" };
export const priorityRank: Record<TaskPriority, number> = { high: 0, normal: 1, low: 2 };
export const isPriority = (value: unknown): value is TaskPriority => typeof value === "string" && (taskPriorities as readonly string[]).includes(value);

export const linkTypes = ["order_line", "selection_item", "room", "invoice", "meeting", "mail_thread"] as const;
export type LinkType = (typeof linkTypes)[number];
export const linkTypeLabels: Record<LinkType, string> = { order_line: "Order Line", selection_item: "Selection Item", room: "Room", invoice: "Invoice", meeting: "Meeting", mail_thread: "Email" };
export const linkAccent: Record<LinkType, Accent> = { order_line: "clay", selection_item: "sage", room: "slate", invoice: "olive", meeting: "plum", mail_thread: "ochre" };
export const isLinkType = (value: unknown): value is LinkType => typeof value === "string" && (linkTypes as readonly string[]).includes(value);

/** Where a linked record opens. An order line opens its order, so it needs the order's id. */
export function linkHref(projectId: string, type: LinkType, targetId: string, orderId?: string | null): string {
  const base = `/projects/${projectId}`;
  if (type === "order_line") return orderId ? `${base}/orders/${orderId}` : `${base}/orders`;
  if (type === "selection_item") return `${base}/schedule`;
  if (type === "room") return `${base}/rooms`;
  if (type === "invoice") return `${base}/money`;
  if (type === "meeting") return `${base}/meetings/${targetId}`;
  return `${base}/mail?thread=${targetId}`;
}

export type LinkChip = { id: string; type: LinkType; label: string; href: string };

/** A task as the screens show it. Dates are YYYY-MM-DD. */
export type TaskView = {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  notes: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  /** The team member doing it, when it is one. */
  assigneeId: string | null;
  /** Who is doing it, as written: the team member's name, or someone outside the team. */
  owner: string | null;
  startDate: string | null;
  dueDate: string | null;
  phaseId: string | null;
  phaseName: string | null;
  tags: string[];
  dependsOnId: string | null;
  sortOrder: number;
  subtasksDone: number;
  subtasksTotal: number;
  links: LinkChip[];
  fromMeeting: boolean;
  createdAt: string;
};

export type PhaseView = { id: string; name: string; stage: string | null; plannedStart: string | null; plannedEnd: string | null; sortOrder: number; current: boolean };

/** A task is done exactly when its done flag is set. Rows saved before statuses existed have no other status. */
export function effectiveStatus(row: { status: string; done: boolean }): TaskStatus {
  if (row.done) return "done";
  return isStatus(row.status) && row.status !== "done" ? row.status : "todo";
}

/** Overdue means the due date is before today and the task is not done. today is YYYY-MM-DD in Brisbane. */
export function isOverdue(task: { dueDate: string | null; status: TaskStatus }, today: string): boolean {
  return Boolean(task.dueDate) && task.status !== "done" && task.dueDate! < today;
}

const DAY = 86_400_000;
export const isIsoDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
/** Whole days from one date to another. Negative when the second is earlier. */
export const diffDays = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);

/** "Dana Designer" as "DD". One word gives its first two letters. */
export function initialsOf(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "";
  return (words.length === 1 ? words[0].slice(0, 2) : `${words[0][0]}${words.at(-1)![0]}`).toUpperCase();
}

const shortDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
/** "21 Dec", for cards and bars where the year would crowd. */
export const shortDay = (date: string) => shortDate.format(new Date(`${date}T00:00:00Z`));

/** "3 of 5" style progress for a checklist, or null when there is none. */
export const subtaskText = (done: number, total: number) => (total ? `${done} of ${total}` : null);

/** Tags typed as "styling, client, urgent" become a tidy list: trimmed, no repeats, at most ten. */
export function parseTags(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(",")) {
    const tag = raw.trim().replace(/\s+/g, " ").slice(0, 30);
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= 10) break;
  }
  return out;
}

/**
 * The team members named in a comment with an @ sign. A full name always counts. A first name counts when only
 * one person on the team has it. Longer names are tried first so "@Dana Designer" is not read as just "@Dana".
 */
export function findMentions(body: string, team: { id: string; name: string }[]): string[] {
  const text = body.toLowerCase();
  const found = new Set<string>();
  const firstNames = new Map<string, string[]>();
  for (const person of team) {
    const first = person.name.trim().toLowerCase().split(/\s+/)[0];
    if (first) firstNames.set(first, [...(firstNames.get(first) ?? []), person.id]);
  }
  const follows = (index: number) => index >= text.length || !/[a-z0-9]/.test(text[index]);
  for (const person of [...team].sort((a, b) => b.name.length - a.name.length)) {
    const full = person.name.trim().toLowerCase();
    if (!full) continue;
    for (let at = text.indexOf(`@${full}`); at >= 0; at = text.indexOf(`@${full}`, at + 1)) {
      if (follows(at + 1 + full.length)) {
        found.add(person.id);
        break;
      }
    }
  }
  for (const [first, ids] of firstNames) {
    if (ids.length !== 1 || found.has(ids[0])) continue;
    for (let at = text.indexOf(`@${first}`); at >= 0; at = text.indexOf(`@${first}`, at + 1)) {
      if (follows(at + 1 + first.length)) {
        found.add(ids[0]);
        break;
      }
    }
  }
  return team.filter((p) => found.has(p.id)).map((p) => p.id);
}
