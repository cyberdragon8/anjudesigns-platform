import { stages, type Stage } from "@/lib/validation/projects";
import type { TemplateContent, TemplatePhase, TemplateTask } from "@/lib/validation/tasks";
import { addDays, diffDays, type TaskPriority } from "./model";

// Project templates: a named set of phases and tasks with dates counted from the project start or from the
// start of each phase. Pure, so turning a template into real dates can be tested.

export const STANDARD_TEMPLATE_KEY = "standard_residential";
export const STANDARD_TEMPLATE_NAME = "Standard Residential Project";

export type ResolvedTask = { title: string; notes: string | null; startDate: string | null; dueDate: string | null; priority: TaskPriority; assigneeId: string | null; subtasks: string[]; tags: string[] };
export type ResolvedPhase = { name: string; stage: Stage | null; plannedStart: string | null; plannedEnd: string | null; tasks: ResolvedTask[] };

/** The key a template phase is matched to a project's phase by: its stage, or its name for a custom phase. */
export const phaseKey = (phase: { stage: string | null; name: string }) => (phase.stage ? `stage:${phase.stage}` : `name:${phase.name.trim().toLowerCase()}`);

/**
 * Turns a template into phases and tasks with real dates and people.
 *
 * start is the day everything counts from: the project's start date, or today when it has none. A phase starts
 * its offset after that, unless the project already has a start for that phase (phaseStarts), which wins. A
 * task's due date counts from the project start or from its phase's start, and it starts its duration before
 * that. A task with no offset gets no dates. "Project designer" becomes the project's designer, and a named
 * person is kept only while they are still on the team.
 */
export function resolveTemplate(content: TemplateContent, input: { start: string; designerId: string | null; teamIds: string[]; phaseStarts?: Map<string, string> }): ResolvedPhase[] {
  const team = new Set(input.teamIds);
  return content.phases.map((phase) => {
    const existing = input.phaseStarts?.get(phaseKey(phase)) ?? null;
    const plannedStart = existing ?? (phase.startOffsetDays == null ? null : addDays(input.start, phase.startOffsetDays));
    const plannedEnd = plannedStart && phase.lengthDays != null ? addDays(plannedStart, phase.lengthDays) : null;
    const tasks = phase.tasks.map((task): ResolvedTask => {
      const anchor = task.anchor === "phase" ? (plannedStart ?? input.start) : input.start;
      const dueDate = task.offsetDays == null ? null : addDays(anchor, task.offsetDays);
      const assigneeId = task.assignee.kind === "designer" ? input.designerId : task.assignee.kind === "person" && team.has(task.assignee.userId) ? task.assignee.userId : null;
      return { title: task.title, notes: task.notes || null, startDate: dueDate && task.durationDays > 0 ? addDays(dueDate, -task.durationDays) : null, dueDate, priority: task.priority, assigneeId: assigneeId && team.has(assigneeId) ? assigneeId : null, subtasks: task.subtasks, tags: task.tags };
    });
    return { name: phase.name, stage: phase.stage, plannedStart, plannedEnd, tasks };
  });
}

type SourceTask = { title: string; notes: string | null; startDate: string | null; dueDate: string | null; priority: TaskPriority; assigneeId: string | null; phaseId: string | null; subtasks: string[]; tags: string[] };
type SourcePhase = { id: string; name: string; stage: string | null; plannedStart: string | null; plannedEnd: string | null };

const clampDays = (n: number, max: number) => Math.max(0, Math.min(max, n));

/**
 * The reverse: a project's phases and tasks as a template. Dates become days from the project start (or from the
 * earliest date on the project when it has no start date). The project's designer becomes "project designer" so
 * the template suits whoever runs the next project. Phases with no tasks and no dates are left out.
 */
export function toTemplate(phases: SourcePhase[], tasks: SourceTask[], project: { startDate: string | null; designerId: string | null }): TemplateContent {
  const dates = [...tasks.flatMap((t) => [t.startDate, t.dueDate]), ...phases.flatMap((p) => [p.plannedStart, p.plannedEnd])].filter((d): d is string => Boolean(d)).sort();
  const start = project.startDate ?? dates[0] ?? null;
  const isStage = (value: string | null): value is Stage => stages.some((s) => s.value === value);
  const toTask = (task: SourceTask, phaseStart: string | null): TemplateTask => {
    const anchor = phaseStart && task.dueDate && task.dueDate >= phaseStart ? "phase" : "project";
    const from = anchor === "phase" ? phaseStart : start;
    return {
      title: task.title,
      notes: task.notes ?? "",
      anchor,
      offsetDays: task.dueDate && from ? clampDays(diffDays(from, task.dueDate), 1500) : null,
      durationDays: task.startDate && task.dueDate ? clampDays(diffDays(task.startDate, task.dueDate), 365) : 0,
      priority: task.priority,
      assignee: task.assigneeId ? (task.assigneeId === project.designerId ? { kind: "designer" } : { kind: "person", userId: task.assigneeId }) : { kind: "none" },
      subtasks: task.subtasks.slice(0, 30),
      tags: task.tags.slice(0, 10),
    };
  };
  const out: TemplatePhase[] = phases
    .map((phase) => ({ phase, inside: tasks.filter((t) => t.phaseId === phase.id) }))
    .filter(({ phase, inside }) => inside.length || phase.plannedStart || phase.plannedEnd)
    .map(({ phase, inside }) => ({
      name: phase.name,
      stage: isStage(phase.stage) ? phase.stage : null,
      startOffsetDays: phase.plannedStart && start ? clampDays(diffDays(start, phase.plannedStart), 1500) : null,
      lengthDays: phase.plannedStart && phase.plannedEnd ? clampDays(diffDays(phase.plannedStart, phase.plannedEnd), 1500) : null,
      tasks: inside.slice(0, 80).map((t) => toTask(t, phase.plannedStart)),
    }));
  const known = new Set(phases.map((p) => p.id));
  const loose = tasks.filter((t) => !t.phaseId || !known.has(t.phaseId));
  if (loose.length) out.push({ name: "Other Tasks", stage: null, startOffsetDays: null, lengthDays: null, tasks: loose.slice(0, 80).map((t) => toTask(t, null)) });
  return { phases: out };
}

