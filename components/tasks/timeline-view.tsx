"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { patchTask, savePhase } from "@/app/(app)/projects/task-actions";
import { formatDate } from "@/lib/format";
import { isOverdue, statusLabels, type PhaseView, type TaskView } from "@/lib/tasks/model";
import type { Milestone } from "@/lib/tasks/queries";
import { movedBy, phaseSpan, shiftDependents, type DateChange } from "@/lib/tasks/schedule";
import { barBox, daysFromPixels, dayWidth, draggedDates, timelineRange, timelineTicks, zoomLabels, zooms, type DragMode, type Zoom } from "@/lib/tasks/timeline";
import { cn } from "@/lib/utils";
import { PhaseMoveOffer, type PhaseOffer } from "./phase-offer";
import { control, failureText } from "./task-bits";
import { useTaskEdits } from "./use-task-edits";

const ROW = 48;
const HEAD = 40;
type PhaseDates = { plannedStart: string | null; plannedEnd: string | null };
type Drag = { kind: "task" | "phase"; id: string; mode: DragMode; x: number; from: DateChange; days: number };

const barTone: Record<TaskView["status"], string> = { todo: "bg-slate text-white dark:text-[#1c1a18]", in_progress: "bg-ochre text-white dark:text-[#1c1a18]", waiting: "bg-plum text-white dark:text-[#1c1a18]", done: "bg-sage/50 text-foreground" };
const milestoneWords: Record<Milestone["kind"], string> = { target: "Target Date", presentation: "Presentation", delivery: "Delivery", install: "Install Day" };
const span = (start: string | null, end: string | null) => (start && end && start !== end ? `${formatDate(start)} to ${formatDate(end)}` : formatDate(end ?? start));
const keyHelp = "Use the left and right arrow keys to move it by a day, with Shift by a week. Hold Alt to change only the end date.";

/**
 * The timeline: each phase as a bar across its planned dates with its tasks underneath, a line for today, and the
 * dates already on the project (target date, presentations, deliveries and install days) shown for reference.
 * Bars are dragged to move them or pulled by an end to change one date. The same dates can be typed in the table.
 */
