import { describe, expect, it } from "vitest";
import { dayLabel, firstEvents, upcoming, type UpcomingEvent } from "@/lib/dashboard/upcoming";
import { resolvePeriod } from "@/lib/finance/periods";
import { canSeeReports, getReport, reports, reportsFor } from "@/lib/reports/catalogue";
import {
  activeOn,
  average,
  averageStageDays,
  countByMonth,
  decisionCounts,
  delta,
  deltaWords,
  foldGroups,
  formatHours,
  groupItems,
  priceChanges,
  priceSelection,
  stageDurations,
  sumByMonth,
  targetStatus,
  turnaround,
  type PricedItem,
  type SelectedRow,
} from "@/lib/reports/figures";
import { addDays, elapsed, lastMonth, monthsIn, periodQuery, previousPeriod, rangeLabel, shiftDate, trendMonths } from "@/lib/reports/periods";
import { csvValue, displayValue, readSort, sortRows, tableCsv, type ReportTable } from "@/lib/reports/table";

const at = (iso: string) => new Date(iso);

describe("report periods", () => {
  it("moves dates by whole months, keeping the day where the month has it", () => {
    expect(shiftDate("2026-03-31", -1)).toBe("2026-02-28");
    expect(shiftDate("2028-03-31", -1)).toBe("2028-02-29");
    expect(shiftDate("2026-01-15", -1)).toBe("2025-12-15");
    expect(shiftDate("2026-12-18", -12)).toBe("2025-12-18");
  });

  it("compares a running month with the same days of the month before", () => {
    const month = resolvePeriod({ period: "month" }, "2026-12-18");
    const before = previousPeriod(month, "2026-12-18");
    expect(before).toMatchObject({ from: "2026-11-01", to: "2026-11-18", partial: true });
    expect(before.label).toBe("1 Nov to 18 Nov 2026");
  });

  it("compares a running quarter and financial year with the same stretch before", () => {
    expect(previousPeriod(resolvePeriod({ period: "quarter" }, "2026-12-18"), "2026-12-18")).toMatchObject({ from: "2026-07-01", to: "2026-09-18" });
    expect(previousPeriod(resolvePeriod({ period: "fy" }, "2026-12-18"), "2026-12-18")).toMatchObject({ from: "2025-07-01", to: "2025-12-18" });
  });

  it("compares a finished period with the whole period before", () => {
    const lastFy = resolvePeriod({ period: "last-fy" }, "2026-12-18");
    expect(previousPeriod(lastFy, "2026-12-18")).toMatchObject({ from: "2024-07-01", to: "2025-06-30", partial: false });
    const feb = { key: "month" as const, from: "2026-02-01", to: "2026-02-28", label: "February 2026" };
    expect(previousPeriod(feb, "2026-12-18")).toMatchObject({ from: "2026-01-01", to: "2026-01-31" });
  });

  it("compares a custom range with the same number of days just before it", () => {
    const custom = resolvePeriod({ period: "custom", from: "2026-03-10", to: "2026-03-19" }, "2026-12-18");
    expect(previousPeriod(custom, "2026-12-18")).toMatchObject({ from: "2026-02-28", to: "2026-03-09" });
  });

  it("lists the months a range touches, cut to the range", () => {
    const months = monthsIn({ from: "2026-01-15", to: "2026-03-10" });
    expect(months.map((m) => [m.key, m.from, m.to])).toEqual([
      ["2026-01", "2026-01-15", "2026-01-31"],
      ["2026-02", "2026-02-01", "2026-02-28"],
      ["2026-03", "2026-03-01", "2026-03-10"],
    ]);
    expect(monthsIn({ from: "2026-07-01", to: "2027-06-30" })).toHaveLength(12);
  });

  it("gives twelve whole months for a trend and the month before for the summary email", () => {
    const months = trendMonths("2026-12-18");
    expect(months).toHaveLength(12);
    expect(months[0]).toMatchObject({ key: "2026-01", from: "2026-01-01" });
    expect(months[11]).toMatchObject({ key: "2026-12", to: "2026-12-31", short: "Dec" });
    expect(lastMonth("2027-01-01")).toMatchObject({ key: "2026-12", from: "2026-12-01", to: "2026-12-31", label: "December 2026" });
  });

  it("knows how much of a period has happened", () => {
    expect(elapsed({ from: "2026-12-01", to: "2026-12-31" }, "2026-12-18")).toEqual({ from: "2026-12-01", to: "2026-12-18" });
    expect(elapsed({ from: "2027-01-01", to: "2027-01-31" }, "2026-12-18")).toBeNull();
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(rangeLabel({ from: "2025-12-01", to: "2026-01-31" })).toBe("1 Dec 2025 to 31 Jan 2026");
  });

  it("keeps the period and extra settings in report links", () => {
    expect(periodQuery(resolvePeriod({ period: "quarter" }, "2026-12-18"), { compare: "off", stage: undefined })).toBe("period=quarter&compare=off");
    expect(periodQuery(resolvePeriod({ period: "custom", from: "2026-01-01", to: "2026-01-31" }, "2026-12-18"))).toBe("period=custom&from=2026-01-01&to=2026-01-31");
  });
});