const designer = { kind: "designer" } as const;
const step = (title: string, offsetDays: number, extra: Partial<Pick<TemplateTask, "durationDays" | "priority" | "subtasks" | "tags" | "notes">> = {}): TemplateTask => ({ title, notes: "", anchor: "phase", offsetDays, durationDays: 0, priority: "normal", assignee: designer, subtasks: [], tags: [], ...extra });

/** The template every studio starts with: the usual steps of a residential interior design project, stage by stage. */
export const standardResidentialTemplate: TemplateContent = {
  phases: [
    {
      name: "Brief",
      stage: "brief",
      startOffsetDays: 0,
      lengthDays: 14,
      tasks: [
        step("Hold the Briefing Meeting", 3, { priority: "high", subtasks: ["Confirm who makes the decisions", "Talk through how each room is used", "Agree the budget range", "Ask about must haves and dislikes"] }),
        step("Site Measure and Photos", 7, { subtasks: ["Measure every room", "Photograph each wall and the ceiling", "Note power points, windows and access"] }),
        step("Write Up the Brief and Send It for Confirmation", 10),
        step("Confirm the Budget for Each Room", 14),
      ],
    },
    {
      name: "Concept",
      stage: "concept",
      startOffsetDays: 14,
      lengthDays: 21,
      tasks: [
        step("Gather Inspiration and Build the Moodboard", 7, { durationDays: 5 }),
        step("Draw the Furniture Layouts", 12, { durationDays: 5 }),
        step("Choose the Palette and Key Finishes", 14),
        step("Present the Concept to the Client", 18, { priority: "high" }),
        step("Record the Client's Feedback on the Concept", 21),
      ],
    },
    {
      name: "Selection",
      stage: "selection",
      startOffsetDays: 35,
      lengthDays: 28,
      tasks: [
        step("Select Furniture, Lighting and Soft Furnishings", 14, { durationDays: 12, subtasks: ["Living areas", "Bedrooms", "Dining and kitchen", "Outdoor"] }),
        step("Request Samples and Check Stock", 16, { tags: ["suppliers"] }),
        step("Check Sizes Against the Plans", 20),
        step("Check the Selections Against the Budget", 24, { priority: "high" }),
        step("Commission Renders for the Main Rooms", 28, { durationDays: 4 }),
      ],
    },
    {
      name: "Presentation",
      stage: "presentation",
      startOffsetDays: 63,
      lengthDays: 14,
      tasks: [
        step("Build the Presentation", 5, { durationDays: 4 }),
        step("Present the Selections to the Client", 7, { priority: "high" }),
        step("Follow Up Items the Client Has Not Answered", 12, { tags: ["client"] }),
        step("Make the Agreed Revisions", 14),
      ],
    },
    {
      name: "Approved",
      stage: "approved",
      startOffsetDays: 77,
      lengthDays: 7,
      tasks: [
        step("Confirm Every Item Is Approved", 2, { priority: "high" }),
        step("Send the Invoice for Goods", 3),
        step("Confirm Payment Has Been Received", 7, { tags: ["client"] }),
      ],
    },
    {
      name: "Ordering",
      stage: "ordering",
      startOffsetDays: 84,
      lengthDays: 56,
      tasks: [
        step("Place the Supplier Orders", 3, { priority: "high" }),
        step("Confirm Lead Times With Each Supplier", 10, { tags: ["suppliers"] }),
        step("Chase Outstanding Order Confirmations", 14, { tags: ["suppliers"] }),
        step("Book Deliveries and Trades", 35, { subtasks: ["Delivery windows", "Installer", "Electrician", "Site access"] }),
        step("Check Goods In as They Arrive", 49, { durationDays: 14 }),
      ],
    },
    {
      name: "Complete",
      stage: "complete",
      startOffsetDays: 140,
      lengthDays: 14,
      tasks: [
        step("Install and Styling Day", 3, { priority: "high", subtasks: ["Place the furniture", "Hang art and mirrors", "Style shelves and surfaces", "Take away the packaging"] }),
        step("Walk Through With the Client and List Defects", 5),
        step("Photograph the Finished Rooms", 7),
        step("Send the Final Invoice", 10),
        step("Hand Over Care Guides and Warranties", 14),
      ],
    },
  ],
};

/** A template in a line: "7 phases, 31 tasks". */
export function templateSummary(content: TemplateContent): string {
  const tasks = content.phases.reduce((n, p) => n + p.tasks.length, 0);
  return `${content.phases.length} ${content.phases.length === 1 ? "phase" : "phases"}, ${tasks} ${tasks === 1 ? "task" : "tasks"}`;
}