export function TaskTimeline({ projectId, tasks, phases, milestones, today }: { projectId: string; tasks: TaskView[]; phases: PhaseView[]; milestones: Milestone[]; today: string }) {
  const router = useRouter();
  const { view, save, preview, drop, error, setError } = useTaskEdits(tasks);
  const [zoom, setZoom] = useState<Zoom>("weeks");
  const [mode, setMode] = useState<"chart" | "table">("chart");
  const [phaseLocal, setPhaseLocal] = useState<{ base: PhaseView[]; map: Record<string, PhaseDates> }>({ base: phases, map: {} });
  const [offer, setOffer] = useState<PhaseOffer | null>(null);
  const drag = useRef<Drag | null>(null);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const scroller = useRef<HTMLDivElement>(null);

  const phaseMap = phaseLocal.base === phases ? phaseLocal.map : null;
  const phaseView = useMemo(() => phases.map((p) => (phaseMap?.[p.id] ? { ...p, ...phaseMap[p.id] } : p)), [phases, phaseMap]);
  const setPhaseDates = (id: string, dates: PhaseDates | null) =>
    setPhaseLocal((prev) => {
      const map = { ...(prev.base === phases ? prev.map : {}) };
      if (dates) map[id] = dates;
      else delete map[id];
      return { base: phases, map };
    });

  const w = dayWidth[zoom];
  const range = useMemo(() => timelineRange([...tasks.flatMap((t) => [t.startDate, t.dueDate]), ...phases.flatMap((p) => [p.plannedStart, p.plannedEnd]), ...milestones.map((m) => m.date)], today), [tasks, phases, milestones, today]);
  const ticks = timelineTicks(range, zoom);
  const todayLeft = barBox(range, today, today, zoom).left;

  // Open the chart with today in view.
  useEffect(() => {
    if (mode === "chart" && scroller.current) scroller.current.scrollLeft = Math.max(0, todayLeft - 120);
    // Only when the chart is first shown or the zoom changes, not while dragging.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, zoom]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => clearTimeout(timer));
  }, []);

  const known = new Set(phaseView.map((p) => p.id));
  const dated = view.filter((t) => t.startDate || t.dueDate);
  const undated = view.length - dated.length;
  const byDate = (a: TaskView, b: TaskView) => (a.startDate ?? a.dueDate ?? "").localeCompare(b.startDate ?? b.dueDate ?? "") || a.title.localeCompare(b.title);
  const groups = [
    ...[...phaseView].sort((a, b) => a.sortOrder - b.sortOrder).map((phase) => ({ phase, tasks: dated.filter((t) => t.phaseId === phase.id).sort(byDate) })),
    ...(dated.some((t) => !t.phaseId || !known.has(t.phaseId)) ? [{ phase: null, tasks: dated.filter((t) => !t.phaseId || !known.has(t.phaseId)).sort(byDate) }] : []),
  ];
  type Row = { key: string; phase?: PhaseView | null; task?: TaskView; milestones?: true };
  const rows: Row[] = [...(milestones.length ? [{ key: "milestones", milestones: true as const }] : []), ...groups.flatMap((g) => [{ key: `phase:${g.phase?.id ?? "none"}`, phase: g.phase }, ...g.tasks.map((task) => ({ key: task.id, task }))])];
  const rowOf = new Map(rows.map((r, i) => [r.key, i]));
  const original = (id: string) => tasks.find((t) => t.id === id)!;

  // ----- Tasks -----

  /** The changes to show while a task is dragged or nudged: its new dates, and the tasks after it moved to match. */
  const withDependents = (id: string, next: DateChange) => {
    const from = original(id);
    const moved = shiftDependents(tasks, id, movedBy(from, next));
    // Every task that could be affected is listed, so one that moved a moment ago goes back when the drag does.
    const reach = shiftDependents(tasks, id, 1);
    const patches: Record<string, Partial<TaskView>> = { [id]: next };
    for (const dependent of reach.keys()) patches[dependent] = moved.get(dependent) ?? { startDate: original(dependent).startDate, dueDate: original(dependent).dueDate };
    return patches;
  };

  const commitTask = (id: string, next: DateChange) => {
    const from = original(id);
    if (next.startDate === from.startDate && next.dueDate === from.dueDate) return drop(Object.keys(withDependents(id, next)));
    return save(withDependents(id, next), () => patchTask(id, { startDate: next.startDate ?? "", dueDate: next.dueDate ?? "" }));
  };

  const nudgeTask = (e: ReactKeyboardEvent, task: TaskView) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const days = (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 7 : 1);
    const next = draggedDates({ startDate: task.startDate, dueDate: task.dueDate }, e.altKey ? "end" : "move", days);
    preview(withDependents(task.id, next));
    // Several presses in a row are saved once, a moment after the last.
    clearTimeout(timers.current.get(task.id));
    timers.current.set(
      task.id,
      setTimeout(() => {
        timers.current.delete(task.id);
        commitTask(task.id, next);
      }, 600),
    );
  };

  // ----- Phases -----

  const commitPhase = async (phase: PhaseView, next: PhaseDates) => {
    const from = phases.find((p) => p.id === phase.id)!;
    if (next.plannedStart === from.plannedStart && next.plannedEnd === from.plannedEnd) return setPhaseDates(phase.id, null);
    setError(null);
    setPhaseDates(phase.id, next);
    const result = await savePhase(projectId, phase.id, { name: phase.name, plannedStart: next.plannedStart ?? "", plannedEnd: next.plannedEnd ?? "" }).catch(() => null);
    if (!result || !result.ok) {
      setPhaseDates(phase.id, null);
      return setError(failureText(result));
    }
    if (result.tasksToMove) setOffer({ phaseId: phase.id, name: phase.name, days: result.movedDays, count: result.tasksToMove });
    router.refresh();
  };

  const nudgePhase = (e: ReactKeyboardEvent, phase: PhaseView) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const days = (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 7 : 1);
    const moved = draggedDates({ startDate: phase.plannedStart, dueDate: phase.plannedEnd }, e.altKey ? "end" : "move", days);
    const next = { plannedStart: moved.startDate, plannedEnd: moved.dueDate };
    setPhaseDates(phase.id, next);
    clearTimeout(timers.current.get(phase.id));
    timers.current.set(
      phase.id,
      setTimeout(() => {
        timers.current.delete(phase.id);
        commitPhase(phase, next);
      }, 600),
    );
  };

  // ----- Dragging, for both -----

  const startDrag = (e: ReactPointerEvent<HTMLElement>, kind: Drag["kind"], id: string, from: DateChange) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const handle = (e.target as HTMLElement).closest<HTMLElement>("[data-end]")?.dataset.end as DragMode | undefined;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { kind, id, mode: handle ?? "move", x: e.clientX, from, days: 0 };
  };
  const datesOf = (d: Drag) => draggedDates(d.from, d.mode, d.days);
  const moveDrag = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const days = daysFromPixels(e.clientX - d.x, zoom);
    if (days === d.days) return;
    d.days = days;
    const next = datesOf(d);
    if (d.kind === "task") preview(withDependents(d.id, next));
    else setPhaseDates(d.id, { plannedStart: next.startDate, plannedEnd: next.dueDate });
  };
  const endDrag = (cancelled = false) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const next = cancelled ? d.from : datesOf(d);
    if (d.kind === "task") commitTask(d.id, next);
    else commitPhase(phaseView.find((p) => p.id === d.id)!, { plannedStart: next.startDate, plannedEnd: next.dueDate });
  };
  const dragProps = (kind: Drag["kind"], id: string, from: DateChange) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => startDrag(e, kind, id, from),
    onPointerMove: moveDrag,
    onPointerUp: () => endDrag(),
    onPointerCancel: () => endDrag(true),
  });
  const ends = (
    <>
      <span data-end="start" aria-hidden className="absolute inset-y-0 left-0 w-2.5 cursor-ew-resize rounded-l-full pointer-coarse:w-4" />
      <span data-end="end" aria-hidden className="absolute inset-y-0 right-0 w-2.5 cursor-ew-resize rounded-r-full pointer-coarse:w-4" />
    </>
  );

  // Lines from a task to the one that comes after it.
  const links = dated.flatMap((task) => {
    const before = task.dependsOnId ? dated.find((t) => t.id === task.dependsOnId) : null;
    if (!before || !rowOf.has(task.id) || !rowOf.has(before.id)) return [];
    const a = barBox(range, before.startDate ?? before.dueDate!, before.dueDate ?? before.startDate!, zoom);
    const b = barBox(range, task.startDate ?? task.dueDate!, task.dueDate ?? task.startDate!, zoom);
    const y1 = HEAD + rowOf.get(before.id)! * ROW + ROW / 2;
    const y2 = HEAD + rowOf.get(task.id)! * ROW + ROW / 2;
    return [{ key: task.id, d: `M ${a.left + a.width} ${y1} h 8 V ${y2} H ${b.left - 2}` }];
  });

  const segmented = "inline-flex h-11 items-center rounded-full px-4 font-medium transition-colors pointer-fine:h-9";
  const picked = "bg-card text-foreground shadow-[var(--shadow-soft)]";
  const unpicked = "text-muted-foreground hover:text-foreground";

  return (
    <section aria-label="Timeline">
      <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <div role="group" aria-label="Show the timeline as" className="inline-flex rounded-full bg-muted p-1 text-sm">
          {(["chart", "table"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} className={cn(segmented, mode === m ? picked : unpicked)} onClick={() => setMode(m)}>
              {m === "chart" ? "Chart" : "Table"}
            </button>
          ))}
        </div>
        {mode === "chart" ? (
          <>
            <div role="group" aria-label="Zoom" className="inline-flex rounded-full bg-muted p-1 text-sm">
              {zooms.map((z) => (
                <button key={z} type="button" aria-pressed={zoom === z} className={cn(segmented, zoom === z ? picked : unpicked)} onClick={() => setZoom(z)}>
                  {zoomLabels[z]}
                </button>
              ))}
            </div>
            <button type="button" className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4 pointer-fine:min-h-0" onClick={() => scroller.current?.scrollTo({ left: Math.max(0, todayLeft - 120), behavior: "smooth" })}>
              Go to Today
            </button>
          </>
        ) : null}
      </div>

      {offer ? <PhaseMoveOffer offer={offer} onDone={() => setOffer(null)} /> : null}
      {error ? (
        <p role="alert" className="mb-4 text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}

      {mode === "chart" ? (
        <>
          <p className="mb-3 max-w-3xl text-sm text-muted-foreground">Drag a bar to move it, or pull one end to change a single date. Tasks set to come after another move with it. Every date can also be typed in the Table.</p>
          <div ref={scroller} className="overflow-x-auto rounded-2xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
            <div className="relative flex w-max min-w-full">
              {/* Names stay in view while the chart scrolls sideways. */}
              <div className="sticky left-0 z-20 w-36 shrink-0 border-r border-border/70 bg-card sm:w-60">
                <div style={{ height: HEAD }} className="flex items-center border-b border-border/70 px-3 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground sm:px-4">
                  Phase and Task
                </div>
                {rows.map((row) => (
                  <div key={row.key} style={{ height: ROW }} className={cn("flex items-center gap-2 border-b border-border/50 px-3 text-sm sm:px-4", row.phase !== undefined && "bg-muted/50 font-semibold", row.phase?.current && "text-brand")}>
                    {row.milestones ? (
                      <span className="font-semibold">Project Dates</span>
                    ) : row.task ? (
                      <Link href={`/projects/${projectId}/tasks/${row.task.id}`} title={row.task.title} className={cn("truncate underline-offset-4 hover:underline", row.task.status === "done" && "text-muted-foreground line-through")}>
                        {row.task.title}
                      </Link>
                    ) : (
                      <span className="truncate" title={row.phase?.name ?? "No Phase"}>
                        {row.phase?.name ?? "No Phase"}
                        {row.phase?.current ? <span className="sr-only">, the current stage</span> : null}
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <div className="relative" style={{ width: range.days * w }}>
                <div style={{ height: HEAD }} className="relative border-b border-border/70">
                  {ticks.filter((t) => t.label).map((t) => (
                    <span key={t.date} style={{ left: t.offset * w }} className="absolute top-0 flex h-full items-center pl-1.5 text-xs whitespace-nowrap text-muted-foreground">
                      {t.label}
                    </span>
                  ))}
                </div>
                {/* Week and month lines, and today. */}
                <div aria-hidden className="pointer-events-none absolute inset-0">
                  {ticks.map((t) => (
                    <span key={t.date} style={{ left: t.offset * w }} className={cn("absolute inset-y-0 w-px", t.major ? "bg-border/80" : "bg-border/40")} />
                  ))}
                  <span style={{ left: todayLeft + w / 2 }} className="absolute inset-y-0 w-0.5 bg-brand" />
                </div>
                <span style={{ left: todayLeft + w / 2 + 6, top: HEAD - 18 }} className="pointer-events-none absolute z-10 rounded bg-brand px-1.5 text-[11px] font-semibold text-white dark:text-[#1c1a18]">
                  Today
                </span>
                <svg aria-hidden className="pointer-events-none absolute inset-0 text-foreground/45" width={range.days * w} height={HEAD + rows.length * ROW}>
                  <defs>
                    <marker id="task-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
                      <path d="M0 0 L8 4 L0 8 z" fill="currentColor" />
                    </marker>
                  </defs>
                  {links.map((l) => (
                    <path key={l.key} d={l.d} fill="none" stroke="currentColor" strokeWidth="1.5" markerEnd="url(#task-arrow)" />
                  ))}
                </svg>

                {rows.map((row) => {
                  if (row.milestones) {
                    return (
                      <ul key={row.key} aria-label="Project dates, for reference" style={{ height: ROW }} className="relative border-b border-border/50">
                        {milestones.map((m) => (
                          <li key={m.key} style={{ left: barBox(range, m.date, m.date, zoom).left + w / 2 - 7 }} className="absolute top-0 flex h-full items-center gap-1.5 whitespace-nowrap" title={`${m.label}, ${formatDate(m.date)}`}>
                            <span aria-hidden className={cn("size-3.5 rotate-45 rounded-[3px]", m.kind === "target" ? "bg-foreground" : m.kind === "presentation" ? "bg-plum" : m.kind === "install" ? "bg-sage" : "bg-clay")} />
                            <span className="rounded bg-card/90 px-1 text-xs">
                              <span className="sr-only">{milestoneWords[m.kind]}: </span>
                              {m.label}
                              <span className="sr-only">, {formatDate(m.date)}</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    );
                  }
                  if (row.task) {
                    const task = row.task;
                    const start = task.startDate ?? task.dueDate!;
                    const end = task.dueDate ?? task.startDate!;
                    const box = barBox(range, start, end, zoom);
                    const single = !task.startDate || !task.dueDate;
                    const label = `${task.title}, ${statusLabels[task.status]}, ${single ? `due ${formatDate(end)}` : span(start, end)}${isOverdue(task, today) ? ", overdue" : ""}. ${keyHelp}`;
                    return (
                      <div key={row.key} style={{ height: ROW }} className="relative border-b border-border/50">
                        {single ? (
                          <div role="button" tabIndex={0} aria-label={label} aria-roledescription="Milestone" title={`${task.title}, due ${formatDate(end)}`} style={{ left: box.left + w / 2 - 14 }} className="absolute top-1/2 flex size-7 -translate-y-1/2 cursor-grab touch-none items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-11 pointer-coarse:-ml-2" onKeyDown={(e) => nudgeTask(e, task)} {...dragProps("task", task.id, { startDate: original(task.id).startDate, dueDate: original(task.id).dueDate })}>
                            <span aria-hidden className={cn("size-4 rotate-45 rounded-[3px]", barTone[task.status], isOverdue(task, today) && "ring-2 ring-destructive")} />
                          </div>
                        ) : (
                          <div role="button" tabIndex={0} aria-label={label} aria-roledescription="Timeline bar" title={`${task.title}, ${span(start, end)}`} style={{ left: box.left, width: box.width }} className={cn("absolute top-1/2 h-7 -translate-y-1/2 cursor-grab touch-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 pointer-coarse:h-11", barTone[task.status], isOverdue(task, today) && "ring-2 ring-destructive")} onKeyDown={(e) => nudgeTask(e, task)} {...dragProps("task", task.id, { startDate: original(task.id).startDate, dueDate: original(task.id).dueDate })}>
                            {ends}
                          </div>
                        )}
                      </div>
                    );
                  }
                  const phase = row.phase;
                  const inside = phase ? dated.filter((t) => t.phaseId === phase.id) : [];
                  const drawn = phase ? phaseSpan(phase, inside) : null;
                  const planned = Boolean(phase?.plannedStart && phase.plannedEnd);
                  const box = drawn ? barBox(range, drawn.start, drawn.end, zoom) : null;
                  return (
                    <div key={row.key} style={{ height: ROW }} className="relative border-b border-border/50 bg-muted/30">
                      {phase && box && drawn ? (
                        planned ? (
                          <div role="button" tabIndex={0} aria-label={`${phase.name} phase, ${span(drawn.start, drawn.end)}${phase.current ? ", the current stage" : ""}. ${keyHelp}`} aria-roledescription="Phase bar" title={`${phase.name}, ${span(drawn.start, drawn.end)}`} style={{ left: box.left, width: box.width }} className={cn("absolute top-1/2 h-4 -translate-y-1/2 cursor-grab touch-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 pointer-coarse:h-11", phase.current ? "bg-brand" : "bg-foreground/70")} onKeyDown={(e) => nudgePhase(e, phase)} {...dragProps("phase", phase.id, { startDate: phases.find((p) => p.id === phase.id)!.plannedStart, dueDate: phases.find((p) => p.id === phase.id)!.plannedEnd })}>
                            {ends}
                          </div>
                        ) : (
                          <div role="img" aria-label={`${phase.name} phase, ${span(drawn.start, drawn.end)}, taken from its tasks. Give it planned dates in the Table to move it.`} title={`${phase.name}, ${span(drawn.start, drawn.end)}, from its tasks`} style={{ left: box.left, width: box.width }} className="absolute top-1/2 h-3 -translate-y-1/2 rounded-full border-2 border-dashed border-foreground/40" />
                        )
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <ul aria-label="What the bars mean" className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-muted-foreground">
            {(["todo", "in_progress", "waiting", "done"] as const).map((s) => (
              <li key={s} className="inline-flex items-center gap-2">
                <span aria-hidden className={cn("h-2 w-6 rounded-full", barTone[s])} />
                {statusLabels[s]}
              </li>
            ))}
            <li className="inline-flex items-center gap-2">
              <span aria-hidden className="h-2 w-6 rounded-full bg-brand" />
              Current Stage and Today
            </li>
            <li className="inline-flex items-center gap-2">
              <span aria-hidden className="h-2 w-6 rounded-full ring-2 ring-destructive" />
              Overdue
            </li>
          </ul>
          {undated ? (
            <p className="mt-3 text-sm text-muted-foreground">
              {undated === 1 ? "1 task has no dates and is not drawn." : `${undated} tasks have no dates and are not drawn.`} Give {undated === 1 ? "it" : "them"} dates in the Table.
            </p>
          ) : null}
        </>
      ) : (
        <TimelineTable projectId={projectId} tasks={view} phases={phaseView} milestones={milestones} onTask={(task, change) => save({ [task.id]: change.view }, () => patchTask(task.id, change.input))} onPhase={commitPhase} />
      )}
    </section>
  );
}

const th = "px-3 py-2.5 text-left text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground first:pl-6 last:pr-6";
const td = "px-3 py-2 align-middle first:pl-6 last:pr-6";

/** The timeline as a table: every phase and task with its dates and the task it comes after, all editable. */
function TimelineTable({ projectId, tasks, phases, milestones, onTask, onPhase }: { projectId: string; tasks: TaskView[]; phases: PhaseView[]; milestones: Milestone[]; onTask: (task: TaskView, change: { view: Partial<TaskView>; input: Record<string, string> }) => void; onPhase: (phase: PhaseView, dates: PhaseDates) => void }) {
  const known = new Set(phases.map((p) => p.id));
  const byDate = (a: TaskView, b: TaskView) => (a.startDate ?? a.dueDate ?? "9999").localeCompare(b.startDate ?? b.dueDate ?? "9999") || a.title.localeCompare(b.title);
  const loose = tasks.filter((t) => !t.phaseId || !known.has(t.phaseId)).sort(byDate);
  const taskRow = (task: TaskView) => (
    <tr key={task.id}>
      <th scope="row" className={cn(td, "max-w-[18rem] text-left font-normal")}>
        <Link href={`/projects/${projectId}/tasks/${task.id}`} className={cn("inline-flex min-h-11 items-center break-words underline-offset-4 hover:underline pointer-fine:min-h-0", task.status === "done" && "text-muted-foreground line-through")}>
          {task.title}
        </Link>
      </th>
      <td className={td}>
        <input type="date" aria-label={`Start date for ${task.title}`} value={task.startDate ?? ""} max={task.dueDate ?? undefined} className={cn(control, "w-40")} onChange={(e) => onTask(task, { view: { startDate: e.target.value || null }, input: { startDate: e.target.value } })} />
      </td>
      <td className={td}>
        <input type="date" aria-label={`Due date for ${task.title}`} value={task.dueDate ?? ""} min={task.startDate ?? undefined} className={cn(control, "w-40")} onChange={(e) => onTask(task, { view: { dueDate: e.target.value || null }, input: { dueDate: e.target.value } })} />
      </td>
      <td className={td}>
        <select aria-label={`${task.title} comes after`} value={task.dependsOnId ?? ""} className={cn(control, "w-52")} onChange={(e) => onTask(task, { view: { dependsOnId: e.target.value || null }, input: { dependsOnId: e.target.value } })}>
          <option value="">Nothing</option>
          {tasks.filter((t) => t.id !== task.id).map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
      </td>
      <td className={cn(td, "whitespace-nowrap text-sm text-muted-foreground")}>{statusLabels[task.status]}</td>
    </tr>
  );
  return (
    <div className="grid gap-6">
      <div className="overflow-x-auto rounded-2xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
        <table className="w-full min-w-[46rem] border-collapse text-sm">
          <caption className="sr-only">Phases and tasks with their dates</caption>
          <thead className="border-b border-border/70">
            <tr>
              <th scope="col" className={th}>
                Phase and Task
              </th>
              <th scope="col" className={th}>
                Start
              </th>
              <th scope="col" className={th}>
                End or Due
              </th>
              <th scope="col" className={th}>
                Comes After
              </th>
              <th scope="col" className={th}>
                Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {[...phases].sort((a, b) => a.sortOrder - b.sortOrder).flatMap((phase) => [
              <tr key={phase.id} className="bg-muted/50">
                <th scope="row" className={cn(td, "text-left font-semibold", phase.current && "text-brand")}>
                  {phase.name}
                  {phase.current ? <span className="ml-2 text-xs font-medium">Current Stage</span> : null}
                </th>
                <td className={td}>
                  <input type="date" aria-label={`Planned start of ${phase.name}`} value={phase.plannedStart ?? ""} max={phase.plannedEnd ?? undefined} className={cn(control, "w-40")} onChange={(e) => onPhase(phase, { plannedStart: e.target.value || null, plannedEnd: phase.plannedEnd })} />
                </td>
                <td className={td}>
                  <input type="date" aria-label={`Planned end of ${phase.name}`} value={phase.plannedEnd ?? ""} min={phase.plannedStart ?? undefined} className={cn(control, "w-40")} onChange={(e) => onPhase(phase, { plannedStart: phase.plannedStart, plannedEnd: e.target.value || null })} />
                </td>
                <td className={td} />
                <td className={cn(td, "text-sm text-muted-foreground")}>Phase</td>
              </tr>,
              ...tasks.filter((t) => t.phaseId === phase.id).sort(byDate).map(taskRow),
            ])}
            {loose.length ? (
              <tr className="bg-muted/50">
                <th scope="row" colSpan={5} className={cn(td, "text-left font-semibold")}>
                  No Phase
                </th>
              </tr>
            ) : null}
            {loose.map(taskRow)}
          </tbody>
        </table>
      </div>
      {milestones.length ? (
        <div className="overflow-x-auto rounded-2xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
          <table className="w-full border-collapse text-sm">
            <caption className="px-6 pt-5 pb-3 text-left font-heading text-[1.5rem] leading-tight">Project Dates</caption>
            <thead className="border-y border-border/70">
              <tr>
                <th scope="col" className={th}>
                  Date
                </th>
                <th scope="col" className={th}>
                  What
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {milestones.map((m) => (
                <tr key={m.key}>
                  <td className={cn(td, "py-3 whitespace-nowrap")}>{formatDate(m.date)}</td>
                  <td className={cn(td, "py-3")}>{m.label}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-border/70 px-6 py-3 text-sm text-muted-foreground">These come from the project&rsquo;s target date, its presentations and its calendar. Change them there.</p>
        </div>
      ) : null}
    </div>
  );
}