describe("changes against the previous period", () => {
  it("measures the change and its share of the figure before", () => {
    expect(delta(1200, 1000)).toEqual({ current: 1200, previous: 1000, change: 200, percent: 2000, direction: "up" });
    expect(delta(0, 0).direction).toBe("same");
    expect(delta(5, 0).percent).toBeNull();
    expect(delta(-50, -100).percent).toBe(5000);
  });

  it("puts the change into words", () => {
    expect(deltaWords(delta(1125, 1000))).toBe("Up 13%");
    expect(deltaWords(delta(1045, 1000))).toBe("Up 4.5%");
    expect(deltaWords(delta(500, 1000))).toBe("Down 50%");
    expect(deltaWords(delta(5, 0))).toBe("Up from nothing");
    expect(deltaWords(delta(2750, 2540), "points")).toBe("Up 2.1 points");
    expect(deltaWords(delta(3, 5), "count")).toBe("Down 2");
    expect(deltaWords(delta(4, 4), "count")).toBe("Same");
  });
});

describe("stage durations", () => {
  const created = at("2026-01-01T00:00:00Z");
  const now = at("2026-02-01T00:00:00Z");

  it("adds up the days in each stage, with the current stage running to now", () => {
    const time = stageDurations({
      createdAt: created,
      currentStage: "selection",
      now,
      changes: [
        { at: at("2026-01-11T00:00:00Z"), to: "concept" },
        { at: at("2026-01-21T00:00:00Z"), to: "selection", from: "concept" },
      ],
    });
    expect(time.days).toEqual({ brief: 10, concept: 10, selection: 11 });
    expect(time.complete).toBe(true);
    expect(time.currentSince).toEqual(at("2026-01-21T00:00:00Z"));
  });

  it("adds a return visit to the same stage and ignores a change to the stage it is already at", () => {
    const time = stageDurations({
      createdAt: created,
      currentStage: "concept",
      now,
      changes: [
        { at: at("2026-01-05T00:00:00Z"), to: "concept" },
        { at: at("2026-01-06T00:00:00Z"), to: "concept" },
        { at: at("2026-01-10T00:00:00Z"), to: "brief" },
        { at: at("2026-01-20T00:00:00Z"), to: "concept" },
      ],
    });
    expect(time.days).toEqual({ brief: 14, concept: 17 });
  });

  it("starts where the first automatic change says it came from, and flags missing history", () => {
    const auto = stageDurations({ createdAt: created, currentStage: "approved", now, changes: [{ at: at("2026-01-11T00:00:00Z"), to: "approved", from: "presentation" }] });
    expect(auto.days).toEqual({ presentation: 10, approved: 21 });
    const missing = stageDurations({ createdAt: created, currentStage: "ordering", now, changes: [] });
    expect(missing.complete).toBe(false);
    expect(missing.days).toEqual({ ordering: 31 });
  });

  it("averages each stage over the projects that reached it", () => {
    const a = stageDurations({ createdAt: created, currentStage: "concept", now, changes: [{ at: at("2026-01-11T00:00:00Z"), to: "concept" }] });
    const b = stageDurations({ createdAt: created, currentStage: "brief", now, changes: [] });
    const avg = averageStageDays([a, b]);
    expect(avg.brief).toBe(20.5);
    expect(avg.concept).toBe(21);
    expect(avg.ordering).toBeNull();
  });
});

