import { optionFigures } from "@/lib/selection/figures";
import { describe, expect, it } from "vitest";
import { addDays, balanceToday, brisbaneToday, buildForecast, businessDaysBefore, forecastCsv, monthBuckets, nextFourWeeks, resolveReceivable, weekBuckets, weekStart, withoutBilledOrders, type FlowItem } from "@/lib/finance/cashflow";
import { changeFrom, dollarsAndCents, periodBefore, wholeDollars } from "@/lib/finance/format";
import { holidayName, holidaysKnownUntil, isBusinessDay } from "@/lib/finance/holidays";
import { composeReminder, currentStep, decideReminder, defaultReminderSteps, firstNameOf, manualReminderKey, mergeValues, nextReminder, reminderKey, reminderStepsFrom, renderTemplate, timelineText, unknownMergeFields, type ReminderInvoice, type ReminderRecord } from "@/lib/finance/reminders";
import { assessMargin, canContinuePast, catalogueMarginTargetBps, DEFAULT_MARGIN_TARGET_BPS, marginSettingsFrom, type MarginLine } from "@/lib/pricing/guardrail";
import { scheduleMarginLines } from "@/lib/selection/margin-lines";
import { expectationSchema, marginAckSchema, marginSettingsSchema, openingBalanceSchema, parseBalance, reminderSettingsSchema, splitEmails } from "@/lib/validation/cashflow";

// Saturday 19 December 2026 in Brisbane. The week it sits in started on Monday 14 December.
const today = "2026-12-19";

const item = (id: string, direction: "in" | "out", amountCents: number, date: string | null, extra: Partial<FlowItem> = {}): FlowItem => ({ id, direction, kind: direction === "in" ? "draft_invoice" : "bill", label: id, projectId: "p1", projectName: "Sample Project", amountCents, date, href: "/projects/p1/money", ...extra });
const invoice = (id: string, amountCents: number, dueDate: string, extra: Partial<FlowItem> = {}): FlowItem => item(id, "in", amountCents, extra.date ?? dueDate, { kind: "invoice", dueDate, invoiceId: id, ...extra });

