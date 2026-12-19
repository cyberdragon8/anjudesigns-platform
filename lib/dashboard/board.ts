import { targetStatus, targetStatusLabels, type TargetStatus } from "@/lib/reports/figures";
import { stages } from "@/lib/validation/projects";

// The Projects section of the dashboard: every running project grouped by stage, each with its client, next
// deadline, whether it will make its target date, and who runs it. Pure, so the grouping can be tested; the
// rows are read in lib/dashboard/projects-board.ts.

export type BoardProject = {
  id: string;
  name: string;
  stage: string;
  clientName: string | null;
  targetDate: string | null;
  designer: string | null;
  /** The soonest open task due today or later, if any. */
  nextTask: { title: string; dueDate: string } | null;
};

export type BoardRow = BoardProject & { status: TargetStatus; statusLabel: string; attention: boolean; deadline: { on: string; what: string } | null };

/** The next date the project has to meet: its soonest task due today or later, or its target date when that comes first. */
export function nextDeadline(p: Pick<BoardProject, "targetDate" | "nextTask">, today: string): { on: string; what: string } | null {
  const target = p.targetDate && p.targetDate >= today ? { on: p.targetDate, what: "Target Date" } : null;
  const task = p.nextTask && p.nextTask.dueDate >= today ? { on: p.nextTask.dueDate, what: p.nextTask.title } : null;
  if (target && task) return task.on < target.on ? task : target;
  return task ?? target;
}

/** Running projects grouped by stage, in stage order. Inside a stage, the soonest deadline first, then by name. */
export function boardGroups(projects: BoardProject[], today: string) {
  const rows: BoardRow[] = projects
    .filter((p) => p.stage !== "complete")
    .map((p) => {
      const { status } = targetStatus({ stage: p.stage, targetDate: p.targetDate, today });
      return { ...p, status, statusLabel: targetStatusLabels[status], attention: status === "at_risk" || status === "late", deadline: nextDeadline(p, today) };
    });
  const groups = stages
    .filter((s) => s.value !== "complete")
    .map((s) => ({
      stage: s.value as string,
      label: s.label as string,
      rows: rows
        .filter((r) => r.stage === s.value)
        .sort((a, b) => (a.deadline?.on ?? "9999").localeCompare(b.deadline?.on ?? "9999") || a.name.localeCompare(b.name)),
    }));
  return { groups, total: rows.length, atRisk: rows.filter((r) => r.attention).length };
}
