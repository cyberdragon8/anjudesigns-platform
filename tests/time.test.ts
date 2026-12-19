import { describe, expect, it } from "vitest";
import { billableValue, draftExtraHoursInvoice, elapsedMinutes, feeBurn, formatDuration, hoursText, parseDuration, plusGst, revisionSummary, scheduleInvoicedCents, weekOf, type BurnEntry } from "@/lib/time/burn";
import { feeSettingsSchema, parseHoursAllowed, timeEntrySchema } from "@/lib/validation/time";

const entry = (minutes: number, over: Partial<BurnEntry> = {}): BurnEntry => ({ minutes, category: "design", billable: false, invoiced: false, userId: "u1", userName: "Designer One", ...over });

describe("reading and showing time", () => {
  it("reads hours, clock time and minutes", () => {
    expect(parseDuration("1.5")).toBe(90);
    expect(parseDuration("1.5h")).toBe(90);
    expect(parseDuration(".25")).toBe(15);
    expect(parseDuration("1:30")).toBe(90);
    expect(parseDuration("90m")).toBe(90);
    expect(parseDuration("45 min")).toBe(45);
    expect(parseDuration("1h 30m")).toBe(90);
    expect(parseDuration("2 hours")).toBe(120);
  });
  it("refuses nothing, nonsense and more than a day", () => {
    for (const bad of ["", "0", "abc", "1:75", "25", "-1", "1.555", "1500m"]) expect(parseDuration(bad), bad).toBeNull();
    expect(parseDuration("24")).toBe(1440);
  });
  it("shows time in hours and minutes", () => {
    expect(formatDuration(45)).toBe("45 min");
    expect(formatDuration(120)).toBe("2 h");
    expect(formatDuration(95)).toBe("1 h 35 min");
    expect(hoursText(90)).toBe("1.5");
    expect(hoursText(50)).toBe("0.83");
  });
  it("counts a timer in whole minutes, at least one", () => {
    const start = new Date("2026-03-02T00:00:00Z");
    expect(elapsedMinutes(start, new Date("2026-03-02T00:00:05Z"))).toBe(1);
    expect(elapsedMinutes(start, new Date("2026-03-02T01:29:40Z"))).toBe(90);
    // A timer left running for days is capped at one day.
    expect(elapsedMinutes(start, new Date("2026-03-09T00:00:00Z"))).toBe(1440);
  });
  it("finds the Monday to Sunday week of a date", () => {
    expect(weekOf("2026-12-18")).toMatchObject({ start: "2026-12-14", end: "2026-12-20" });
    expect(weekOf("2026-12-14").start).toBe("2026-12-14");
    expect(weekOf("2026-12-20").start).toBe("2026-12-14");
    expect(weekOf("2027-01-01").days).toHaveLength(7);
  });
});

describe("billable value and GST", () => {
  it("values time at the hourly rate in whole cents", () => {
    expect(billableValue(60, 20_000)).toBe(20_000);
    expect(billableValue(90, 20_000)).toBe(30_000);
    expect(billableValue(10, 20_000)).toBe(3_333);
    expect(billableValue(0, 20_000)).toBe(0);
  });
  it("adds 10% GST for a registered studio and none otherwise", () => {
    expect(plusGst(30_000, true)).toEqual({ exGst: 30_000, gst: 3_000, incGst: 33_000 });
    expect(plusGst(3_333, true)).toEqual({ exGst: 3_333, gst: 333, incGst: 3_666 });
    expect(plusGst(30_000, false)).toEqual({ exGst: 30_000, gst: 0, incGst: 30_000 });
  });
});