describe("target dates", () => {
  it("says whether a project will make its target date", () => {
    expect(targetStatus({ stage: "complete", targetDate: "2026-01-01", today: "2026-12-18" }).status).toBe("complete");
    expect(targetStatus({ stage: "brief", targetDate: null, today: "2026-12-18" }).status).toBe("no_target");
    expect(targetStatus({ stage: "ordering", targetDate: "2026-12-17", today: "2026-12-18" })).toEqual({ status: "late", daysLeft: -1 });
    expect(targetStatus({ stage: "selection", targetDate: "2027-01-10", today: "2026-12-18" }).status).toBe("at_risk");
    expect(targetStatus({ stage: "ordering", targetDate: "2027-01-10", today: "2026-12-18" }).status).toBe("on_track");
    expect(targetStatus({ stage: "ordering", targetDate: "2026-12-24", today: "2026-12-18" }).status).toBe("at_risk");
    expect(targetStatus({ stage: "brief", targetDate: "2027-03-01", today: "2026-12-18" })).toEqual({ status: "on_track", daysLeft: 73 });
  });

  it("counts projects running on a day", () => {
    const projects = [
      { createdOn: "2026-01-05", completedOn: null },
      { createdOn: "2026-02-01", completedOn: "2026-06-30" },
      { createdOn: "2026-07-01", completedOn: null },
    ];
    expect(activeOn(projects, "2026-01-31")).toBe(1);
    expect(activeOn(projects, "2026-06-29")).toBe(2);
    expect(activeOn(projects, "2026-06-30")).toBe(1);
    expect(activeOn(projects, "2026-12-18")).toBe(2);
  });
});

describe("client decision turnaround", () => {
  const published = at("2026-12-01T00:00:00Z");

  it("times the first view and first decision from sharing, ignoring anything earlier", () => {
    const t = turnaround({ publishedAt: published, opens: [at("2026-11-30T00:00:00Z"), at("2026-12-01T05:00:00Z"), at("2026-12-01T02:00:00Z")], decisions: [at("2026-12-03T00:00:00Z")] });
    expect(t).toEqual({ toFirstViewHours: 2, toDecisionHours: 48 });
    expect(turnaround({ publishedAt: published, opens: [], decisions: [] })).toEqual({ toFirstViewHours: null, toDecisionHours: null });
  });

  it("averages known times and words them for people", () => {
    expect(average([2, null, 4])).toBe(3);
    expect(average([null])).toBeNull();
    expect(formatHours(null)).toBe("Not Yet");
    expect(formatHours(0.5)).toBe("Under an hour");
    expect(formatHours(5)).toBe("5 hours");
    expect(formatHours(60)).toBe("2.5 days");
    expect(formatHours(24 * 12)).toBe("12 days");
  });

  it("counts the latest answer on each item once", () => {
    const counts = decisionCounts([
      { sectionId: "s1", slotId: "a", decision: "declined", createdAt: at("2026-12-01T00:00:00Z") },
      { sectionId: "s1", slotId: "a", decision: "approved", createdAt: at("2026-12-02T00:00:00Z") },
      { sectionId: "s1", slotId: "b", decision: "approved", createdAt: at("2026-12-02T00:00:00Z") },
      { sectionId: "s2", slotId: null, decision: "declined", createdAt: at("2026-12-02T00:00:00Z") },
    ]);
    expect(counts).toEqual({ approved: 2, declined: 1, approvalBps: 6667 });
    expect(decisionCounts([]).approvalBps).toBeNull();
  });
});

