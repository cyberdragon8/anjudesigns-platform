import "server-only";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { documents, floorPlans, inspirationItems, products, renders, roomSchemes, siteVisits } from "@/lib/db/schema";
import { inRange, type DateRange } from "@/lib/finance/periods";
import { auditIn, daysOf } from "./data";
import { countByMonth, delta } from "./figures";
import { monthsIn, trendMonths } from "./periods";
import type { ReportTable } from "./table";
import type { Figure, ReportInput, ReportResult } from "./types";

// AI Usage: what the AI did for the studio each month, counted from the records each piece of work leaves behind.
// Only finished work counts: renders that are ready, schemes that were proposed, documents and plans that were read.
// Assistant questions are counted from when the count started being kept (18 December 2026).

export const ASK_ACTION = "ask.question";

export type AiMeasure = { key: string; label: string; sub: string };

export const aiMeasures: AiMeasure[] = [
  { key: "renders", label: "Renders", sub: "Photoreal room pictures" },
  { key: "schemes", label: "Room Schemes", sub: "Ways to furnish a room" },
  { key: "questions", label: "Assistant Questions", sub: "Questions answered" },
  { key: "documents", label: "Documents Read", sub: "Proposals and briefs read" },
  { key: "plans", label: "Floor Plans Read", sub: "Rooms measured from plans" },
  { key: "visits", label: "Site Visits Written Up", sub: "Notes turned into drafts" },
  { key: "images", label: "Inspiration Images Read", sub: "Style read from pictures" },
  { key: "concepts", label: "Concept Images", sub: "Pictures made from a brief" },
  { key: "proposals", label: "Proposals Drafted", sub: "Written for a client" },
  { key: "products", label: "Products Described", sub: "Catalogue looks read" },
];

// The day of every piece of AI work in a range, by measure.
async function aiDays(studioId: string, range: DateRange): Promise<Record<string, string[]>> {
  const [r, s, d, p, v, i, c, pr, a] = await Promise.all([
    daysOf(renders, renders.createdAt, renders.studioId, studioId, range, eq(renders.status, "ready")),
    daysOf(roomSchemes, roomSchemes.createdAt, roomSchemes.studioId, studioId, range, inArray(roomSchemes.status, ["ready", "chosen", "set_aside"])),
    daysOf(documents, documents.createdAt, documents.studioId, studioId, range, inArray(documents.status, ["draft", "accepted"])),
    daysOf(floorPlans, floorPlans.createdAt, floorPlans.studioId, studioId, range, and(isNotNull(floorPlans.sourcePathname), inArray(floorPlans.status, ["draft", "ready"]))),
    daysOf(siteVisits, siteVisits.startedAt, siteVisits.studioId, studioId, range, inArray(siteVisits.status, ["ready", "applied"])),
    daysOf(inspirationItems, inspirationItems.createdAt, inspirationItems.studioId, studioId, range, eq(inspirationItems.status, "analysed")),
    daysOf(inspirationItems, inspirationItems.createdAt, inspirationItems.studioId, studioId, range, eq(inspirationItems.source, "generated")),
    daysOf(products, products.lookedAt, products.studioId, studioId, range, isNotNull(products.lookedAt)),
    auditIn(studioId, range, [ASK_ACTION, "proposal.generated"]),
  ]);
  const on = (rows: { on: string }[]) => rows.map((x) => x.on);
  return {
    renders: on(r),
    schemes: on(s),
    questions: a.filter((x) => x.action === ASK_ACTION).map((x) => x.on),
    documents: on(d),
    plans: on(p),
    visits: on(v),
    images: on(i),
    concepts: on(c),
    proposals: a.filter((x) => x.action === "proposal.generated").map((x) => x.on),
    products: on(pr),
  };
}

export async function aiReport(input: ReportInput) {
  const { studioId, period, comparison, today } = input;
  const trend = trendMonths(period.to < today ? period.to : today);
  // One read covering the period, its comparison and the twelve months of the trend.
  const from = [period.from, comparison.from, trend[0].from].sort()[0];
  const to = [period.to, comparison.to, trend[trend.length - 1].to].sort().reverse()[0];
  const days = await aiDays(studioId, { from, to });
  const inside = (range: DateRange, key: string) => days[key].filter((d) => inRange(d, range)).length;

  const months = monthsIn(period);
  const table: ReportTable = {
    key: "months",
    title: "Month by Month",
    description: "Each piece of finished AI work, by the month it was done.",
    columns: [{ key: "month", label: "Month", kind: "text" }, ...aiMeasures.map((m) => ({ key: m.key, label: m.label, kind: "count" as const }))],
    rows: months.map((m) => ({ id: m.key, cells: { month: m.label, ...Object.fromEntries(aiMeasures.map((x) => [x.key, inside(m, x.key)])) } })),
    totals: Object.fromEntries(aiMeasures.map((x) => [x.key, inside(period, x.key)])),
    empty: "No months in this period.",
  };

  const total = (range: DateRange) => aiMeasures.reduce((s, m) => s + inside(range, m.key), 0);
  const figures: Figure[] = [
    { label: "AI Tasks Done", value: total(period).toLocaleString("en-AU"), sub: "Everything below, added up", delta: delta(total(period), total(comparison)), deltaKind: "count", previous: total(comparison).toLocaleString("en-AU") },
    ...aiMeasures.slice(0, 4).map((m) => ({ label: m.label, value: inside(period, m.key).toLocaleString("en-AU"), sub: m.sub, delta: delta(inside(period, m.key), inside(comparison, m.key)), deltaKind: "count" as const, previous: inside(comparison, m.key).toLocaleString("en-AU") })),
  ];

  const series = aiMeasures.map((m) => ({ ...m, values: countByMonth(days[m.key], trend) }));
  const result: ReportResult = {
    headline: { ...figures[0], trend: trend.map((_, i) => series.reduce((s, m) => s + m.values[i], 0)), trendLabels: trend.map((m) => m.label), note: `${inside(period, "renders")} renders, ${inside(period, "schemes")} schemes` },
    figures,
    tables: [table],
  };
  return { ...result, series, trendMonths: trend };
}

// Last month's count of AI work, for the monthly summary email.
export async function aiTotal(studioId: string, range: DateRange) {
  const days = await aiDays(studioId, range);
  return aiMeasures.reduce((s, m) => s + days[m.key].length, 0);
}