describe("weeks and months", () => {
  it("starts every week on Monday", () => {
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
    expect(weekStart("2026-12-19")).toBe("2026-12-14");
    expect(weekStart("2026-12-20")).toBe("2026-12-14");
    expect(weekStart("2026-12-21")).toBe("2026-12-21");
    expect(weekStart("2027-01-01")).toBe("2026-12-28");
  });

  it("uses the calendar in Brisbane, ten hours ahead of UTC all year", () => {
    // One minute before midnight on Sunday night in Brisbane, then midnight on Monday.
    expect(brisbaneToday(new Date("2026-12-20T13:59:00Z"))).toBe("2026-12-20");
    expect(brisbaneToday(new Date("2026-12-20T14:00:00Z"))).toBe("2026-12-21");
    expect(weekStart(brisbaneToday(new Date("2026-12-20T13:59:00Z")))).toBe("2026-12-14");
    expect(weekStart(brisbaneToday(new Date("2026-12-20T14:00:00Z")))).toBe("2026-12-21");
    // No daylight saving in Queensland: the same offset in July.
    expect(brisbaneToday(new Date("2026-07-05T13:59:00Z"))).toBe("2026-07-05");
    expect(brisbaneToday(new Date("2026-07-05T14:00:00Z"))).toBe("2026-07-06");
  });

  it("lays out thirteen weeks, Monday to Sunday, from the week today is in", () => {
    const weeks = weekBuckets(today);
    expect(weeks).toHaveLength(13);
    expect(weeks[0]).toMatchObject({ from: "2026-12-14", to: "2026-12-20", label: "Week of 14 Dec" });
    expect(weeks[1]).toMatchObject({ from: "2026-12-21", to: "2026-12-27" });
    expect(weeks[12]).toMatchObject({ from: "2027-03-08", to: "2027-03-14" });
    for (const w of weeks) expect(new Date(`${w.from}T00:00:00Z`).getUTCDay()).toBe(1);
  });

  it("lays out six months across a year end", () => {
    const months = monthBuckets(today);
    expect(months.map((m) => m.key)).toEqual(["2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05"]);
    expect(months[2]).toMatchObject({ from: "2027-02-01", to: "2027-02-28", label: "February 2027" });
  });

  it("counts business days back from a date", () => {
    // Ten business days before Monday 1 February 2027 is Monday 18 January.
    expect(businessDaysBefore("2027-02-01", 10)).toBe("2027-01-18");
    expect(businessDaysBefore("2027-02-01", 0)).toBe("2027-02-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("the forecast", () => {
  it("puts each item in its week, on both boundaries", () => {
    const f = buildForecast({ today, items: [item("sun", "in", 100, "2026-12-20"), item("mon", "in", 200, "2026-12-21"), item("next-sun", "out", 50, "2026-12-27")] });
    expect(f.buckets[0].items.map((i) => i.id)).toEqual(["sun"]);
    expect(f.buckets[1].items.map((i) => i.id)).toEqual(["mon", "next-sun"]);
    expect(f.buckets[1]).toMatchObject({ inCents: 200, outCents: 50, netCents: 150 });
  });

  it("carries late items into the current week and marks them", () => {
    const f = buildForecast({ today, items: [item("old-bill", "out", 4000, "2026-11-02"), item("this-week", "in", 1000, "2026-12-19")] });
    expect(f.buckets[0].items.map((i) => [i.id, i.late])).toEqual([["old-bill", true], ["this-week", false]]);
    expect(f.totals.lateOutCents).toBe(4000);
    // Earlier this week but before today is late too.
    expect(buildForecast({ today, items: [item("monday", "out", 1, "2026-12-14")] }).buckets[0].items[0].late).toBe(true);
  });

  it("keeps undated items and those past the horizon out of the balance", () => {
    const f = buildForecast({ today, startCents: 0, items: [item("undated", "out", 9000, null), item("far", "in", 7000, "2027-06-01"), item("soon", "in", 500, "2026-12-22")] });
    expect(f.undated.map((i) => i.id)).toEqual(["undated"]);
    expect(f.later.map((i) => i.id)).toEqual(["far"]);
    expect(f.buckets.at(-1)!.closingCents).toBe(500);
    expect(f.totals).toMatchObject({ inCents: 500, outCents: 0, undatedOutCents: 9000 });
  });

  it("runs the balance forward from the opening balance and finds the lowest point", () => {
    const f = buildForecast({
      today,
      startCents: 1_000_000,
      items: [item("in-1", "in", 200_000, "2026-12-19"), item("out-2", "out", 900_000, "2026-12-23"), item("out-3", "out", 400_000, "2026-12-30"), item("in-4", "in", 2_000_000, "2027-01-06")],
    });
    expect(f.buckets.slice(0, 5).map((b) => b.closingCents)).toEqual([1_200_000, 300_000, -100_000, 1_900_000, 1_900_000]);
    expect(f.lowest).toEqual({ key: "2026-12-28", label: "Week of 28 Dec", cents: -100_000 });
    expect(f.buckets.filter((b) => b.lowest).map((b) => b.key)).toEqual(["2026-12-28"]);
    expect(f.hasOpening).toBe(true);
  });

  it("takes the earliest week when the lowest balance repeats, and runs a net from zero with no opening balance", () => {
    const f = buildForecast({ today, items: [item("out", "out", 500, "2026-12-22")] });
    expect(f.hasOpening).toBe(false);
    expect(f.buckets[0].closingCents).toBe(0);
    expect(f.lowest).toMatchObject({ key: "2026-12-21", cents: -500 });
    const flat = buildForecast({ today, items: [] });
    expect(flat.lowest?.key).toBe("2026-12-14");
  });

  it("filters by project", () => {
    const f = buildForecast({ today, projectId: "p2", items: [item("a", "in", 100, "2026-12-22"), item("b", "in", 300, "2026-12-22", { projectId: "p2" })] });
    expect(f.totals.inCents).toBe(300);
  });

  it("buckets by month, with late items in the current month", () => {
    const f = buildForecast({ today, view: "months", items: [item("late", "in", 100, "2026-10-01"), item("jan", "out", 40, "2027-01-31"), item("feb", "out", 60, "2027-02-01")] });
    expect(f.buckets.map((b) => b.netCents)).toEqual([100, -40, -60, 0, 0, 0]);
  });

  it("moves the opening balance on by payments recorded after its date", () => {
    const opening = { cents: 500_000, date: "2026-12-10" };
    const moves = [
      { direction: "in" as const, date: "2026-12-10", amountCents: 999 },
      { direction: "in" as const, date: "2026-12-11", amountCents: 100_000 },
      { direction: "out" as const, date: "2026-12-19", amountCents: 30_000 },
      { direction: "out" as const, date: "2026-12-20", amountCents: 5 },
    ];
    expect(balanceToday(opening, moves, today)).toBe(570_000);
    expect(balanceToday(null, moves, today)).toBeNull();
  });

  it("forecasts an order from its bill once it has one", () => {
    const due = [{ requestId: "r1", kind: "deposit" }, { requestId: "r2", kind: "balance" }, { requestId: "r1", kind: "balance" }];
    expect(withoutBilledOrders(due, ["r1", null]).map((d) => d.requestId)).toEqual(["r2"]);
  });

  it("sums the next four weeks for the dashboard", () => {
    const f = buildForecast({ today, startCents: 100, items: [item("a", "in", 50, "2026-12-19"), item("b", "out", 500, "2026-12-29"), item("c", "in", 900, "2027-01-08"), item("later", "in", 10_000, "2027-02-01"), item("owed", "in", 70, "2026-12-01")] });
    const four = nextFourWeeks(f);
    expect(four).toMatchObject({ inCents: 1020, outCents: 500, netCents: 520, endCents: 620, lateInCents: 70, startCents: 100 });
    expect(four.lowest).toEqual({ label: "Week of 28 Dec", cents: -280 });
    expect(four.weeks).toHaveLength(4);
  });

  it("writes a spreadsheet with money out as a negative amount", () => {
    const f = buildForecast({ today, startCents: 0, items: [item("Bill, with a comma", "out", 12_345, "2026-12-22"), item("Unknown", "in", 100, null)] });
    const csv = forecastCsv(f, "Sample Studio");
    expect(csv.some((line) => line.includes('"Bill, with a comma"') && line.includes("-123.45"))).toBe(true);
    expect(csv.some((line) => line.startsWith("Undated,") && line.endsWith("No date yet"))).toBe(true);
    expect(csv.join("\n")).not.toMatch(/[–—]/);
  });
});

describe("overdue receivables", () => {
  it("expects an invoice not yet due on its due date", () => {
    expect(resolveReceivable({ dueDate: "2026-12-30" }, today)).toEqual({ date: "2026-12-30", overdue: false, counted: true, leftOut: null });
  });

  it("counts an overdue invoice as late until it is given an expected date", () => {
    const f = buildForecast({ today, items: [invoice("inv", 5000, "2026-11-20")] });
    expect(f.buckets[0].items[0]).toMatchObject({ id: "inv", late: true });
    const dated = buildForecast({ today, items: [invoice("inv", 5000, "2026-11-20", { date: "2027-01-05" })] });
    expect(dated.buckets[3].items[0]).toMatchObject({ id: "inv", late: false, date: "2027-01-05" });
    expect(dated.buckets[0].items).toHaveLength(0);
  });

  it("leaves out Unlikely always, and Unsure unless asked to count it", () => {
    const items = [invoice("likely", 100, "2026-11-20", { likelihood: "likely" }), invoice("unsure", 200, "2026-11-20", { likelihood: "unsure" }), invoice("unlikely", 400, "2026-11-20", { likelihood: "unlikely" })];
    const cautious = buildForecast({ today, items });
    expect(cautious.totals.inCents).toBe(100);
    expect(cautious.leftOut.map((i) => [i.id, i.reason])).toEqual([["unlikely", "Marked Unlikely"], ["unsure", "Marked Unsure"]]);
    const hopeful = buildForecast({ today, items, countUnsure: true });
    expect(hopeful.totals.inCents).toBe(300);
    expect(hopeful.leftOut.map((i) => i.id)).toEqual(["unlikely"]);
  });

  it("ignores a likelihood on an invoice that is not overdue", () => {
    const f = buildForecast({ today, items: [invoice("inv", 100, "2026-12-30", { likelihood: "unlikely" })] });
    expect(f.totals.inCents).toBe(100);
    expect(f.leftOut).toHaveLength(0);
  });
});

// ---------- Payment reminders ----------

const steps = defaultReminderSteps;
const open = (dueDate: string, extra: Partial<ReminderInvoice> = {}): ReminderInvoice => ({ id: "inv-1", status: "in_xero", xeroStatus: "AUTHORISED", dueDate, totalCents: 100_000, amountPaidCents: 0, clientEmail: "client@example.test", ...extra });
const decide = (day: string, inv: ReminderInvoice, records: ReminderRecord[] = [], extra: { hold?: "paused_invoice" | "paused_client" | "disputed" | null; lastPaymentOn?: string | null } = {}) => decideReminder({ invoice: inv, steps, records, hold: extra.hold ?? null, lastPaymentOn: extra.lastPaymentOn ?? null, day });
const sent = (stepKey: string, sentOn: string): ReminderRecord => ({ stepKey, status: "sent", sentOn });

describe("the reminder schedule", () => {
  // Due Thursday 14 January 2027.
  const inv = open("2027-01-14");

  it("sends nothing until three days before the due date", () => {
    expect(decide("2027-01-08", inv)).toEqual({ action: "none", reason: "Nothing is due yet" });
    expect(decide("2027-01-11", inv)).toMatchObject({ action: "send", sequence: 1, step: { key: "before_due" } });
  });

  it("walks through the steps as each day arrives", () => {
    expect(currentStep(steps, "2027-01-14", "2027-01-14")?.key).toBe("on_due");
    expect(currentStep(steps, "2027-01-14", "2027-01-21")?.key).toBe("overdue_7");
    expect(currentStep(steps, "2027-01-14", "2027-01-28")?.key).toBe("overdue_14");
    expect(currentStep(steps, "2027-01-14", "2027-02-13")?.key).toBe("final");
    expect(decide("2027-01-14", inv, [sent("before_due", "2027-01-11")])).toMatchObject({ action: "send", sequence: 2, step: { key: "on_due" } });
  });

  it("never sends on a weekend, and sends on the next working day", () => {
    // Due Saturday 16 January 2027: the due date step waits until Monday.
    const saturday = open("2027-01-16");
    expect(decide("2027-01-16", saturday, [sent("before_due", "2027-01-13")])).toMatchObject({ action: "wait", reason: "Weekend" });
    expect(decide("2027-01-17", saturday, [sent("before_due", "2027-01-13")])).toMatchObject({ action: "wait", reason: "Weekend" });
    expect(decide("2027-01-18", saturday, [sent("before_due", "2027-01-13")])).toMatchObject({ action: "send", step: { key: "on_due" } });
  });

  it("never sends on a Queensland public holiday", () => {
    expect(holidayName("2027-01-26")).toBe("Australia Day");
    expect(isBusinessDay("2027-01-26")).toBe(false);
    expect(isBusinessDay("2027-01-27")).toBe(true);
    // Good Friday through Easter Monday 2027, then Tuesday.
    const easter = open("2027-03-26");
    for (const day of ["2027-03-26", "2027-03-27", "2027-03-28", "2027-03-29"]) expect(decide(day, easter).action, day).toBe("wait");
    expect(decide("2027-03-26", easter)).toMatchObject({ reason: "Public holiday: Good Friday" });
    expect(decide("2027-03-30", easter)).toMatchObject({ action: "send", step: { key: "on_due" } });
    // Christmas 2026 and the Monday in lieu of Boxing Day.
    expect(decide("2026-12-25", open("2026-12-25")).action).toBe("wait");
    expect(decide("2026-12-28", open("2026-12-25")).action).toBe("wait");
    expect(decide("2026-12-29", open("2026-12-25")).action).toBe("send");
    expect(holidaysKnownUntil >= "2027-12-28").toBe(true);
  });

  it("never sends more than one reminder in three days", () => {
    // A step delayed by a weekend lands close to the next one.
    const records = [sent("before_due", "2027-01-13")];
    expect(decide("2027-01-14", inv, records)).toMatchObject({ action: "wait", reason: "A reminder went in the last 3 days" });
    expect(decide("2027-01-15", inv, records)).toMatchObject({ action: "wait" });
    expect(decide("2027-01-18", inv, records)).toMatchObject({ action: "send", step: { key: "on_due" } });
  });

  it("stays quiet for two days after a payment", () => {
    const part = open("2027-01-14", { status: "part_paid", amountPaidCents: 40_000 });
    expect(decide("2027-01-21", part, [], { lastPaymentOn: "2027-01-21" })).toMatchObject({ action: "wait", reason: "A payment was recorded in the last 2 days" });
    expect(decide("2027-01-21", part, [], { lastPaymentOn: "2027-01-19" }).action).toBe("wait");
    expect(decide("2027-01-21", part, [], { lastPaymentOn: "2027-01-18" }).action).toBe("send");
  });

  it("stops when the invoice is paid, voided, disputed or paused", () => {
    expect(decide("2027-01-21", open("2027-01-14", { status: "paid", amountPaidCents: 100_000 }))).toEqual({ action: "none", reason: "Paid" });
    expect(decide("2027-01-21", open("2027-01-14", { amountPaidCents: 100_000 }))).toMatchObject({ reason: "Paid" });
    expect(decide("2027-01-21", open("2027-01-14", { status: "voided" }))).toMatchObject({ reason: "Voided" });
    expect(decide("2027-01-21", open("2027-01-14", { status: "draft" })).action).toBe("none");
    expect(decide("2027-01-21", open("2027-01-14", { xeroStatus: "DRAFT" })).action).toBe("none");
    expect(decide("2027-01-21", inv, [], { hold: "disputed" })).toEqual({ action: "none", reason: "Disputed" });
    expect(decide("2027-01-21", inv, [], { hold: "paused_invoice" })).toMatchObject({ reason: "Paused for this invoice" });
    expect(decide("2027-01-21", inv, [], { hold: "paused_client" })).toMatchObject({ reason: "Paused for this client" });
    expect(decide("2027-01-21", open("2027-01-14", { clientEmail: null })).action).toBe("none");
  });

  it("passes over steps that were missed, so a client never gets a backlog", () => {
    // Reminders are switched on when the invoice is already 20 days overdue: only the 14 day step goes.
    expect(decide("2027-02-03", inv)).toMatchObject({ action: "send", sequence: 1, step: { key: "overdue_14" } });
    expect(decide("2027-02-08", inv, [sent("overdue_14", "2027-02-03")])).toEqual({ action: "none", reason: "Second Overdue Reminder is done" });
  });

  it("skips a step that is switched off or was skipped once", () => {
    const some = reminderStepsFrom([{ key: "on_due", enabled: false }]);
    expect(currentStep(some, "2027-01-14", "2027-01-14")?.key).toBe("before_due");
    expect(decide("2027-01-21", inv, [{ stepKey: "overdue_7", status: "skipped", sentOn: "2027-01-20" }]).action).toBe("none");
    expect(decide("2027-01-28", inv, [{ stepKey: "overdue_7", status: "skipped", sentOn: "2027-01-20" }])).toMatchObject({ action: "send", sequence: 1, step: { key: "overdue_14" } });
  });

  it("sends nothing after the final notice", () => {
    const records = [sent("final", "2027-02-15")];
    expect(decide("2027-03-30", inv, records)).toEqual({ action: "none", reason: "The final notice has gone" });
    expect(nextReminder({ invoice: inv, steps, records, hold: null, lastPaymentOn: null, today: "2027-03-30" })).toBeNull();
  });

  it("says what will be sent next and when", () => {
    const from = (day: string, records: ReminderRecord[] = []) => nextReminder({ invoice: inv, steps, records, hold: null, lastPaymentOn: null, today: day });
    expect(from("2027-01-04")).toMatchObject({ date: "2027-01-11", sequence: 1, step: { key: "before_due" }, waitingBecause: null });
    // The seven day step falls due on Thursday 21 January.
    expect(from("2027-01-15", [sent("before_due", "2027-01-11"), sent("on_due", "2027-01-14")])).toMatchObject({ date: "2027-01-21", sequence: 3, step: { key: "overdue_7" } });
    // Asked on a Saturday when a step is due: it goes on Monday, and says why it is waiting.
    expect(nextReminder({ invoice: open("2027-01-16"), steps, records: [], hold: null, lastPaymentOn: null, today: "2027-01-16" })).toMatchObject({ date: "2027-01-18", waitingBecause: "Weekend" });
    expect(nextReminder({ invoice: inv, steps, records: [], hold: "paused_client", lastPaymentOn: null, today: "2027-01-04" })).toBeNull();
  });

  it("is the same answer however many times it is asked", () => {
    const records = [sent("before_due", "2027-01-11")];
    const first = decide("2027-01-14", inv, records);
    expect(decide("2027-01-14", inv, records)).toEqual(first);
  });
});

describe("the idempotency key", () => {
  it("is one key per invoice per step, so a rerun finds the row already there", () => {
    expect(reminderKey("inv-1", "overdue_7")).toBe("inv-1:overdue_7");
    expect(reminderKey("inv-1", "overdue_7")).toBe(reminderKey("inv-1", "overdue_7"));
    expect(reminderKey("inv-1", "overdue_7")).not.toBe(reminderKey("inv-1", "overdue_14"));
    expect(reminderKey("inv-1", "overdue_7")).not.toBe(reminderKey("inv-2", "overdue_7"));
    expect(manualReminderKey("inv-1", "2027-03-01")).toBe("inv-1:manual:2027-03-01");
  });

  it("treats a reminder that is still going out as done, so a second run the same day sends nothing", () => {
    const inv = open("2027-01-14");
    expect(decide("2027-01-21", inv, [{ stepKey: "overdue_7", status: "sending", sentOn: "2027-01-21" }]).action).toBe("none");
    expect(decide("2027-01-21", inv, [sent("overdue_7", "2027-01-21")]).action).toBe("none");
    // One that failed is tried again.
    expect(decide("2027-01-21", inv, [{ stepKey: "overdue_7", status: "failed", sentOn: "2027-01-21" }]).action).toBe("send");
  });
});

describe("merge fields", () => {
  const values = mergeValues({ clientName: "Jordan Sample", invoiceNumber: "INV-0042", invoiceTitle: "Deposit: Sample Project", owingCents: 123_450, dueDate: "2027-01-14", today: "2027-01-26", payLink: "https://app.example.test/portal", studioName: "Sample Studio" });

  it("fills every field", () => {
    expect(values).toEqual({ "client.firstName": "Jordan", "invoice.number": "INV-0042", "invoice.amount": "$1,234.50", "invoice.dueDate": "14 Jan 2027", "days.overdue": "12", "pay.link": "https://app.example.test/portal", "studio.name": "Sample Studio" });
    expect(renderTemplate("Hi {client.firstName}, {invoice.number} for {invoice.amount} was due {invoice.dueDate}, {days.overdue} days ago. Pay at {pay.link}. {studio.name}", values)).toBe("Hi Jordan, INV-0042 for $1,234.50 was due 14 Jan 2027, 12 days ago. Pay at https://app.example.test/portal. Sample Studio");
  });

  it("leaves anything unknown as typed and points it out", () => {
    expect(renderTemplate("Hello {client.name}", values)).toBe("Hello {client.name}");
    expect(unknownMergeFields("Hello {client.name} and {invoice.number} and {pay.link}")).toEqual(["client.name"]);
    expect(unknownMergeFields(steps.map((s) => s.subject + s.body).join(" "))).toEqual([]);
  });

  it("never shows a negative number of days, and falls back when details are missing", () => {
    expect(mergeValues({ clientName: null, invoiceNumber: null, invoiceTitle: "Deposit", owingCents: 100, dueDate: "2027-01-14", today: "2027-01-10", payLink: null, studioName: "Sample Studio" })).toMatchObject({ "client.firstName": "there", "invoice.number": "Deposit", "days.overdue": "0", "pay.link": "" });
    expect(firstNameOf("Sam and Alex Sample")).toBe("Sam and Alex");
    expect(firstNameOf("  Robin   Example ")).toBe("Robin");
  });

  it("builds the whole reminder with the summary and the ways to pay", () => {
    const email = composeReminder({ step: steps[2], values, invoice: { title: "Deposit: Sample Project", number: "INV-0042", totalCents: 200_000, amountPaidCents: 76_550, dueDate: "2027-01-14" }, projectName: "Sample Project", payLink: "https://app.example.test/portal", onlineUrl: "https://invoices.example.test/abc", bankDetails: "Sample Studio Pty Ltd\nBSB 000 000\nAccount 0000 0000" });
    expect(email.subject).toBe("Invoice INV-0042 Is Now Overdue");
    expect(email.text).toContain("Amount Owing: $1,234.50");
    expect(email.text).toContain("Paid So Far: $765.50");
    expect(email.text).toContain("Pay by card: https://app.example.test/portal");
    expect(email.text).toContain("View the invoice online: https://invoices.example.test/abc");
    expect(email.text).toContain("Pay by bank transfer:\nSample Studio Pty Ltd");
    expect(email.text).not.toMatch(/[{}]/);
    const plain = composeReminder({ step: steps[0], values, invoice: { title: "Deposit", number: null, totalCents: 100, amountPaidCents: 0, dueDate: "2027-01-14" }, projectName: "Sample Project", payLink: null, onlineUrl: null, bankDetails: " " });
    expect(plain.text).not.toContain("Pay by card");
    expect(plain.bankDetails).toBeNull();
  });

  it("writes the timeline line for the Money page", () => {
    expect(timelineText({ status: "sent", sequence: 2, stepKey: "overdue_7", sentOn: "2027-01-12" })).toBe("Reminder 2 Sent 12 Jan");
    expect(timelineText({ status: "sent", sequence: 5, stepKey: "final", sentOn: "2027-02-15" })).toBe("Reminder 5 Sent 15 Feb, Final Notice");
    expect(timelineText({ status: "skipped", sequence: null, stepKey: "overdue_14", sentOn: "2027-01-28" })).toBe("Second Overdue Reminder Skipped 28 Jan");
    // Held back by the email rules reads differently from a step someone chose to skip.
    expect(timelineText({ status: "skipped", sequence: 3, stepKey: "overdue_14", sentOn: "2027-01-28", error: "Not Sent, Unsubscribed" })).toBe("Second Overdue Reminder Not Sent, Unsubscribed 28 Jan");
    expect(timelineText({ status: "skipped", sequence: 3, stepKey: "overdue_14", sentOn: "2027-01-28", error: "Not Sent, Address Bounced" })).toBe("Second Overdue Reminder Not Sent, Address Bounced 28 Jan");
    expect(timelineText({ status: "skipped", sequence: null, stepKey: "overdue_14", sentOn: "2027-01-28", error: null })).toBe("Second Overdue Reminder Skipped 28 Jan");
  });

  it("keeps the saved wording and falls back to the defaults", () => {
    const merged = reminderStepsFrom([{ key: "final", enabled: false, subject: "Last Call {invoice.number}", body: "  " }]);
    expect(merged).toHaveLength(5);
    expect(merged[4]).toMatchObject({ enabled: false, subject: "Last Call {invoice.number}", body: steps[4].body, offsetDays: 30 });
    expect(reminderStepsFrom(null)).toEqual(steps);
  });
});

// ---------- Margin guardrails ----------

const line = (id: string, sell: number, cost: number | null): MarginLine => ({ id, label: id, quantity: 1, sellExGstCents: sell, costExGstCents: cost });

describe("margin guardrails", () => {
  const target = { targetBps: 2500, warnBelowBps: null, blockBelowBps: null };

  it("works out the margin as a share of the client's price", () => {
    const a = assessMargin([line("sofa", 100_000, 70_000), line("rug", 50_000, 35_000)], target);
    expect(a).toMatchObject({ marginBps: 3000, sellExGstCents: 150_000, costExGstCents: 105_000, marginExGstCents: 45_000, pricedCount: 2, unknownCount: 0, level: "ok", health: "above_target" });
  });

  it("leaves lines with no trade cost out of the figure, and counts them", () => {
    const a = assessMargin([line("sofa", 100_000, 80_000), line("art", 900_000, null), line("lamp", 20_000, null)], target);
    expect(a.marginBps).toBe(2000);
    expect(a.sellExGstCents).toBe(100_000);
    expect(a).toMatchObject({ pricedCount: 1, unknownCount: 2, level: "warn" });
    expect(a.lines.map((l) => [l.id, l.costUnknown])).toEqual([["sofa", false], ["art", true], ["lamp", true]]);
  });

  it("has nothing to warn about when no line has a known cost", () => {
    expect(assessMargin([line("art", 900_000, null)], target)).toMatchObject({ marginBps: null, level: "ok", health: "unknown", unknownCount: 1 });
    expect(assessMargin([], target)).toMatchObject({ marginBps: null, level: "ok" });
  });

  it("lists the lines that pull the margin down, lowest first", () => {
    const a = assessMargin([line("good", 100_000, 50_000), line("loss", 100_000, 120_000), line("thin", 100_000, 95_000), line("free", 0, 5_000)], target);
    expect(a.lines.map((l) => l.id)).toEqual(["free", "loss", "thin", "good"]);
    expect(a.lines[1].marginBps).toBe(-2000);
  });

  it("warns below the project's target by default, and never blocks", () => {
    expect(assessMargin([line("a", 10_000, 7_500)], target).level).toBe("ok");
    expect(assessMargin([line("a", 10_000, 7_501)], target).level).toBe("warn");
    expect(assessMargin([line("a", 10_000, 20_000)], target)).toMatchObject({ level: "warn", health: "below_target" });
  });

  it("uses the studio's warn and block figures when they are set", () => {
    const studio = { targetBps: 2500, warnBelowBps: 2000, blockBelowBps: 1000 };
    expect(assessMargin([line("a", 10_000, 7_800)], studio)).toMatchObject({ marginBps: 2200, level: "ok", health: "below_target" });
    expect(assessMargin([line("a", 10_000, 8_000)], studio)).toMatchObject({ level: "ok" });
    expect(assessMargin([line("a", 10_000, 8_500)], studio)).toMatchObject({ level: "warn", health: "below_target", warnBelowBps: 2000 });
    expect(assessMargin([line("a", 10_000, 9_000)], studio)).toMatchObject({ marginBps: 1000, level: "warn" });
    expect(assessMargin([line("a", 10_000, 9_100)], studio)).toMatchObject({ level: "block", health: "below_minimum" });
    // With a warn figure and no block, the warn figure is the minimum on the health label.
    expect(assessMargin([line("a", 10_000, 8_500)], { targetBps: 2500, warnBelowBps: 2000, blockBelowBps: null })).toMatchObject({ level: "warn", health: "below_minimum" });
  });

  it("lets anyone continue past a warning, and only a studio admin past a block", () => {
    expect(canContinuePast("warn", false)).toBe(true);
    expect(canContinuePast("block", false)).toBe(false);
    expect(canContinuePast("block", true)).toBe(true);
    expect(canContinuePast("ok", false)).toBe(true);
  });

  it("reads saved settings, ignoring anything out of range", () => {
    expect(marginSettingsFrom(null)).toEqual({ warnBelowBps: null, blockBelowBps: null, saved: false });
    expect(marginSettingsFrom({ warnBelowBps: 2000, blockBelowBps: 1000 })).toEqual({ warnBelowBps: 2000, blockBelowBps: 1000, saved: true });
    expect(marginSettingsFrom({ warnBelowBps: 0, blockBelowBps: 12_000 })).toMatchObject({ warnBelowBps: null, blockBelowBps: null });
    expect(marginSettingsFrom({ warnBelowBps: 1500, blockBelowBps: 2000 })).toMatchObject({ warnBelowBps: 1500, blockBelowBps: 1500 });
  });

  it("turns the selected items into lines, before GST, with changes not yet saved", () => {
    const option = (selected: boolean, sellCents: number | null, costCents: number | null) => ({ selected, productName: "Product", figures: { sellCents, costCents } });
    const schedule = {
      rooms: [
        {
          name: "Lounge",
          slots: [
            { id: "sofa", name: "Sofa", quantity: 2, options: [option(true, 110_000, 77_000), option(false, 1, 1)] },
            { id: "art", name: "Art", quantity: 1, options: [option(true, 55_000, null)] },
            { id: "unpriced", name: "Vase", quantity: 1, options: [option(true, null, 1000)] },
            { id: "empty", name: "Lamp", quantity: 1, options: [option(false, 100, 50)] },
          ],
        },
      ],
    };
    expect(scheduleMarginLines(schedule)).toEqual([
      { id: "sofa", label: "Lounge: Sofa, Product", quantity: 2, sellExGstCents: 200_000, costExGstCents: 140_000 },
      { id: "art", label: "Lounge: Art, Product", quantity: 1, sellExGstCents: 50_000, costExGstCents: null },
    ]);
    const changed = scheduleMarginLines(schedule, { removeSlotIds: ["art"], addLines: [{ id: "new", label: "Chair", quantity: 1, sellCents: 22_000, costCents: 11_000 }], overrideSlot: { slotId: "sofa", sellCents: 88_000, policy: { policy: "retail", adjustBps: 0 } } });
    expect(changed).toEqual([
      { id: "sofa", label: "Lounge: Sofa, Product", quantity: 2, sellExGstCents: 160_000, costExGstCents: 140_000 },
      { id: "new", label: "Chair", quantity: 1, sellExGstCents: 20_000, costExGstCents: 10_000 },
    ]);
    expect(assessMargin(changed, target)).toMatchObject({ marginBps: 1667, level: "warn" });
  });
});

describe("form rules shared with the server", () => {
  it("takes an opening balance that may be overdrawn, with its date", () => {
    expect(parseBalance("25,000")).toBe(2_500_000);
    expect(parseBalance("-1200.50")).toBe(-120_050);
    expect(parseBalance("twelve")).toBeNull();
    expect(openingBalanceSchema.safeParse({ balance: "25000", date: "2026-12-18" }).success).toBe(true);
    expect(openingBalanceSchema.safeParse({ balance: "", date: "" }).success).toBe(true);
    expect(openingBalanceSchema.safeParse({ balance: "25000", date: "" }).success).toBe(false);
    expect(openingBalanceSchema.safeParse({ balance: "25000", date: "2026-02-30" }).success).toBe(false);
  });

  it("checks the likelihood and expected date", () => {
    expect(expectationSchema.safeParse({ expectedDate: "", likelihood: "unsure" }).success).toBe(true);
    expect(expectationSchema.safeParse({ expectedDate: "soon", likelihood: "likely" }).success).toBe(false);
    expect(expectationSchema.safeParse({ expectedDate: "", likelihood: "maybe" }).success).toBe(false);
  });

  it("keeps Block Below at or under Warn Below", () => {
    expect(marginSettingsSchema.safeParse({ warnBelow: "", blockBelow: "" }).success).toBe(true);
    expect(marginSettingsSchema.safeParse({ warnBelow: "20", blockBelow: "12.5" }).success).toBe(true);
    expect(marginSettingsSchema.safeParse({ warnBelow: "20", blockBelow: "25" }).success).toBe(false);
    expect(marginSettingsSchema.safeParse({ warnBelow: "120", blockBelow: "" }).success).toBe(false);
    expect(marginAckSchema.safeParse({ reason: "ok" }).success).toBe(false);
    expect(marginAckSchema.safeParse({ reason: "Agreed with the client as a package price" }).success).toBe(true);
  });

  it("checks reminder wording for merge fields that do not exist", () => {
    const input = { enabled: true, steps: defaultReminderSteps.map((s) => ({ key: s.key, enabled: s.enabled, subject: s.subject, body: s.body })), copyTo: "accounts@example.test, studio@example.test", bankDetails: "" };
    expect(reminderSettingsSchema.safeParse(input).success).toBe(true);
    expect(reminderSettingsSchema.safeParse({ ...input, steps: input.steps.map((s, i) => (i === 0 ? { ...s, body: "Hi {client.name}" } : s)) }).success).toBe(false);
    expect(reminderSettingsSchema.safeParse({ ...input, copyTo: "not an email" }).success).toBe(false);
    expect(reminderSettingsSchema.safeParse({ ...input, steps: input.steps.slice(1) }).success).toBe(false);
    expect(splitEmails("A@Example.test; b@example.test")).toEqual(["a@example.test", "b@example.test"]);
  });
});

describe("one way of writing money and change", () => {
  it("writes whole dollars in summaries and cents in tables, with a minus sign for negatives", () => {
    expect(wholeDollars(1_234_560)).toBe("$12,346");
    expect(wholeDollars(-25_000)).toBe("-$250");
    expect(wholeDollars(0)).toBe("$0");
    expect(dollarsAndCents(1_234_560)).toBe("$12,345.60");
    expect(dollarsAndCents(110_000)).toBe("$1,100.00");
    expect(dollarsAndCents(-5)).toBe("-$0.05");
    for (const text of [wholeDollars(-1), dollarsAndCents(-123_456)]) expect(text).not.toMatch(/[()]/);
  });

  it("keeps a whole dollar change whole after rounding, so figures still add up on screen", () => {
    const parse = (text: string) => Number(text.replace(/[^0-9-]/g, ""));
    for (const base of [0, 49, 50, 12_345, 99_999]) expect(parse(wholeDollars(base + 100_000)) - parse(wholeDollars(base))).toBe(1000);
  });

  it("finds the period of the same length just before", () => {
    expect(periodBefore({ from: "2026-12-01", to: "2026-12-31" })).toEqual({ from: "2026-10-31", to: "2026-11-30" });
    expect(periodBefore({ from: "2026-07-01", to: "2027-06-30" })).toEqual({ from: "2025-07-01", to: "2026-06-30" });
    expect(periodBefore({ from: "2026-12-19", to: "2026-12-19" })).toEqual({ from: "2026-12-18", to: "2026-12-18" });
  });

  it("describes a change against the period before", () => {
    expect(changeFrom(1200, 1000)).toEqual({ text: "Up 20% on the period before", direction: "up" });
    expect(changeFrom(950, 1000)).toEqual({ text: "Down 5% on the period before", direction: "down" });
    expect(changeFrom(1004, 1000)).toEqual({ text: "Up 0.4% on the period before", direction: "up" });
    expect(changeFrom(1000, 1000).direction).toBe("flat");
    expect(changeFrom(0, 0).direction).toBe("flat");
    expect(changeFrom(500, 0).direction).toBe("none");
    expect(changeFrom(5_000_000, 100).text).toBe("Up over 1,000% on the period before");
  });
});

describe("the margin a catalogue card is judged against", () => {
  it("is the studio's warn below figure when one is set", () => {
    expect(catalogueMarginTargetBps(marginSettingsFrom({ warnBelowBps: 3000, blockBelowBps: 1500 }))).toBe(3000);
    expect(catalogueMarginTargetBps({ warnBelowBps: 1850 })).toBe(1850);
  });

  it("falls back to 25% when the studio has set none, or the figure cannot be used", () => {
    expect(DEFAULT_MARGIN_TARGET_BPS).toBe(2500);
    expect(catalogueMarginTargetBps(null)).toBe(2500);
    expect(catalogueMarginTargetBps(marginSettingsFrom(null))).toBe(2500);
    expect(catalogueMarginTargetBps(marginSettingsFrom({ warnBelowBps: null, blockBelowBps: 1000 }))).toBe(2500);
    for (const bad of [0, -5, 10_000, 12.5]) expect(catalogueMarginTargetBps({ warnBelowBps: bad }), String(bad)).toBe(2500);
  });
});

// The schedule rework added an item spread over several rooms and an item built from components. The margin check
// reads the same figures the schedule does, so it must count every unit once and include what the components cost.
describe("margin lines with rooms and components", () => {
  const figuresFor = (extraCostCents: number) => optionFigures({ retailCents: 110_000, tradeCents: 66_000, brand: null, category: null, supplierDiscountBps: 0, rules: [], extraCostCents });
  const schedule = (quantity: number, extraCostCents: number) => ({ rooms: [{ name: "Dining", slots: [{ id: "chairs", name: "Chair", quantity, options: [{ selected: true, productName: "Oak Chair", figures: figuresFor(extraCostCents) }] }] }] });

  it("counts the total across every room the item is in, once", () => {
    // Ten chairs: six in the dining room and four in the kitchen. The slot carries the total of ten.
    const [line] = scheduleMarginLines(schedule(10, 0));
    expect(line).toMatchObject({ id: "chairs", quantity: 10, sellExGstCents: 1_000_000, costExGstCents: 600_000 });
    expect(scheduleMarginLines(schedule(10, 0))).toHaveLength(1);
  });

  it("includes what components and making add to the cost of each one", () => {
    // Fabric and making add $110 including GST to each chair, so the margin on each falls by $100 before GST.
    const plain = assessMargin(scheduleMarginLines(schedule(10, 0)), { targetBps: 2500, warnBelowBps: null, blockBelowBps: null });
    const built = assessMargin(scheduleMarginLines(schedule(10, 11_000)), { targetBps: 2500, warnBelowBps: null, blockBelowBps: null });
    expect(scheduleMarginLines(schedule(10, 11_000))[0].costExGstCents).toBe(700_000);
    expect(plain.marginBps).toBe(4000);
    expect(built.marginBps).toBe(3000);
  });
});