describe("fee burn", () => {
  const settings = { designFeeCents: 1_200_000, allowedMinutes: 60 * 60, hourlyRateCents: 20_000, gstRegistered: true };
  it("counts only in scope time against the hours allowed", () => {
    const burn = feeBurn({ ...settings, entries: [entry(600), entry(300, { category: "sourcing" }), entry(120, { billable: true, category: "revision" })] });
    expect(burn.totalMinutes).toBe(1020);
    expect(burn.inScopeMinutes).toBe(900);
    expect(burn.outOfScopeMinutes).toBe(120);
    expect(burn.usedBps).toBe(2500);
    expect(burn.remainingMinutes).toBe(2700);
    expect(burn.overMinutes).toBe(0);
  });
  it("works out the hourly rate the fee is earning", () => {
    // $12,000 over 15 hours is $800 an hour.
    expect(feeBurn({ ...settings, entries: [entry(900)] }).effectiveRateCents).toBe(80_000);
    // Over 80 hours it is $150, under the $200 rate.
    const thin = feeBurn({ ...settings, entries: [entry(4800)] });
    expect(thin.effectiveRateCents).toBe(15_000);
    expect(thin.belowRate).toBe(true);
    expect(thin.overMinutes).toBe(1200);
    expect(thin.usedBps).toBe(13_333);
    expect(thin.remainingMinutes).toBe(0);
  });
  it("has no rate without a fee or without time", () => {
    expect(feeBurn({ ...settings, designFeeCents: null, entries: [entry(60)] }).effectiveRateCents).toBeNull();
    expect(feeBurn({ ...settings, entries: [] }).effectiveRateCents).toBeNull();
    expect(feeBurn({ ...settings, entries: [entry(60, { billable: true })] }).effectiveRateCents).toBeNull();
  });
  it("has no share used when no hours are allowed", () => {
    const burn = feeBurn({ ...settings, allowedMinutes: null, entries: [entry(60)] });
    expect(burn.usedBps).toBeNull();
    expect(burn.remainingMinutes).toBeNull();
  });
  it("values out of scope time that has not been invoiced", () => {
    const burn = feeBurn({ ...settings, entries: [entry(90, { billable: true }), entry(60, { billable: true, invoiced: true }), entry(30)] });
    expect(burn.unbilledMinutes).toBe(90);
    expect(burn.invoicedMinutes).toBe(60);
    expect(burn.unbilled).toEqual({ exGst: 30_000, gst: 3_000, incGst: 33_000 });
  });
  it("splits time by person and by kind of work, largest first", () => {
    const burn = feeBurn({ ...settings, entries: [entry(60), entry(180, { userId: "u2", userName: "Designer Two", category: "sourcing" }), entry(60, { category: "sourcing", billable: true })] });
    expect(burn.byPerson.map((g) => [g.label, g.minutes])).toEqual([["Designer Two", 180], ["Designer One", 120]]);
    expect(burn.byCategory.map((g) => [g.label, g.minutes, g.outOfScopeMinutes])).toEqual([["Sourcing", 240, 60], ["Design", 60, 0]]);
    expect(burn.byPerson[0].shareBps).toBe(6000);
  });
  it("ignores a running timer that has no minutes yet", () => {
    expect(feeBurn({ ...settings, entries: [entry(0), entry(30)] }).totalMinutes).toBe(30);
  });
});

describe("revision rounds", () => {
  const published = (id: string, on: string) => ({ id, title: `Presentation ${id}`, publishedOn: on });
  it("does not count the first presentation, which is the design plan", () => {
    const s = revisionSummary({ presentations: [published("a", "2026-03-01")], manual: [], included: 2 });
    expect(s.used).toBe(0);
    expect(s.nextBillable).toBe(false);
    expect(s.label).toBe("No Rounds Used, 2 Included");
  });
  it("counts each later presentation as a round", () => {
    const s = revisionSummary({ presentations: [published("b", "2026-03-10"), published("a", "2026-03-01"), published("c", "2026-03-20")], manual: [], included: 2 });
    expect(s.rounds.map((r) => [r.number, r.title, r.billable])).toEqual([[1, "Presentation b", false], [2, "Presentation c", false]]);
    expect(s.label).toBe("Round 2 of 2");
    // Both included rounds are used, so the next one is charged.
    expect(s.nextBillable).toBe(true);
    expect(s.billableRounds).toBe(0);
  });
  it("mixes in rounds recorded by hand, in date order, and marks the ones past the limit billable", () => {
    const s = revisionSummary({ presentations: [published("a", "2026-03-01"), published("b", "2026-03-10")], manual: [{ id: "m1", roundDate: "2026-03-05", note: "Layout reworked" }, { id: "m2", roundDate: "2026-03-15", note: "Colours changed" }], included: 2 });
    expect(s.rounds.map((r) => [r.number, r.source, r.billable])).toEqual([[1, "manual", false], [2, "presentation", false], [3, "manual", true]]);
    expect(s.billableRounds).toBe(1);
    expect(s.label).toBe("Round 3, 1 Beyond the 2 Included");
  });
  it("treats every round as billable when none are included", () => {
    const s = revisionSummary({ presentations: [], manual: [{ id: "m1", roundDate: "2026-03-05", note: "Rework" }], included: 0 });
    expect(s.nextBillable).toBe(true);
    expect(s.rounds[0].billable).toBe(true);
  });
  it("warns only once the last included round is used", () => {
    expect(revisionSummary({ presentations: [published("a", "2026-03-01"), published("b", "2026-03-10")], manual: [], included: 2 }).nextBillable).toBe(false);
  });
});

