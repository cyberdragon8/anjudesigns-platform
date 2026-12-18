"use client";

import { GripVertical } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { moveTaskOnBoard } from "@/app/(app)/projects/task-actions";
import { Pill } from "@/components/ui/panel";
import { boardColumns, moveOnBoard } from "@/lib/tasks/group";
import { statusLabels, taskStatuses, type TaskStatus, type TaskView } from "@/lib/tasks/model";
import { cn } from "@/lib/utils";
import { QuickAdd } from "./quick-add";
import { DueText, Initials, LinkChips, SubtaskProgress } from "./task-bits";
import { useTaskEdits } from "./use-task-edits";

// Where a picked up card would land: a column and a place in it, counted without the card itself.
type Grab = { id: string; status: TaskStatus; index: number; by: "keys" | "pointer" };

/**
 * The board: one column for each status. A card is moved with its handle, by dragging with a mouse or a finger,
 * or from the keyboard: Space picks it up, the arrow keys move it, Space drops it and Escape puts it back.
 */
export function TaskBoard({ projectId, tasks, today }: { projectId: string; tasks: TaskView[]; today: string }) {
  const { view, save, error } = useTaskEdits(tasks);
  const [grab, setGrab] = useState<Grab | null>(null);
  const [said, setSaid] = useState("");
  const grabRef = useRef<Grab | null>(null);
  const handles = useRef(new Map<string, HTMLButtonElement>());
  const helpId = useId();
  const columns = boardColumns(view);
  const titleOf = (id: string) => view.find((t) => t.id === id)?.title ?? "the task";

  const hold = useCallback((next: Grab | null) => {
    grabRef.current = next;
    setGrab(next);
  }, []);

  // Moving a card between columns with the keyboard draws it again in its new column, so focus is put back on its handle.
  useEffect(() => {
    if (grab?.by === "keys") handles.current.get(grab.id)?.focus();
  }, [grab]);

  const drop = useCallback(
    (g: Grab) => {
      hold(null);
      const moves = moveOnBoard(view, g.id, g.status, g.index);
      if (!moves.length) return setSaid(`${titleOf(g.id)} stayed where it was.`);
      setSaid(`${titleOf(g.id)} dropped in ${statusLabels[g.status]}, place ${g.index + 1}.`);
      save(Object.fromEntries(moves.map((m) => [m.id, { status: m.status, sortOrder: m.sortOrder }])), () => moveTaskOnBoard({ taskId: g.id, status: g.status, index: g.index }));
    },
    // titleOf reads the same tasks as view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view, save, hold],
  );

  const others = (status: TaskStatus, id: string) => columns.find((c) => c.status === status)!.tasks.filter((t) => t.id !== id);

  const onKeys = (e: ReactKeyboardEvent, task: TaskView, index: number) => {
    const pick = e.key === " " || e.key === "Enter";
    if (!grab) {
      if (!pick) return;
      e.preventDefault();
      hold({ id: task.id, status: task.status, index, by: "keys" });
      return setSaid(`Picked up ${task.title}. It is in ${statusLabels[task.status]}, place ${index + 1}. Use the arrow keys to move it, Space to drop it, or Escape to put it back.`);
    }
    if (grab.id !== task.id) return;
    if (pick) {
      e.preventDefault();
      return drop(grab);
    }
    if (e.key === "Escape") {
      e.preventDefault();
      hold(null);
      return setSaid(`${task.title} was put back.`);
    }
    const at = taskStatuses.indexOf(grab.status);
    let next: Grab | null = null;
    if (e.key === "ArrowRight" && at < taskStatuses.length - 1) next = { ...grab, status: taskStatuses[at + 1], index: Math.min(grab.index, others(taskStatuses[at + 1], grab.id).length) };
    if (e.key === "ArrowLeft" && at > 0) next = { ...grab, status: taskStatuses[at - 1], index: Math.min(grab.index, others(taskStatuses[at - 1], grab.id).length) };
    if (e.key === "ArrowUp" && grab.index > 0) next = { ...grab, index: grab.index - 1 };
    if (e.key === "ArrowDown" && grab.index < others(grab.status, grab.id).length) next = { ...grab, index: grab.index + 1 };
    if (e.key.startsWith("Arrow")) e.preventDefault();
    if (!next) return;
    hold(next);
    setSaid(`${task.title} is over ${statusLabels[next.status]}, place ${next.index + 1}.`);
  };

  const onPointerDown = (e: ReactPointerEvent, task: TaskView, index: number) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    hold({ id: task.id, status: task.status, index, by: "pointer" });
    const move = (event: PointerEvent) => {
      const column = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-column]");
      const current = grabRef.current;
      if (!column || !current) return;
      const status = column.dataset.column as TaskStatus;
      const cards = [...column.querySelectorAll<HTMLElement>("[data-card]")].filter((el) => el.dataset.card !== current.id);
      const place = cards.filter((el) => {
        const box = el.getBoundingClientRect();
        return event.clientY > box.top + box.height / 2;
      }).length;
      if (status !== current.status || place !== current.index) hold({ ...current, status, index: place });
    };
    const end = (event: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      const current = grabRef.current;
      if (!current) return;
      if (event.type === "pointercancel") return hold(null);
      drop(current);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  const markerClass = "h-1.5 rounded-full bg-brand";

  return (
    <section aria-label="Task board">
      <p id={helpId} className="mb-4 max-w-3xl text-sm text-muted-foreground">
        Drag a card by its handle to change its status or its place. From the keyboard, press Space on a handle to pick the card up, use the arrow keys to move it, then Space to drop it or Escape to put it back.
      </p>
      <p aria-live="assertive" className="sr-only">
        {said}
      </p>
      {error ? (
        <p role="alert" className="mb-4 text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
      <div className={cn("-mx-1 grid snap-x auto-cols-[minmax(17rem,1fr)] grid-flow-col gap-4 overflow-x-auto px-1 pb-3", grab?.by === "pointer" && "cursor-grabbing select-none")}>
        {columns.map((column) => {
          // With the keyboard the card is shown where it would land. With a pointer it stays put and a line marks the place.
          const live = grab?.by === "keys";
          const rest = grab ? column.tasks.filter((t) => t.id !== grab.id) : column.tasks;
          const held = grab ? view.find((t) => t.id === grab.id) : undefined;
          const shown = live && held ? (grab.status === column.status ? [...rest.slice(0, grab.index), held, ...rest.slice(grab.index)] : rest) : column.tasks;
          const markAt = grab?.by === "pointer" && grab.status === column.status ? (rest[grab.index]?.id ?? "end") : null;
          return (
            <section key={column.status} data-column={column.status} aria-label={`${column.label}, ${column.tasks.length} ${column.tasks.length === 1 ? "task" : "tasks"}`} className={cn("flex min-h-40 snap-start flex-col rounded-2xl bg-muted/60 p-3 ring-1 ring-foreground/[0.06]", grab?.status === column.status && "ring-2 ring-brand/50")}>
              <h2 className="flex items-baseline justify-between gap-3 px-1.5 pb-3 font-sans text-[15px] font-semibold">
                {column.label}
                <span className="text-sm font-normal text-muted-foreground">{column.tasks.length}</span>
              </h2>
              <ul className="grid content-start gap-2.5">
                {shown.map((task, index) => {
                  const mine = grab?.id === task.id;
                  // A card's place is counted without the card that is being moved.
                  const place = rest.findIndex((t) => t.id === task.id);
                  return (
                    <li key={task.id} className="contents">
                      {markAt === task.id ? <div aria-hidden className={markerClass} /> : null}
                      <article data-card={task.id} className={cn("rounded-xl bg-card p-3 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]", mine && grab?.by === "keys" && "ring-2 ring-brand", mine && grab?.by === "pointer" && "opacity-50")}>
                        <div className="flex items-start gap-1.5">
                          <button
                            type="button"
                            ref={(el) => {
                              if (el) handles.current.set(task.id, el);
                              else handles.current.delete(task.id);
                            }}
                            aria-label={`Move ${task.title}`}
                            aria-describedby={helpId}
                            aria-pressed={mine}
                            className="-ml-1.5 inline-flex size-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground pointer-fine:size-8"
                            onKeyDown={(e) => onKeys(e, task, mine ? grab!.index : place < 0 ? index : place)}
                            onPointerDown={(e) => onPointerDown(e, task, place < 0 ? index : place)}
                          >
                            <GripVertical aria-hidden className="size-4" strokeWidth={1.8} />
                          </button>
                          <div className="min-w-0 flex-1">
                            <Link href={`/projects/${projectId}/tasks/${task.id}`} className={cn("inline-flex min-h-11 items-center font-medium leading-snug break-words underline-offset-4 hover:underline pointer-fine:min-h-8", task.status === "done" && "text-muted-foreground line-through")}>
                              {task.title}
                            </Link>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                              <Initials name={task.owner} />
                              <DueText task={task} today={today} />
                              {task.priority === "high" ? <Pill tone="warn">High Priority</Pill> : null}
                            </div>
                            {task.subtasksTotal || task.links.length ? (
                              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                                <SubtaskProgress done={task.subtasksDone} total={task.subtasksTotal} />
                                <LinkChips links={task.links} max={1} />
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </article>
                    </li>
                  );
                })}
                {markAt === "end" ? <li aria-hidden className={markerClass} /> : null}
              </ul>
              {shown.length ? null : <p className="px-1.5 py-2 text-sm text-muted-foreground">Nothing in {column.label}.</p>}
              {column.status === "done" ? null : (
                <div className="mt-auto pt-3">
                  <QuickAdd projectId={projectId} status={column.status} label={`Add a task to ${column.label}`} placeholder="Add a task" />
                </div>
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}
