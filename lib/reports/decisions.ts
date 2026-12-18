import "server-only";
import { brisbaneDate, inRange, type DateRange } from "@/lib/finance/periods";
import { tallyApprovals } from "@/lib/projects/next-step";
import { presentationData, studioProjects } from "./data";
import { average, countByMonth, decisionCounts, delta, formatHours, percentText, turnaround } from "./figures";
import { trendMonths } from "./periods";
import type { ReportTable } from "./table";
import type { Figure, ReportInput, ReportResult } from "./types";

// Client Decisions: presentations shared, how long clients take to open them and to decide, how often they approve
// or decline, and the items still waiting on them, by project and by client. Times run from when a presentation
// was shared. Decisions count by the day they were made.

export async function decisionsReport(input: ReportInput) {
  const [data, projects] = await Promise.all([presentationData(input.studioId), studioProjects(input.studioId)]);
  const { period, comparison, today } = input;
  const project = new Map(projects.map((p) => [p.id, p]));

  const sharedIn = (range: DateRange) => data.presentations.filter((p) => p.publishedAt && inRange(brisbaneDate(p.publishedAt), range));
  const timings = (range: DateRange) =>
    sharedIn(range).map((p) => ({
      presentation: p,
      ...turnaround({
        publishedAt: p.publishedAt as Date,
        opens: data.opens.filter((o) => o.presentationId === p.id).map((o) => o.at),
        decisions: data.decisions.filter((d) => d.presentationId === p.id).map((d) => d.createdAt),
      }),
    }));
  const decidedIn = (range: DateRange) => data.decisions.filter((d) => inRange(brisbaneDate(d.createdAt), range));

  const now = timings(period);
  const before = timings(comparison);
  const decided = decisionCounts(decidedIn(period));
  const decidedBefore = decisionCounts(decidedIn(comparison));
  // Waiting is as of today, across every published presentation.
  // Decisions are matched to items by section, so every decision can be passed in.
  const waitingFor = (projectId?: string) => tallyApprovals(data.items.filter((i) => !projectId || i.projectId === projectId), data.decisions).waiting;

  // One row per project with anything shared, decided or waiting.
  const projectIds = new Set([...now.map((t) => t.presentation.projectId), ...decidedIn(period).map((d) => data.presentations.find((p) => p.id === d.presentationId)?.projectId ?? ""), ...data.items.map((i) => i.projectId)]);
  projectIds.delete("");
  const projectRows = [...projectIds]
    .map((projectId) => {
      const p = project.get(projectId);
      const mine = now.filter((t) => t.presentation.projectId === projectId);
      const ids = new Set(data.presentations.filter((x) => x.projectId === projectId).map((x) => x.id));
      const counts = decisionCounts(decidedIn(period).filter((d) => ids.has(d.presentationId)));
      return { projectId, name: p?.name ?? "Project", client: p?.clientName ?? null, clientId: p?.clientId ?? null, shared: mine.length, view: average(mine.map((t) => t.toFirstViewHours)), decide: average(mine.map((t) => t.toDecisionHours)), ...counts, waiting: waitingFor(projectId), timings: mine };
    })
    .filter((r) => r.shared || r.approved || r.declined || r.waiting)
    .sort((a, b) => b.waiting - a.waiting || b.shared - a.shared || a.name.localeCompare(b.name));

  const timeColumns = [
    { key: "view", label: "Time to First View", kind: "hours" as const },
    { key: "decide", label: "Time to First Decision", kind: "hours" as const },
  ];
  const outcomeColumns = [
    { key: "approved", label: "Approved", kind: "count" as const },
    { key: "declined", label: "Changes Asked For", kind: "count" as const },
    { key: "rate", label: "Approval Rate", kind: "percent" as const },
    { key: "waiting", label: "Waiting Now", kind: "count" as const },
  ];

  const projectTable: ReportTable = {
    key: "by-project",
    title: "By Project",
    description: "Presentations shared and decisions made in the period, with average times from sharing. Waiting Now counts items in shared presentations the client has not answered yet, as of today.",
    columns: [{ key: "project", label: "Project", kind: "text" }, { key: "shared", label: "Shared", kind: "count" }, ...timeColumns, ...outcomeColumns],
    rows: projectRows.map((r) => ({ id: r.projectId, href: `/projects/${r.projectId}/presentations`, sub: r.client ?? "No client yet", cells: { project: r.name, shared: r.shared, view: r.view, decide: r.decide, approved: r.approved, declined: r.declined, rate: r.approvalBps, waiting: r.waiting } })),
    totals: { shared: now.length, approved: decided.approved, declined: decided.declined, rate: decided.approvalBps, waiting: waitingFor() },
    empty: "No presentations were shared or answered in this period, and nothing is waiting.",
  };

  // The same, gathered by client.
  const clients = new Map<string, { name: string; rows: typeof projectRows }>();
  for (const r of projectRows) {
    const key = r.clientId ?? `none-${r.projectId}`;
    const entry = clients.get(key) ?? { name: r.client ?? "No Client Yet", rows: [] };
    entry.rows.push(r);
    clients.set(key, entry);
  }
  const clientTable: ReportTable = {
    key: "by-client",
    title: "By Client",
    description: "The same figures for each client, across their projects.",
    columns: [{ key: "client", label: "Client", kind: "text" }, { key: "projects", label: "Projects", kind: "count" }, { key: "shared", label: "Shared", kind: "count" }, ...timeColumns, ...outcomeColumns],
    rows: [...clients.entries()].map(([key, c]) => {
      const t = c.rows.flatMap((r) => r.timings);
      const approved = c.rows.reduce((s, r) => s + r.approved, 0);
      const declined = c.rows.reduce((s, r) => s + r.declined, 0);
      return {
        id: key,
        href: key.startsWith("none-") ? undefined : `/clients/${key}`,
        cells: { client: c.name, projects: c.rows.length, shared: t.length, view: average(t.map((x) => x.toFirstViewHours)), decide: average(t.map((x) => x.toDecisionHours)), approved, declined, rate: approved + declined ? Math.round((approved * 10_000) / (approved + declined)) : null, waiting: c.rows.reduce((s, r) => s + r.waiting, 0) },
      };
    }),
    empty: "No client decisions to show for this period.",
  };

  const presentationTable: ReportTable = {
    key: "presentations",
    title: "Presentations Shared",
    description: "Each presentation shared in the period, and how long the client took.",
    columns: [{ key: "presentation", label: "Presentation", kind: "text" }, { key: "project", label: "Project", kind: "text" }, { key: "shared", label: "Shared On", kind: "date" }, ...timeColumns],
    rows: now
      .sort((a, b) => (b.presentation.publishedAt?.getTime() ?? 0) - (a.presentation.publishedAt?.getTime() ?? 0))
      .map((t) => ({
        id: t.presentation.id,
        href: `/projects/${t.presentation.projectId}/presentations/${t.presentation.id}`,
        cells: { presentation: t.presentation.title, project: project.get(t.presentation.projectId)?.name ?? "", shared: brisbaneDate(t.presentation.publishedAt as Date), view: t.toFirstViewHours, decide: t.toDecisionHours },
      })),
    empty: "No presentations were shared in this period.",
  };

  const view = average(now.map((t) => t.toFirstViewHours));
  const viewBefore = average(before.map((t) => t.toFirstViewHours));
  const decide = average(now.map((t) => t.toDecisionHours));
  const decideBefore = average(before.map((t) => t.toDecisionHours));
  const figures: Figure[] = [
    { label: "Presentations Shared", value: String(now.length), sub: "Published to clients", delta: delta(now.length, before.length), deltaKind: "count", upIsGood: true, previous: String(before.length) },
    { label: "Time to First View", value: formatHours(view), sub: "On average, from sharing", delta: view != null && viewBefore != null ? delta(Math.round(view), Math.round(viewBefore)) : null, deltaKind: "percent", upIsGood: false, previous: formatHours(viewBefore) },
    { label: "Time to First Decision", value: formatHours(decide), sub: "On average, from sharing", delta: decide != null && decideBefore != null ? delta(Math.round(decide), Math.round(decideBefore)) : null, deltaKind: "percent", upIsGood: false, previous: formatHours(decideBefore) },
    { label: "Approval Rate", value: percentText(decided.approvalBps), sub: `${decided.approved} approved, ${decided.declined} changes asked for`, delta: decided.approvalBps != null && decidedBefore.approvalBps != null ? delta(decided.approvalBps, decidedBefore.approvalBps) : null, deltaKind: "points", upIsGood: true, previous: percentText(decidedBefore.approvalBps) },
    { label: "Waiting on Clients", value: String(waitingFor()), sub: "Items not answered yet, today" },
  ];

  const months = trendMonths(period.to < today ? period.to : today);
  const result: ReportResult = {
    headline: { ...figures[0], trend: countByMonth(data.presentations.flatMap((p) => (p.publishedAt ? [brisbaneDate(p.publishedAt)] : [])), months), trendLabels: months.map((m) => m.label), note: decide != null ? `${formatHours(decide)} to a first decision` : `${waitingFor()} items waiting` },
    figures,
    tables: [projectTable, clientTable, presentationTable],
  };
  return { ...result, outcome: { approved: decided.approved, declined: decided.declined, waiting: waitingFor() } };
}