describe("invoicing extra hours", () => {
  const base = { hourlyRateCents: 20_000, gstRegistered: true, projectName: "Sample Project" };
  it("makes one line for each kind of work, at the rate plus GST", () => {
    const draft = draftExtraHoursInvoice({ ...base, entries: [{ id: "1", minutes: 90, category: "revision" }, { id: "2", minutes: 30, category: "revision" }, { id: "3", minutes: 60, category: "sourcing" }] });
    if (!draft.ok) throw new Error(draft.problem);
    expect(draft.lines).toEqual([
      { description: "Additional design work: Revision, 2 hours at $200 an hour plus GST", quantity: 1, unitCents: 44_000 },
      { description: "Additional design work: Sourcing, 1 hour at $200 an hour plus GST", quantity: 1, unitCents: 22_000 },
    ]);
    expect(draft.exGstCents).toBe(60_000);
    expect(draft.totalCents).toBe(66_000);
    expect(draft.minutes).toBe(180);
    expect(draft.entryIds).toEqual(["1", "2", "3"]);
    expect(draft.title).toBe("Extra Design Hours: Sample Project");
  });
  it("charges no GST for a studio that is not registered", () => {
    const draft = draftExtraHoursInvoice({ ...base, gstRegistered: false, entries: [{ id: "1", minutes: 60, category: "admin" }] });
    if (!draft.ok) throw new Error(draft.problem);
    expect(draft.totalCents).toBe(20_000);
    expect(draft.lines[0].description).toBe("Additional design work: Admin, 1 hour at $200 an hour");
  });
  it("refuses when there is nothing to invoice or no rate", () => {
    expect(draftExtraHoursInvoice({ ...base, entries: [] }).ok).toBe(false);
    expect(draftExtraHoursInvoice({ ...base, hourlyRateCents: 0, entries: [{ id: "1", minutes: 60, category: "admin" }] }).ok).toBe(false);
  });
  it("leaves extra hours out of what has been invoiced for the selections", () => {
    expect(scheduleInvoicedCents([{ totalCents: 500_000, offScheduleCents: 0 }, { totalCents: 66_000, offScheduleCents: 66_000 }, { totalCents: 120_000, offScheduleCents: 20_000 }])).toBe(600_000);
  });
});

describe("time forms", () => {
  const good = { projectId: "0b9c2a0e-1c1d-4c7a-9a3e-2f6d0e8b7a11", entryDate: "2026-12-18", userId: "", duration: "1.5", category: "design", note: "", billable: false };
  it("accepts a good entry and names what is wrong with a bad one", () => {
    expect(timeEntrySchema.safeParse(good).success).toBe(true);
    expect(timeEntrySchema.safeParse({ ...good, duration: "lots" }).success).toBe(false);
    expect(timeEntrySchema.safeParse({ ...good, category: "lunch" }).success).toBe(false);
    expect(timeEntrySchema.safeParse({ ...good, entryDate: "18/12/2026" }).success).toBe(false);
    expect(timeEntrySchema.safeParse({ ...good, projectId: "" }).success).toBe(false);
  });
  it("checks the fee settings", () => {
    expect(feeSettingsSchema.safeParse({ designFee: "12000", hoursAllowed: "60", hourlyRate: "200", revisionRounds: "2" }).success).toBe(true);
    expect(feeSettingsSchema.safeParse({ designFee: "", hoursAllowed: "", hourlyRate: "200.00", revisionRounds: "0" }).success).toBe(true);
    expect(feeSettingsSchema.safeParse({ designFee: "", hoursAllowed: "", hourlyRate: "0", revisionRounds: "2" }).success).toBe(false);
    expect(feeSettingsSchema.safeParse({ designFee: "", hoursAllowed: "many", hourlyRate: "200", revisionRounds: "2" }).success).toBe(false);
    expect(feeSettingsSchema.safeParse({ designFee: "", hoursAllowed: "", hourlyRate: "200", revisionRounds: "99" }).success).toBe(false);
    expect(parseHoursAllowed("62.5")).toBe(3750);
    expect(parseHoursAllowed("0")).toBeNull();
  });
});
