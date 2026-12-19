import "server-only";
import { inArray } from "drizzle-orm";
import { brisbaneDate, type DateRange } from "@/lib/finance/periods";
import { renders, roomSchemes, siteVisits } from "@/lib/db/schema";
import { roleLabels } from "@/lib/auth/permissions";
import { projectOwner } from "@/lib/projects/owner";
import { auditIn, countBy, projectsWorkedOn, studioProjects, teamMembers } from "./data";
import { countByMonth, delta } from "./figures";
import { trendMonths } from "./periods";
import type { ReportTable } from "./table";
import type { Figure, ReportInput, ReportResult } from "./types";

// Team Workload, for studio admins: for each person, the running projects they are on, and what they got through
// in the period. Projects have no assigned designer, so a person is on a project they created or did anything
// recorded on in the period.

const CHOSEN = "schedule.option_chosen";
const SHARED = "presentation.published";

export async function teamReport(input: ReportInput) {
  const { studioId, period, comparison, today } = input;
  const trend = trendMonths(period.to < today ? period.to : today);
  const trendRange: DateRange = { from: trend[0].from, to: trend[trend.length - 1].to };
  const [people, projects, worked, actions, actionsBefore, trendActions, renderCounts, schemeCounts, visitCounts] = await Promise.all([
    teamMembers(studioId),
    studioProjects(studioId),
    projectsWorkedOn(studioId, period),
    auditIn(studioId, period, [CHOSEN, SHARED]),
    auditIn(studioId, comparison, [CHOSEN]),
    auditIn(studioId, trendRange, [CHOSEN]),
    countBy(renders, renders.createdAt, renders.createdBy, renders.studioId, studioId, period, inArray(renders.status, ["ready"])),
    countBy(roomSchemes, roomSchemes.createdAt, roomSchemes.createdBy, roomSchemes.studioId, studioId, period, inArray(roomSchemes.status, ["ready", "chosen", "set_aside"])),
    countBy(siteVisits, siteVisits.startedAt, siteVisits.startedBy, siteVisits.studioId, studioId, period),
  ]);

  const running = new Set(projects.filter((p) => p.stage !== "complete").map((p) => p.id));
  const rows = people.map((person) => {
    const mine = new Set([...projects.filter((p) => projectOwner(p) === person.userId && running.has(p.id)).map((p) => p.id), ...worked.filter((w) => w.userId === person.userId && running.has(w.projectId)).map((w) => w.projectId)]);
    const did = (action: string) => actions.filter((a) => a.userId === person.userId && a.action === action).length;
    return {
      person,
      active: mine.size,
      chosen: did(CHOSEN),
      shared: did(SHARED),
      renders: renderCounts.get(person.userId) ?? 0,
      schemes: schemeCounts.get(person.userId) ?? 0,
      visits: visitCounts.get(person.userId) ?? 0,
    };
  });
  rows.sort((a, b) => b.active - a.active || b.chosen - a.chosen || a.person.name.localeCompare(b.person.name));

  const table: ReportTable = {
    key: "team",
    title: "By Person",
    description: "Running projects each person created or worked on in the period, and what they did in the period. Room schemes are counted one by one, three to a batch. Last Active is their latest sign in or recorded action.",
    columns: [
      { key: "person", label: "Person", kind: "text" },
      { key: "active", label: "Running Projects", kind: "count" },
      { key: "chosen", label: "Items Chosen", kind: "count" },
      { key: "renders", label: "Renders", kind: "count" },
      { key: "schemes", label: "Room Schemes", kind: "count" },
      { key: "shared", label: "Presentations Shared", kind: "count" },
      { key: "visits", label: "Site Visits", kind: "count" },
      { key: "lastActive", label: "Last Active", kind: "date" },
    ],
    rows: rows.map((r) => ({
      id: r.person.userId,
      href: `/settings/team/${r.person.userId}`,
      sub: roleLabels[r.person.role],
      cells: { person: r.person.name, active: r.active, chosen: r.chosen, renders: r.renders, schemes: r.schemes, shared: r.shared, visits: r.visits, lastActive: r.person.lastActiveAt ? brisbaneDate(r.person.lastActiveAt) : null },
    })),
    totals: { chosen: rows.reduce((s, r) => s + r.chosen, 0), renders: rows.reduce((s, r) => s + r.renders, 0), schemes: rows.reduce((s, r) => s + r.schemes, 0), shared: rows.reduce((s, r) => s + r.shared, 0), visits: rows.reduce((s, r) => s + r.visits, 0) },
    empty: "Nobody in the studio team yet.",
  };

  const chosen = table.totals?.chosen as number;
  const figures: Figure[] = [
    { label: "Items Chosen", value: String(chosen), sub: "By the whole team", delta: delta(chosen, actionsBefore.length), deltaKind: "count", upIsGood: true, previous: String(actionsBefore.length) },
    { label: "Team Members", value: String(people.length), sub: "Studio admins and designers" },
    { label: "Renders", value: String(table.totals?.renders ?? 0), sub: "Finished in the period" },
    { label: "Presentations Shared", value: String(table.totals?.shared ?? 0), sub: "Published to clients" },
  ];

  const result: ReportResult = {
    headline: { ...figures[0], trend: countByMonth(trendActions.map((a) => a.on), trend), trendLabels: trend.map((m) => m.label), note: `${people.length} in the team` },
    figures,
    tables: [table],
  };
  return { ...result, people: rows.map((r) => ({ name: r.person.name, active: r.active })) };
}