describe("margin by group", () => {
  const row = (over: Partial<SelectedRow>): SelectedRow => ({
    slotId: "slot",
    projectId: "p1",
    quantity: 1,
    sellOverrideCents: null,
    chosenAt: at("2026-12-01T00:00:00Z"),
    variantId: "v1",
    productId: "prod1",
    productName: "Linen Sofa",
    brand: "Brand A",
    category: "Sofas",
    supplierId: "sup1",
    supplierName: "Supplier One",
    supplierDiscountBps: 4000,
    retailCents: 110_000,
    tradeCents: null,
    sellPolicy: "retail",
    sellAdjustBps: 0,
    ...over,
  });

  it("prices a selection the way the project's schedule does", () => {
    const priced = priceSelection(row({}), []);
    expect(priced).toMatchObject({ sellCents: 110_000, costCents: 66_000, marginExGstCents: 40_000 });
    const marked = priceSelection(row({ sellPolicy: "markup", sellAdjustBps: 5000 }), []);
    expect(marked.sellCents).toBe(99_000);
    const ruled = priceSelection(row({}), [{ supplierId: "sup1", matchType: "brand", matchValue: "brand a", discountBps: 5000 }]);
    expect(ruled.costCents).toBe(55_000);
    const other = priceSelection(row({}), [{ supplierId: "sup2", matchType: "brand", matchValue: "brand a", discountBps: 5000 }]);
    expect(other.costCents).toBe(66_000);
    expect(priceSelection(row({ sellOverrideCents: 132_000 }), []).sellCents).toBe(132_000);
  });

  it("totals spend, margin, discount and sell against retail for each group, largest first", () => {
    const items: PricedItem[] = [
      priceSelection(row({ slotId: "a", quantity: 2 }), []),
      priceSelection(row({ slotId: "b", projectId: "p2", category: "Lighting", productId: "prod2", productName: "Pendant", retailCents: 22_000, sellPolicy: "discount", sellAdjustBps: 1000 }), []),
      priceSelection(row({ slotId: "c", projectId: "p2", retailCents: null }), []),
    ];
    const groups = groupItems(items, (i) => ({ key: i.category ?? "none", label: i.category ?? "No Category" }));
    expect(groups.map((g) => g.key)).toEqual(["Sofas", "Lighting"]);
    const sofas = groups[0];
    expect(sofas).toMatchObject({ lines: 2, quantity: 3, projects: 2, sellExGstCents: 200_000, costExGstCents: 120_000, marginExGstCents: 80_000, marginBps: 4000, discountBps: 4000, sellVsRetailBps: 10_000 });
    const lighting = groups[1];
    // Sold at 10% off retail: $198 including GST, $180 before GST. Cost $132, $120 before GST.
    expect(lighting).toMatchObject({ sellExGstCents: 18_000, costExGstCents: 12_000, marginExGstCents: 6000, sellVsRetailBps: 9000 });
  });

  it("folds small groups into Other", () => {
    const items = ["A", "B", "C", "D"].map((c, i) => priceSelection(row({ slotId: c, category: c, retailCents: 11_000 * (4 - i) }), []));
    const folded = foldGroups(
      groupItems(items, (i) => ({ key: i.category ?? "", label: i.category ?? "" })),
      2,
    );
    expect(folded.map((g) => g.label)).toEqual(["A", "B", "Other"]);
    expect(folded[2].sellExGstCents).toBe(30_000);
    expect(folded[2].lines).toBe(2);
  });
});

