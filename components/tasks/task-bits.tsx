import { Link2 } from "lucide-react";
import Link from "next/link";
import { Pill } from "@/components/ui/panel";
import { formatDate } from "@/lib/format";
import { initialsOf, isOverdue, linkTypeLabels, priorityLabels, shortDay, statusLabels, subtaskText, type LinkChip, type TaskPriority, type TaskStatus, type TaskView } from "@/lib/tasks/model";
import { cn } from "@/lib/utils";

// Small pieces every task screen shares. No state here, so they work on the server and in the browser.

export const control = "h-11 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-sm pointer-fine:h-10 aria-invalid:border-destructive disabled:opacity-60";
export const smallButton = "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium ring-1 ring-inset ring-foreground/15 transition-colors hover:ring-foreground/35 disabled:opacity-50 pointer-fine:h-10";
export const solidButton = "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50 pointer-fine:h-10";
export const fieldError = "text-[13px] font-medium text-destructive";

/** What a server action answered, as one line to show the person. */
export function failureText(result: { ok: boolean; formError?: string; fieldErrors?: Record<string, string[] | undefined> } | null | undefined): string {
  if (!result) return "That did not save. Check your connection and try again.";
  if ("formError" in result && result.formError) return result.formError;
  const first = Object.values(result.fieldErrors ?? {}).find((m) => m?.length);
  return first?.[0] ?? "That did not save. Check your connection and try again.";
}

/** A person's initials in a circle, with their full name for screen readers and on hover. */
export function Initials({ name, className }: { name: string | null; className?: string }) {
  if (!name) return <span className={cn("text-xs text-muted-foreground", className)}>Unassigned</span>;
  return (
    <span title={name} className={cn("inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-foreground/80", className)}>
      <span aria-hidden>{initialsOf(name)}</span>
      <span className="sr-only">Assigned to {name}</span>
    </span>
  );
}

/**
 * Status and priority as quiet words, for rows and cards. The everyday values (To Do, Normal) are left out unless
 * asked for, so a list is not a wall of labels. Only High priority is given any weight.
 */
export function TaskFacts({ status, priority, always }: { status: TaskStatus; priority: TaskPriority; always?: boolean }) {
  const showStatus = always || status !== "todo";
  const showPriority = always || priority !== "normal";
  if (!showStatus && !showPriority) return null;
  return (
    <span className="text-sm text-muted-foreground">
      {showStatus ? statusLabels[status] : null}
      {showStatus && showPriority ? ", " : null}
      {showPriority ? <span className={priority === "high" ? "font-medium text-foreground" : undefined}>{priorityLabels[priority]} Priority</span> : null}
    </span>
  );
}

/** The due date in a few words, with Overdue written out when it is. */
export function DueText({ task, today, long }: { task: Pick<TaskView, "dueDate" | "status">; today: string; long?: boolean }) {
  if (!task.dueDate) return <span className="text-sm text-muted-foreground">No due date</span>;
  const overdue = isOverdue(task, today);
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <span className={overdue ? "font-medium text-destructive" : "text-muted-foreground"}>{task.dueDate === today ? "Due today" : `Due ${long ? formatDate(task.dueDate) : shortDay(task.dueDate)}`}</span>
      {overdue ? <Pill tone="warn">Overdue</Pill> : null}
    </span>
  );
}

/** Checklist progress as words and a thin bar. */
export function SubtaskProgress({ done, total }: { done: number; total: number }) {
  const text = subtaskText(done, total);
  if (!text) return null;
  return (
    <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
      <span aria-hidden className="h-1.5 w-12 overflow-hidden rounded-full bg-muted">
        <span className="block h-full rounded-full bg-sage" style={{ width: `${Math.round((done / total) * 100)}%` }} />
      </span>
      <span>
        {text}
        <span className="sr-only"> checklist steps done</span>
      </span>
    </span>
  );
}

/** The records a task is about, each a quiet link that opens the record. */
export function LinkChips({ links, max }: { links: LinkChip[]; max?: number }) {
  if (!links.length) return null;
  const shown = max ? links.slice(0, max) : links;
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {shown.map((link) => (
        <Link key={link.id} href={link.href} title={`${linkTypeLabels[link.type]}: ${link.label}`} className="inline-flex max-w-full items-center gap-1.5 underline-offset-2 hover:text-foreground hover:underline pointer-coarse:min-h-11">
          <Link2 aria-hidden className="size-3.5 shrink-0" strokeWidth={1.7} />
          <span className="max-w-[16rem] truncate">
            {linkTypeLabels[link.type]}: {link.label}
          </span>
        </Link>
      ))}
      {max && links.length > max ? <span>and {links.length - max} more</span> : null}
    </span>
  );
}
