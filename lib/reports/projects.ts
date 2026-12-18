import "server-only";
import { isLive, projectPnl } from "@/lib/finance/figures";
import { inRange } from "@/lib/finance/periods";
import { summariseBudget } from "@/lib/pricing/budget";
import { stageAccent } from "@/lib/ui/accents";
import { stageLabel, stages } from "@/lib/validation/projects";
import { financeData, selectedItems, studioProjects } from "./data";
import { averageStageDays, countByMonth, delta, groupItems, stageDurations, targetStatus, targetStatusLabels, type TargetStatus } from "./figures";
import { trendMonths } from "./periods";
import type { PillTone, ReportTable } from "./table";
import type { Figure, ReportInput, ReportResult } from "./types";

// Projects: for each project, its budget against what is selected and invoiced, the margin it planned against the
// margin so far, how long it has spent in each stage, and whether it will make its target date.

export const statusTones: Record<string, PillTone> = { Late: "warn", "At Risk": "ochre", "On Track": "good", Complete: "neutral", "No Target Date": "neutral" };
const stageTones: Record<string, PillTone> = Object.fromEntries(stages.map((s) => [s.label, stageAccent[s.value] ?? "slate"]));

export async function projectsReport(input: ReportInput, opts: { stage?: string } = {}) {
  const [fin, all, selected] = await Promise.all([financeData(input.studioId), studioProjects(input.studioId), selectedItems(input.studioId)]);
  const { period, comparison, today, now } = input;
  const gst = fin.settings.gstRegistered;

  // Projects still running, and any that started, finished, or were invoiced or billed in the period.
  const docIn = (projectId: string) => [...fin.invoices, ...fin.bills].some((d) => d.projectId === projectId && isLive(d) && inRange(d.issueDate, period));
  const listed = all.filter((p) => p.stage !== "complete" || inRange(p.createdOn, period) || (p.completedOn && inRange(p.completedOn, period)) || docIn(p.id));
  const filtered = opts.stage && stages.some((s) => s.value === opts.stage) ? listed.filter((p) => p.stage === opts.stage) : listed;

  const rows = filtered.map((p) => {
    const plan = groupItems(
      selected.filter((i) => i.projectId === p.id),
      () => ({ key: "all", label: "" }),
    )[0];
    const budget = summariseBudget({ budgetCents: p.budgetCents, gstInclusive: p.gstInclusive, targetMarginBps: p.targetMarginBps, roomBudgets: [] });
    const pnl = projectPnl({
      plan: { budgetExGstCents: budget.hasBudget ? budget.exGst : null, plannedSellCents: 0, plannedSellExGstCents: plan?.sellExGstCents ?? 0, plannedMarginExGstCents: plan?.marginExGstCents ?? 0, targetMarginBps: p.targetMarginBps },
      invoices: fin.invoices.filter((d) => d.projectId === p.id),
      bills: fin.bills.filter((d) => d.projectId === p.id),
      gstRegistered: gst,
    });
    const time = stageDurations({ createdAt: p.createdAt, currentStage: p.stage, changes: p.history, now });
    const target = targetStatus({ stage: p.stage, targetDate: p.targetDate, today });
    return { project: p, pnl, time, target };
  });

  const projectTable: ReportTable = {
    key: "projects",
    title: "Every Project",
    description: `Projects still running, and those started, finished, invoiced or billed in the period. Money is to date and before GST. Choose a column heading to sort.`,
    columns: [
      { key: "project", label: "Project", kind: "text" },
      { key: "stage", label: "Stage", kind: "status", tones: stageTones },
      { key: "budget", label: "Budget", kind: "money", note: "Before GST" },
      { key: "selected", label: "Selected", kind: "money", note: "Client prices before GST" },
      { key: "invoiced", label: "Invoiced", kind: "money", note: "Before GST" },
      { key: "plannedMargin", label: "Planned Margin", kind: "percent" },
      { key: "margin", label: "Margin So Far", kind: "percent" },
      { key: "targetMargin", label: "Target Margin", kind: "percent" },
      { key: "daysInStage", label: "Days in Stage", kind: "days" },
      { key: "targetDate", label: "Target Date", kind: "date" },
      { key: "status", label: "On Time", kind: "status", tones: statusTones },
    ],
    rows: rows.map(({ project: p, pnl, time, target }) => ({
      id: p.id,
      href: `/projects/${p.id}`,
      sub: p.clientName ?? "No client yet",
      cells: {
        project: p.name,
        stage: stageLabel(p.stage),
        budget: pnl.budgetExGstCents,
        selected: pnl.plannedSellExGstCents,
        invoiced: pnl.invoiced.exGst,
        plannedMargin: pnl.plannedMarginBps,
        margin: pnl.marginBps,
        targetMargin: p.targetMarginBps,
        daysInStage: p.stage === "complete" ? null : (time.days[p.stage] ?? 0),
        targetDate: p.targetDate,
        status: targetStatusLabels[target.status],
      },
    })),
    totals: {
      budget: rows.reduce((s, r) => s + (r.pnl.budgetExGstCents ?? 0), 0),
      selected: rows.reduce((s, r) => s + r.pnl.plannedSellExGstCents, 0),
      invoiced: rows.reduce((s, r) => s + r.pnl.invoiced.exGst, 0),
    },
    empty: opts.stage ? `No projects at ${stageLabel(opts.stage)} in this period.` : "No projects in this period.",
  };

  const stageColumns = stages.map((s) => ({ key: s.value, label: s.label, kind: "days" as const }));
  const timeTable: ReportTable = {
    key: "stage-time",
    title: "Time in Each Stage",
    description: "Days each project has spent at each stage, from stage changes recorded since it was created. The current stage counts up to today.",
    columns: [{ key: "project", label: "Project", kind: "text" }, ...stageColumns, { key: "total", label: "Total", kind: "days" }],
    rows: rows.map(({ project: p, time }) => ({
      id: p.id,
      href: `/projects/${p.id}`,
      sub: time.complete ? undefined : "Some stage changes were not recorded",
      cells: { project: p.name, ...Object.fromEntries(stages.map((s) => [s.value, time.days[s.value] ?? null])), total: Object.values(time.days).reduce((a, b) => a + b, 0) },
    })),
    empty: "No projects in this period.",
  };

  const averages = averageStageDays(rows.map((r) => r.time));
  const counts = (status: TargetStatus) => rows.filter((r) => r.target.status === status).length;
  const running = rows.filter((r) => r.project.stage !== "complete");
  const withBudget = running.filter((r) => r.pnl.budgetExGstCents != null);
  const selectedShare = withBudget.length ? Math.round((withBudget.reduce((s, r) => s + r.pnl.plannedSellExGstCents, 0) * 10_000) / Math.max(1, withBudget.reduce((s, r) => s + (r.pnl.budgetExGstCents ?? 0), 0))) : null;
  const started = (from: string, to: string) => all.filter((p) => inRange(p.createdOn, { from, to })).length;
  const startedDelta = delta(started(period.from, period.to), started(comparison.from, comparison.to));

  const figures: Figure[] = [
    { label: "Projects Started", value: String(startedDelta.current), sub: "Created in the period", delta: startedDelta, deltaKind: "count", upIsGood: true, previous: String(startedDelta.previous) },
    { label: "Running", value: String(running.length), sub: "Not yet complete" },
    { label: "On Track", value: String(counts("on_track")), sub: "Ahead of their target date" },
    { label: "At Risk", value: String(counts("at_risk")), sub: "Close to the target date" },
    { label: "Late", value: String(counts("late")), sub: "Past the target date" },
    { label: "Selected Against Budget", value: selectedShare == null ? "No Budgets" : `${Math.round(selectedShare / 100)}%`, sub: "Running projects with a budget" },
  ];

  const months = trendMonths(period.to < today ? period.to : today);
  const result: ReportResult = {
    headline: { ...figures[0], trend: countByMonth(all.map((p) => p.createdOn), months), trendLabels: months.map((m) => m.label), note: counts("late") || counts("at_risk") ? `${counts("at_risk")} at risk, ${counts("late")} late` : "None late or at risk" },
    figures,
    tables: [projectTable, timeTable],
  };
  return { ...result, averages, statusCounts: { late: counts("late"), atRisk: counts("at_risk"), onTrack: counts("on_track") } };
}