describe("price changes", () => {
  it("finds changes in the range against the price before, on trade where both have one", () => {
    const snaps = [
      { variantId: "v1", retailCents: 100_000, tradeCents: 60_000, capturedAt: at("2026-10-01T00:00:00Z"), capturedOn: "2026-10-01" },
      { variantId: "v1", retailCents: 100_000, tradeCents: 66_000, capturedAt: at("2026-12-05T00:00:00Z"), capturedOn: "2026-12-05" },
      { variantId: "v1", retailCents: 100_000, tradeCents: 66_000, capturedAt: at("2026-12-10T00:00:00Z"), capturedOn: "2026-12-10" },
      { variantId: "v2", retailCents: 50_000, tradeCents: null, capturedAt: at("2026-12-01T00:00:00Z"), capturedOn: "2026-12-01" },
      { variantId: "v2", retailCents: 45_000, tradeCents: null, capturedAt: at("2026-12-02T00:00:00Z"), capturedOn: "2026-12-02" },
      { variantId: "v3", retailCents: 10_000, tradeCents: null, capturedAt: at("2026-12-02T00:00:00Z"), capturedOn: "2026-12-02" },
    ];
    const changes = priceChanges(snaps, { from: "2026-12-01", to: "2026-12-31" });
    expect(changes).toEqual([
      { variantId: "v1", on: "2026-12-05", wasRetailCents: 100_000, nowRetailCents: 100_000, wasTradeCents: 60_000, nowTradeCents: 66_000, changeBps: 1000 },
      { variantId: "v2", on: "2026-12-02", wasRetailCents: 50_000, nowRetailCents: 45_000, wasTradeCents: null, nowTradeCents: null, changeBps: -1000 },
    ]);
    expect(priceChanges(snaps, { from: "2026-11-01", to: "2026-11-30" })).toEqual([]);
  });
});

describe("counting by month", () => {
  const months = monthsIn({ from: "2026-10-01", to: "2026-12-31" });
  it("counts and sums by month", () => {
    expect(countByMonth(["2026-10-01", "2026-10-31", "2026-12-18", "2027-01-01"], months)).toEqual([2, 0, 1]);
    expect(sumByMonth([{ on: "2026-11-02", cents: 500 }, { on: "2026-11-30", cents: 250 }], (r) => r.on, (r) => r.cents, months)).toEqual([0, 750, 0]);
  });
});

describe("report tables", () => {
  const table: ReportTable = {
    key: "projects",
    title: "Every Project",
    columns: [
      { key: "project", label: "Project", kind: "text" },
      { key: "budget", label: "Budget", kind: "money", note: "Before GST" },
      { key: "margin", label: "Margin", kind: "percent" },
      { key: "days", label: "Days in Stage", kind: "days" },
    ],
    rows: [
      { id: "1", cells: { project: "Beach House", budget: 1_234_550, margin: 2537, days: 3.26 } },
      { id: "2", cells: { project: "City Flat", budget: null, margin: null, days: 10 } },
      { id: "3", cells: { project: "=Formula", budget: 50_000, margin: -500, days: 0.5 } },
    ],
    totals: { budget: 1_284_550 },
    empty: "None",
  };

  it("reads the sort from the page address for its own table only", () => {
    expect(readSort(table, "projects:margin", "asc")).toEqual({ column: "margin", dir: "asc" });
    expect(readSort(table, "projects:margin", undefined)).toEqual({ column: "margin", dir: "desc" });
    expect(readSort(table, "other:margin", "asc")).toBeNull();
    expect(readSort(table, "projects:nope", "asc")).toBeNull();
  });

  it("sorts with empty cells last either way", () => {
    expect(sortRows(table, { column: "budget", dir: "desc" }).map((r) => r.id)).toEqual(["1", "3", "2"]);
    expect(sortRows(table, { column: "budget", dir: "asc" }).map((r) => r.id)).toEqual(["3", "1", "2"]);
    expect(sortRows(table, { column: "project", dir: "asc" }).map((r) => r.id)).toEqual(["3", "1", "2"]);
    expect(sortRows(table, null)).toBe(table.rows);
  });

  it("writes CSV with a heading row, plain amounts, safe text and totals", () => {
    const csv = tableCsv(table).split("\r\n");
    expect(csv[0]).toBe('Project,"Budget (AUD), Before GST",Margin (%),Days in Stage (Days)');
    expect(csv[1]).toBe("Beach House,12345.50,25.4,3.3");
    expect(csv[2]).toBe("City Flat,,,10");
    expect(csv[3]).toBe("'=Formula,500.00,-5,0.5");
    expect(csv[4]).toBe("Total,12845.50,,");
    expect(csvValue("hours", 36)).toBe(1.5);
  });

  it("shows values the way the page reads them", () => {
    expect(displayValue("money", 1_234_550)).toBe("$12,346");
    expect(displayValue("percent", 2537)).toBe("25.4%");
    expect(displayValue("days", 0.4)).toBe("Under a day");
    expect(displayValue("days", 3.6)).toBe("4 days");
    expect(displayValue("date", "2026-12-18")).toBe("18 Dec 2026");
    expect(displayValue("count", 1200)).toBe("1,200");
    expect(displayValue("money", null)).toBe("");
  });
});

describe("coming up", () => {
  const e = (id: string, on: string, kind: UpcomingEvent["kind"] = "target"): UpcomingEvent => ({ id, kind, on, title: id, detail: "", href: "/" });

  it("keeps the next fortnight, soonest first, grouped by day", () => {
    const groups = upcoming([e("late", "2026-12-17"), e("b", "2026-12-19", "invoice"), e("a", "2026-12-19", "target"), e("today", "2026-12-18"), e("edge", "2027-01-01"), e("far", "2027-01-02")], "2026-12-18", 14);
    expect(groups.map((g) => [g.label, g.events.map((x) => x.id)])).toEqual([
      ["Today", ["today"]],
      ["Tomorrow", ["a", "b"]],
      ["Fri 1 Jan", ["edge"]],
    ]);
    expect(dayLabel("2026-12-21", "2026-12-18")).toBe("Mon 21 Dec");
  });

  it("shows the first few and says how many are left", () => {
    const groups = upcoming([e("1", "2026-12-18"), e("2", "2026-12-18"), e("3", "2026-12-19"), e("4", "2026-12-20")], "2026-12-18");
    const first = firstEvents(groups, 3);
    expect(first.groups.map((g) => g.events.length)).toEqual([2, 1]);
    expect(first.hidden).toBe(1);
  });
});

describe("who sees which report", () => {
  it("gives money reports to people who see trade cost, Team Workload to admins, and nothing to clients", () => {
    const slugs = (role: "studio_admin" | "designer" | "client") => reportsFor({ role }).map((r) => r.slug);
    expect(slugs("studio_admin")).toEqual(["studio-performance", "projects", "suppliers-and-spend", "products-and-categories", "client-decisions", "team-workload", "ai-usage"]);
    expect(slugs("designer")).not.toContain("team-workload");
    expect(slugs("designer")).toContain("studio-performance");
    expect(slugs("client")).toEqual([]);
    expect(canSeeReports({ role: "client" })).toBe(false);
    expect(canSeeReports({ role: "designer" })).toBe(true);
  });

  it("keeps a slot for Leads and Proposals without showing it", () => {
    expect(reports.some((r) => r.slug === "leads-and-proposals" && !r.ready)).toBe(true);
    expect(getReport("leads-and-proposals")).toBeUndefined();
    expect(reportsFor({ platformRole: "super_admin", role: "studio_admin" }).map((r) => r.slug)).not.toContain("leads-and-proposals");
  });

  it("puts every money report behind trade cost access", () => {
    for (const slug of ["studio-performance", "projects", "suppliers-and-spend", "products-and-categories"]) expect(getReport(slug)?.permission).toBe("projects.view_costs");
    expect(getReport("team-workload")?.permission).toBe("studio.manage_team");
  });
});
