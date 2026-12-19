import { describe, expect, it } from "vitest";
import { buildEntries, byDay, daysLate, entryAccent, entryTypes, filterEntries, isLate, monthGrid, monthLabel, monthRange, shiftMonthKey, timeText, windowText, type EventRow, type LineRow } from "@/lib/deliveries/calendar";
import { foldLine, icsCalendar } from "@/lib/deliveries/ics";
import { clientArrivals } from "@/lib/deliveries/portal";
import { claimDraft, claimHolds, clientBalance, deliveryOnHold, finalInvoicePrompt, lineProgress, nextLineStatus, rollUp, rollUpText } from "@/lib/deliveries/receiving";
import { allPaymentsDue, balanceDueOn, bucketPayments, clientShareCheck, defaultDeliverySettings, defaultTerms, deliverySettingsFrom, depositPosition, depositRequired, endOfWeek, paymentsDueBetween, paymentsFor, sellValue, sumPayments, type DepositTerms, type OrderForPayments } from "@/lib/orders/deposits";
import { calendarSoft } from "@/lib/ui/accents";
import { depositSchema, eventSchema, lineDatesSchema, receiptSchema } from "@/lib/validation/deliveries";

const today = "2027-03-10"; // a Wednesday

describe("late detection", () => {
  it("is late once the supplier's date has passed and the goods are not in", () => {
    expect(isLate("2027-03-09", false, today)).toBe(true);
    expect(isLate("2027-03-10", false, today)).toBe(false);
    expect(isLate("2027-03-11", false, today)).toBe(false);
  });
  it("is never late when delivered or when there is no date", () => {
    expect(isLate("2027-03-01", true, today)).toBe(false);
    expect(isLate(null, false, today)).toBe(false);
  });
  it("counts the days", () => {
    expect(daysLate("2027-03-09", today)).toBe(1);
    expect(daysLate("2027-02-24", today)).toBe(14);
    expect(daysLate("2027-03-12", today)).toBe(0);
  });
});

describe("receiving roll ups", () => {
  const line = { quantity: 4, status: "ordered" };
  const good = (quantity: number) => ({ quantity, condition: "good" });

  it("waits until something arrives", () => {
    expect(lineProgress(line, [], [])).toMatchObject({ receivedQty: 0, outstandingQty: 4, held: false, state: "awaiting" });
  });
  it("tracks a part delivery, then the rest", () => {
    expect(lineProgress(line, [good(1)], [])).toMatchObject({ receivedQty: 1, outstandingQty: 3, state: "part" });
    expect(lineProgress(line, [good(1), good(3)], [])).toMatchObject({ receivedQty: 4, outstandingQty: 0, state: "received" });
  });
  it("never counts more than was ordered", () => {
    expect(lineProgress(line, [good(3), good(3)], []).receivedQty).toBe(4);
  });
  it("does not count damaged or wrong goods as received", () => {
    const p = lineProgress(line, [good(3), { quantity: 1, condition: "damaged" }], [{ quantity: 1, status: "open" }]);
    expect(p).toMatchObject({ receivedQty: 3, outstandingQty: 1, held: true, state: "claim" });
  });
  it("holds a line with an open claim even when every unit is in", () => {
    const p = lineProgress(line, [good(4)], [{ quantity: 1, status: "replacement_coming" }]);
    expect(p.held).toBe(true);
    expect(p.state).toBe("claim");
    expect(nextLineStatus("delivered", p)).toBe("ordered");
  });
  it("releases the line once the replacement is in and the claim is closed", () => {
    const p = lineProgress(line, [good(3), { quantity: 1, condition: "damaged" }, good(1)], [{ quantity: 1, status: "closed" }]);
    expect(p).toMatchObject({ receivedQty: 4, outstandingQty: 0, held: false, state: "received" });
    expect(nextLineStatus("ordered", p)).toBe("delivered");
  });
  it("writes off what the supplier credited", () => {
    const p = lineProgress(line, [good(3), { quantity: 1, condition: "wrong_item" }], [{ quantity: 1, status: "credited" }]);
    expect(p).toMatchObject({ receivedQty: 3, creditedQty: 1, outstandingQty: 0, state: "received" });
    expect(lineProgress({ quantity: 1, status: "ordered" }, [{ quantity: 1, condition: "damaged" }], [{ quantity: 1, status: "credited" }]).state).toBe("credited");
  });
  it("treats a line marked Delivered by hand as received", () => {
    expect(lineProgress({ quantity: 2, status: "delivered" }, [], [])).toMatchObject({ receivedQty: 2, state: "received" });
  });
  it("knows which claim statuses hold a line", () => {
    expect(["open", "supplier_contacted", "replacement_coming", "credited", "closed"].map(claimHolds)).toEqual([true, true, true, false, false]);
  });
  it("only moves a line between Ordered and Delivered", () => {
    const part = lineProgress(line, [good(1)], []);
    expect(nextLineStatus("backordered", part)).toBe("backordered");
    expect(nextLineStatus("delivered", part)).toBe("ordered");
  });

  it("rolls lines up to an order or a project", () => {
    const lines = [lineProgress(line, [good(4)], []), lineProgress(line, [good(1)], []), lineProgress(line, [], []), lineProgress(line, [good(4)], [{ quantity: 1, status: "open" }])];
    const r = rollUp(lines);
    expect(r).toEqual({ total: 4, received: 1, held: 1, complete: false });
    expect(rollUpText(r)).toBe("1 of 4 items received");
  });
  it("is complete when every line is in, leaving out lines credited in full", () => {
    const credited = lineProgress({ quantity: 1, status: "ordered" }, [{ quantity: 1, condition: "damaged" }], [{ quantity: 1, status: "credited" }]);
    const r = rollUp([lineProgress(line, [good(4)], []), credited]);
    expect(r).toEqual({ total: 1, received: 1, held: 0, complete: true });
    expect(rollUpText(r)).toBe("1 of 1 item received");
    expect(rollUpText(rollUp([]))).toBe("Nothing on order yet");
    expect(rollUp([]).complete).toBe(false);
  });
  it("prompts for the final invoice only when everything is in and there is none yet", () => {
    const done = rollUp([lineProgress(line, [good(4)], [])]);
    expect(finalInvoicePrompt(done, false)).toBe(true);
    expect(finalInvoicePrompt(done, true)).toBe(false);
    expect(finalInvoicePrompt(rollUp([lineProgress(line, [good(1)], [])]), false)).toBe(false);
  });
});

describe("balance hold", () => {
  it("works out what the client still owes against what was agreed", () => {
    const b = clientBalance({ plannedSellCents: 2_000_000, invoices: [{ status: "paid", totalCents: 1_000_000, amountPaidCents: 1_000_000 }, { status: "draft", totalCents: 1_000_000, amountPaidCents: 0 }, { status: "voided", totalCents: 500_000, amountPaidCents: 0 }] });
    expect(b).toEqual({ agreedCents: 2_000_000, invoicedCents: 1_000_000, receivedCents: 1_000_000, owingCents: 1_000_000 });
  });
  it("uses what was invoiced when that is more than planned", () => {
    expect(clientBalance({ plannedSellCents: 100_000, invoices: [{ status: "part_paid", totalCents: 150_000, amountPaidCents: 50_000 }] }).owingCents).toBe(100_000);
  });
  it("warns only when a delivery is booked and money is owing", () => {
    expect(deliveryOnHold(1, 1)).toBe(true);
    expect(deliveryOnHold(0, 2)).toBe(false);
    expect(deliveryOnHold(500, 0)).toBe(false);
  });
});

describe("claim email draft", () => {
  const base = { studioName: "Studio Anju", supplierName: "Maker and Co", contactName: "Jordan Lee", poNumber: "PO-2027-0003", productName: "Alba Sofa", sku: "AL-3", quantity: 1, receivedOnText: "9 Mar 2027", description: "Torn fabric on the left arm.", senderName: "Dana", photoCount: 2 };
  it("names the order and the item, and says what was found", () => {
    const d = claimDraft({ ...base, kind: "damaged" });
    expect(d.subject).toBe("Damaged on Arrival: Alba Sofa, Purchase Order PO-2027-0003 (Studio Anju)");
    expect(d.body).toContain("Hi Jordan,");
    expect(d.body).toContain("Alba Sofa (code AL-3), quantity 1");
    expect(d.body).toContain("Torn fabric on the left arm. 2 photos are attached.");
    expect(d.body).toContain("arrange a replacement");
  });
  it("words each kind of problem", () => {
    expect(claimDraft({ ...base, kind: "wrong_item", photoCount: 1 }).body).toContain("is not what we ordered");
    expect(claimDraft({ ...base, kind: "wrong_item", photoCount: 1 }).body).toContain("A photo is attached.");
    expect(claimDraft({ ...base, kind: "missing_parts", photoCount: 0, contactName: null }).body).toContain("Hi Maker and Co team,");
    expect(claimDraft({ ...base, kind: "missing_parts", photoCount: 0 }).subject).toContain("Missing Parts");
  });
  it("uses no dashes and no prices", () => {
    for (const kind of ["damaged", "wrong_item", "missing_parts"]) {
      const d = claimDraft({ ...base, kind });
      expect(/[–—$]/.test(`${d.subject} ${d.body}`)).toBe(false);
    }
  });
});

describe("supplier deposit maths", () => {
  const terms = (over: Partial<DepositTerms> = {}): DepositTerms => ({ ...defaultTerms(defaultDeliverySettings, true), ...over });

  it("defaults to half on custom orders and nothing otherwise", () => {
    expect(defaultTerms(defaultDeliverySettings, true).depositBps).toBe(5000);
    expect(defaultTerms(defaultDeliverySettings).depositBps).toBe(0);
    expect(deliverySettingsFrom(null)).toEqual(defaultDeliverySettings);
    expect(deliverySettingsFrom({ customDepositBps: 3000, standardDepositBps: 20_000, clientShareBps: 4000 })).toEqual({ customDepositBps: 3000, standardDepositBps: 0, clientShareBps: 4000 });
  });
  it("works the deposit out as a percentage or an amount, never more than the order", () => {
    expect(depositRequired(396_000, terms())).toBe(198_000);
    expect(depositRequired(100_001, terms({ depositBps: 3333 }))).toBe(33_330);
    expect(depositRequired(396_000, terms({ depositKind: "amount", depositAmountCents: 100_000 }))).toBe(100_000);
    expect(depositRequired(50_000, terms({ depositKind: "amount", depositAmountCents: 100_000 }))).toBe(50_000);
  });
  it("moves through Deposit Due, Deposit Paid, Balance Due and Paid in Full", () => {
    const at = (t: DepositTerms, balanceDue: string | null = "2027-04-01", billPaidCents = 0) => depositPosition({ totalCents: 396_000, terms: t, billPaidCents, balanceDue, today });
    expect(at(terms())).toMatchObject({ requiredCents: 198_000, paidCents: 0, depositOwingCents: 198_000, balanceOwingCents: 198_000, state: "deposit_due" });
    expect(at(terms({ depositPaidCents: 100_000 }))).toMatchObject({ depositOwingCents: 98_000, state: "deposit_due" });
    expect(at(terms({ depositPaidCents: 198_000 }))).toMatchObject({ depositOwingCents: 0, balanceOwingCents: 198_000, state: "deposit_paid" });
    expect(at(terms({ depositPaidCents: 198_000 }), null).state).toBe("deposit_paid");
    expect(at(terms({ depositPaidCents: 198_000 }), "2027-03-10").state).toBe("balance_due");
    expect(at(terms({ depositPaidCents: 198_000, balancePaidCents: 100_000 }), "2027-03-01")).toMatchObject({ paidCents: 298_000, balanceOwingCents: 98_000, state: "balance_due" });
    expect(at(terms({ depositPaidCents: 198_000, balancePaidCents: 198_000 }))).toMatchObject({ paidCents: 396_000, balanceOwingCents: 0, state: "paid_in_full" });
  });
  it("is Balance Due straight away when the supplier asks for no deposit", () => {
    expect(depositPosition({ totalCents: 50_000, terms: defaultTerms(defaultDeliverySettings), balanceDue: null, today })).toMatchObject({ requiredCents: 0, balanceOwingCents: 50_000, state: "balance_due" });
  });
  it("counts a payment recorded on the order's bill in Xero", () => {
    expect(depositPosition({ totalCents: 396_000, terms: terms(), billPaidCents: 396_000, balanceDue: null, today }).state).toBe("paid_in_full");
    expect(depositPosition({ totalCents: 396_000, terms: terms(), billPaidCents: 198_000, balanceDue: "2027-05-01", today }).state).toBe("deposit_paid");
  });
  it("finds when the balance falls due", () => {
    const dates = { ship: ["2027-04-10", null, "2027-04-02"], delivery: ["2027-04-20", "2027-04-25", undefined] };
    expect(balanceDueOn({ balanceDueWhen: "before_dispatch", balanceDueDate: null }, dates)).toBe("2027-04-02");
    expect(balanceDueOn({ balanceDueWhen: "on_delivery", balanceDueDate: null }, dates)).toBe("2027-04-25");
    expect(balanceDueOn({ balanceDueWhen: "on_delivery", balanceDueDate: "2027-03-30" }, dates)).toBe("2027-03-30");
    expect(balanceDueOn({ balanceDueWhen: "before_dispatch", balanceDueDate: null }, { ship: [], delivery: ["2027-04-20"] })).toBe("2027-04-20");
    expect(balanceDueOn({ balanceDueWhen: "before_dispatch", balanceDueDate: null }, { ship: [], delivery: [] })).toBeNull();
  });
});

describe("supplier payments due", () => {
  const order = (over: Partial<OrderForPayments>): OrderForPayments => ({ requestId: "r1", projectId: "p1", projectName: "Terrace House", supplierId: "s1", supplierName: "Maker and Co", poNumber: "PO-2027-0001", totalCents: 400_000, terms: defaultTerms(defaultDeliverySettings, true), billPaidCents: 0, orderedOn: "2027-03-08", balanceDue: "2027-03-19", ...over });

  it("lists the unpaid deposit and the unpaid balance", () => {
    expect(paymentsFor(order({}), today).map((p) => [p.kind, p.amountCents, p.dueDate])).toEqual([
      ["deposit", 200_000, "2027-03-08"],
      ["balance", 200_000, "2027-03-19"],
    ]);
  });
  it("leaves out what has been paid", () => {
    const paidDeposit = { ...defaultTerms(defaultDeliverySettings, true), depositPaidCents: 200_000 };
    expect(paymentsFor(order({ terms: paidDeposit }), today).map((p) => [p.kind, p.amountCents])).toEqual([["balance", 200_000]]);
    expect(paymentsFor(order({ terms: { ...paidDeposit, balancePaidCents: 200_000 } }), today)).toEqual([]);
    expect(paymentsFor(order({ billPaidCents: 400_000 }), today)).toEqual([]);
  });
  it("picks payments in a date range, leaving out undated balances", () => {
    const all = allPaymentsDue([order({}), order({ requestId: "r2", supplierName: "Atelier", orderedOn: "2027-03-20", balanceDue: null })], today);
    expect(all.map((p) => p.dueDate)).toEqual(["2027-03-08", "2027-03-19", "2027-03-20", null]);
    expect(paymentsDueBetween(all, "2027-03-15", "2027-03-21").map((p) => [p.requestId, p.kind])).toEqual([["r1", "balance"], ["r2", "deposit"]]);
    expect(sumPayments(paymentsDueBetween(all, "2027-03-01", "2027-03-31"))).toBe(600_000);
  });
  it("splits into overdue, this week, next week and later", () => {
    expect(endOfWeek(today)).toBe("2027-03-14");
    expect(endOfWeek("2027-03-14")).toBe("2027-03-14");
    const all = allPaymentsDue([order({}), order({ requestId: "r2", orderedOn: "2027-03-12", balanceDue: "2027-04-30" }), order({ requestId: "r3", orderedOn: "2027-03-10", balanceDue: null })], today);
    const b = bucketPayments(all, today);
    expect(b.overdue.map((p) => `${p.requestId}:${p.kind}`)).toEqual(["r1:deposit"]);
    expect(b.thisWeek.map((p) => `${p.requestId}:${p.kind}`)).toEqual(["r3:deposit", "r2:deposit"]);
    expect(b.nextWeek.map((p) => `${p.requestId}:${p.kind}`)).toEqual(["r1:balance"]);
    expect(b.later.map((p) => `${p.requestId}:${p.kind}`)).toEqual(["r2:balance"]);
    expect(b.undated.map((p) => `${p.requestId}:${p.kind}`)).toEqual(["r3:balance"]);
  });
});

describe("client share before ordering", () => {
  it("needs half of everything ordered so far plus this order", () => {
    expect(clientShareCheck({ shareBps: 5000, placedSellCents: 0, thisOrderSellCents: 660_000, receivedCents: 0 })).toEqual({ requiredCents: 330_000, receivedCents: 0, shortfallCents: 330_000, ok: false });
    expect(clientShareCheck({ shareBps: 5000, placedSellCents: 0, thisOrderSellCents: 660_000, receivedCents: 330_000 }).ok).toBe(true);
    expect(clientShareCheck({ shareBps: 5000, placedSellCents: 660_000, thisOrderSellCents: 340_000, receivedCents: 330_000 })).toMatchObject({ requiredCents: 500_000, shortfallCents: 170_000, ok: false });
  });
  it("passes when the studio asks for nothing up front", () => {
    expect(clientShareCheck({ shareBps: 0, placedSellCents: 0, thisOrderSellCents: 660_000, receivedCents: 0 }).ok).toBe(true);
  });
  it("values lines at the client's price for each item", () => {
    const sell = new Map([["a", 330_000], ["b", 50_000]]);
    expect(sellValue([{ slotId: "a", quantity: 2 }, { slotId: "b", quantity: 1 }, { slotId: null, quantity: 5 }, { slotId: "gone", quantity: 1 }], sell)).toBe(710_000);
  });
});

describe("calendar entries", () => {
  const event = (over: Partial<EventRow>): EventRow => ({ id: "e1", projectId: "p1", kind: "install", title: "Install Day", eventDate: "2027-03-18", startTime: "08:00", endTime: "16:00", location: "Site", status: "confirmed", responsibleName: "Dana", tradeName: null, tradeCompany: null, ...over });
  const line = (over: Partial<LineRow>): LineRow => ({ lineId: "l1", requestId: "r1", projectId: "p1", productName: "Alba Sofa", supplierName: "Maker and Co", poNumber: "PO-2027-0001", delivered: false, expectedDeliveryDate: "2027-03-12", destination: "warehouse", destinationAddress: null, bookedDate: null, bookedFrom: null, bookedTo: null, ...over });
  const names = new Map([["p1", "Terrace House"], ["p2", "Beach Flat"]]);

  it("puts events, booked deliveries and supplier dates in one sorted list", () => {
    const entries = buildEntries({
      events: [event({}), event({ id: "e2", kind: "trade", title: "Electrician", eventDate: "2027-03-12", startTime: "09:00", endTime: null, tradeName: "Sam", tradeCompany: "Bright Sparks" })],
      lines: [line({}), line({ lineId: "l2", productName: "Tate Chair" }), line({ lineId: "l3", requestId: "r2", productName: "Rug", bookedDate: "2027-03-15", bookedFrom: "10:00", bookedTo: "12:00", destination: "site", destinationAddress: "Site" })],
      projectNames: names,
      today,
    });
    expect(entries.map((e) => [e.date, e.type, e.title])).toEqual([
      ["2027-03-12", "eta", "Expected: 2 items"],
      ["2027-03-12", "trade", "Electrician"],
      ["2027-03-15", "delivery", "Delivery to Site: Rug"],
      ["2027-03-18", "install", "Install Day"],
    ]);
    expect(entries[1].detail).toBe("Sam, Bright Sparks. Dana is responsible");
    expect(entries[0].projectName).toBe("Terrace House");
    expect(entries[2]).toMatchObject({ startTime: "10:00", endTime: "12:00", status: "confirmed", eventId: null, requestId: "r2" });
  });
  it("flags supplier dates that have passed, and drops them once delivered", () => {
    const late = buildEntries({ events: [], lines: [line({ expectedDeliveryDate: "2027-03-01" })], projectNames: names, today });
    expect(late[0]).toMatchObject({ type: "eta", late: true });
    expect(buildEntries({ events: [], lines: [line({ expectedDeliveryDate: "2027-03-01", delivered: true })], projectNames: names, today })).toEqual([]);
    expect(buildEntries({ events: [], lines: [line({ expectedDeliveryDate: null })], projectNames: names, today })).toEqual([]);
  });
  it("shows a booked delivery as done once its goods are in", () => {
    const [entry] = buildEntries({ events: [], lines: [line({ bookedDate: "2027-03-02", delivered: true })], projectNames: names, today });
    expect(entry).toMatchObject({ type: "delivery", status: "done", late: false });
  });
  it("filters by project, type and dates", () => {
    const entries = buildEntries({ events: [event({}), event({ id: "e2", projectId: "p2", kind: "delivery", title: "Lamps", eventDate: "2027-04-02" })], lines: [line({})], projectNames: names, today });
    expect(filterEntries(entries, { projectId: "p2" }).map((e) => e.title)).toEqual(["Lamps"]);
    expect(filterEntries(entries, { type: "eta" })).toHaveLength(1);
    expect(filterEntries(entries, { from: "2027-03-01", to: "2027-03-31" })).toHaveLength(2);
    expect(byDay(entries).map((d) => d.date)).toEqual(["2027-03-12", "2027-03-18", "2027-04-02"]);
  });
  it("has a colour for every type", () => {
    for (const type of entryTypes) expect(calendarSoft[entryAccent[type]]).toBeTruthy();
    expect(new Set(entryTypes.map((t) => entryAccent[t])).size).toBe(entryTypes.length);
  });

  it("lays a month out in whole weeks from Monday", () => {
    const march = monthGrid("2027-03");
    expect(march[0][0]).toEqual({ date: "2027-03-01", day: 1, inMonth: true });
    expect(march.every((w) => w.length === 7)).toBe(true);
    expect(march.at(-1)![6]).toEqual({ date: "2027-04-04", day: 4, inMonth: false });
    const may = monthGrid("2027-05");
    expect(may[0][0].date).toBe("2027-04-26");
    expect(may.flat().filter((d) => d.inMonth)).toHaveLength(31);
    expect(monthGrid("2027-02")).toHaveLength(4);
  });
  it("moves between months and names them", () => {
    expect(shiftMonthKey("2027-01", -1)).toBe("2026-12");
    expect(shiftMonthKey("2026-12", 1)).toBe("2027-01");
    expect(monthLabel("2027-03")).toBe("March 2027");
    expect(monthRange("2028-02")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  });
  it("writes times and windows in words", () => {
    expect(timeText("09:05")).toBe("9:05 am");
    expect(timeText("12:00")).toBe("12:00 pm");
    expect(timeText("00:30")).toBe("12:30 am");
    expect(windowText("08:00", "16:30")).toBe("8:00 am to 4:30 pm");
    expect(windowText("08:00", null)).toBe("From 8:00 am");
    expect(windowText(null, null)).toBe("All Day");
  });
});

describe("calendar files", () => {
  const now = new Date("2027-03-10T01:02:03Z");
  const unfold = (ics: string) => ics.replace(/\r\n /g, "");

  it("writes a timed event in Brisbane time", () => {
    const ics = icsCalendar([{ uid: "event-1@studioanju.com.au", date: "2027-03-18", startTime: "08:00", endTime: "16:30", summary: "Install Day", location: "Site", status: "confirmed" }], { name: "Studio Anju Deliveries", now });
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART;TZID=Australia/Brisbane:20270318T080000\r\n");
    expect(ics).toContain("DTEND;TZID=Australia/Brisbane:20270318T163000\r\n");
    expect(ics).toContain("DTSTAMP:20270310T010203Z\r\n");
    expect(ics).toContain("BEGIN:VTIMEZONE\r\nTZID:Australia/Brisbane\r\n");
    expect(ics).toContain("STATUS:CONFIRMED\r\n");
    expect(ics).toContain("X-WR-CALNAME:Studio Anju Deliveries\r\n");
  });
  it("writes an all day event that ends the next day", () => {
    const ics = icsCalendar([{ uid: "a", date: "2027-03-31", summary: "Expected: Rug" }], { name: "Cal", now });
    expect(ics).toContain("DTSTART;VALUE=DATE:20270331\r\nDTEND;VALUE=DATE:20270401\r\n");
  });
  it("gives an event with no end time an hour", () => {
    expect(icsCalendar([{ uid: "a", date: "2027-03-18", startTime: "09:30", summary: "x" }], { name: "Cal", now })).toContain("DTEND;TZID=Australia/Brisbane:20270318T103000");
    expect(icsCalendar([{ uid: "a", date: "2027-03-18", startTime: "23:30", summary: "x" }], { name: "Cal", now })).toContain("DTEND;TZID=Australia/Brisbane:20270318T235900");
  });
  it("marks planned and cancelled events", () => {
    expect(icsCalendar([{ uid: "a", date: "2027-03-18", summary: "x", status: "planned" }], { name: "Cal", now })).toContain("STATUS:TENTATIVE");
    expect(icsCalendar([{ uid: "a", date: "2027-03-18", summary: "x", status: "cancelled" }], { name: "Cal", now })).toContain("STATUS:CANCELLED");
  });
  it("escapes commas, semicolons, backslashes and new lines", () => {
    const ics = unfold(icsCalendar([{ uid: "a", date: "2027-03-18", summary: "Sofa, chairs; rug", description: "Line one\nLine two \\ end" }], { name: "Cal", now }));
    expect(ics).toContain("SUMMARY:Sofa\\, chairs\\; rug\r\n");
    expect(ics).toContain("DESCRIPTION:Line one\\nLine two \\\\ end\r\n");
  });
  it("folds long lines at 75 bytes and keeps the text whole", () => {
    const summary = "A very long delivery title that keeps going well past the limit for one line in a calendar file, café included";
    const ics = icsCalendar([{ uid: "a", date: "2027-03-18", summary }], { name: "Cal", now });
    for (const row of ics.split("\r\n")) expect(new TextEncoder().encode(row).length).toBeLessThanOrEqual(75);
    expect(unfold(ics)).toContain(`SUMMARY:${summary.replace(/,/g, "\\,")}`);
    expect(foldLine("short")).toBe("short");
  });
  it("writes one event block for each event", () => {
    const ics = icsCalendar([{ uid: "a", date: "2027-03-18", summary: "x" }, { uid: "b", date: "2027-03-19", summary: "y" }], { name: "Cal", now });
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics.match(/END:VEVENT/g)).toHaveLength(2);
    expect(icsCalendar([], { name: "Cal", now })).not.toContain("VEVENT");
  });
});

describe("what a client sees about deliveries", () => {
  const lines = [
    { lineId: "l1", productName: "Alba Sofa", roomName: "Living Room", quantity: 1, destination: "site", expectedDeliveryDate: "2027-03-01", bookedDate: "2027-03-15", bookedFrom: "10:00", bookedTo: "12:00", progress: { state: "awaiting" }, supplierName: "Maker and Co", unitCostCents: 330_000, note: "Supplier is slow" },
    { lineId: "l2", productName: "Tate Chair", roomName: "Study", quantity: 2, destination: "warehouse", expectedDeliveryDate: "2027-03-20", bookedDate: "2027-03-12", bookedFrom: null, bookedTo: null, progress: { state: "part" } },
    { lineId: "l3", productName: "Rug", roomName: "Study", quantity: 1, destination: "site", expectedDeliveryDate: "2027-03-01", bookedDate: null, bookedFrom: null, bookedTo: null, progress: { state: "claim" } },
    { lineId: "l4", productName: "Lamp", roomName: "Hall", quantity: 1, destination: "site", expectedDeliveryDate: null, bookedDate: null, bookedFrom: null, bookedTo: null, progress: { state: "received" } },
    { lineId: "l5", productName: "Vase", roomName: "Hall", quantity: 1, destination: "site", expectedDeliveryDate: null, bookedDate: null, bookedFrom: null, bookedTo: null, progress: { state: "awaiting" } },
    { lineId: "l6", productName: "Mirror", roomName: "Hall", quantity: 1, destination: "site", expectedDeliveryDate: null, bookedDate: null, bookedFrom: null, bookedTo: null, progress: { state: "credited" } },
  ];
  const events = [
    { id: "e1", kind: "install", title: "Install Day", eventDate: "2027-03-18", startTime: "08:00", endTime: "16:00", status: "confirmed", notes: "Client owes balance", tradeName: "Sam" },
    { id: "e2", kind: "trade", title: "Electrician", eventDate: "2027-03-12", startTime: null, endTime: null, status: "confirmed" },
    { id: "e3", kind: "delivery", title: "Sofa Delivery", eventDate: "2027-03-15", startTime: null, endTime: null, status: "cancelled" },
    { id: "e4", kind: "delivery", title: "Old Delivery", eventDate: "2027-03-01", startTime: null, endTime: null, status: "done" },
    { id: "e5", kind: "access", title: "Lift Booking", eventDate: "2027-03-18", startTime: null, endTime: null, status: "planned" },
  ];
  const out = clientArrivals({ events, lines, today });

  it("shows upcoming deliveries and install days only", () => {
    expect(out.dates).toEqual([{ key: "e1", date: "2027-03-18", label: "Install Day", title: "Install Day", window: "8:00 am to 4:00 pm" }]);
  });
  it("says where each piece is up to, without warehouse bookings or claims", () => {
    expect(out.items.map((i) => [i.productName, i.state, i.date])).toEqual([
      ["Alba Sofa", "booked", "2027-03-15"],
      ["Tate Chair", "expected", "2027-03-20"],
      ["Vase", "on_order", null],
      ["Rug", "delayed", null],
      ["Lamp", "arrived", null],
    ]);
    expect([out.arrived, out.total]).toEqual([1, 5]);
  });
  it("never carries cost, supplier, notes or trade details", () => {
    const text = JSON.stringify(out);
    for (const secret of ["Maker and Co", "330000", "Supplier is slow", "Client owes balance", "Sam", "Electrician", "Lift Booking", "unitCostCents", "supplierName", "notes"]) expect(text, secret).not.toContain(secret);
  });
});

describe("delivery form checks", () => {
  const dates = { expectedShipDate: "", expectedDeliveryDate: "2027-03-20", etaReason: "", destination: "site", destinationAddress: "", bookedDate: "", bookedFrom: "", bookedTo: "" };
  it("accepts supplier dates and a booked window", () => {
    expect(lineDatesSchema.safeParse(dates).success).toBe(true);
    expect(lineDatesSchema.safeParse({ ...dates, bookedDate: "2027-03-22", bookedFrom: "09:00", bookedTo: "11:00" }).success).toBe(true);
  });
  it("rejects bad dates, a backwards window and a window with no date", () => {
    expect(lineDatesSchema.safeParse({ ...dates, expectedDeliveryDate: "2027-02-30" }).success).toBe(false);
    expect(lineDatesSchema.safeParse({ ...dates, bookedDate: "2027-03-22", bookedFrom: "11:00", bookedTo: "09:00" }).success).toBe(false);
    expect(lineDatesSchema.safeParse({ ...dates, bookedFrom: "09:00" }).success).toBe(false);
    expect(lineDatesSchema.safeParse({ ...dates, destination: "moon" }).success).toBe(false);
  });

  const event = { kind: "trade", title: "Electrician", eventDate: "2027-03-12", startTime: "09:00", endTime: "", location: "", notes: "", responsibleUserId: "", status: "planned", tradeName: "", tradeCompany: "", tradeEmail: "", tradePhone: "" };
  it("checks events", () => {
    expect(eventSchema.safeParse(event).success).toBe(true);
    expect(eventSchema.safeParse({ ...event, tradeEmail: "not-an-email" }).success).toBe(false);
    expect(eventSchema.safeParse({ ...event, startTime: "", endTime: "10:00" }).success).toBe(false);
    expect(eventSchema.safeParse({ ...event, title: "" }).success).toBe(false);
    expect(eventSchema.safeParse({ ...event, eventDate: "" }).success).toBe(false);
    expect(eventSchema.safeParse({ ...event, startTime: "25:00" }).success).toBe(false);
  });

  const receipt = { quantity: "2", receivedOn: "2027-03-10", location: "warehouse", condition: "good", notes: "", photos: [] };
  it("needs a description when something is wrong", () => {
    expect(receiptSchema.safeParse(receipt).success).toBe(true);
    expect(receiptSchema.safeParse({ ...receipt, condition: "damaged" }).success).toBe(false);
    expect(receiptSchema.safeParse({ ...receipt, condition: "damaged", notes: "Cracked leg" }).success).toBe(true);
    expect(receiptSchema.safeParse({ ...receipt, quantity: "0" }).success).toBe(false);
    expect(receiptSchema.safeParse({ ...receipt, photos: Array.from({ length: 9 }, (_, i) => `p${i}`) }).success).toBe(false);
  });

  const deposit = { customOrder: true, depositKind: "percent", depositPercent: "50", depositAmount: "", depositPaid: "", depositPaidOn: "", depositReference: "", depositBillId: "", balanceDueWhen: "before_dispatch", balanceDueDate: "", balancePaid: "", balancePaidOn: "", balanceReference: "" };
  it("checks deposit terms and that a payment has its date", () => {
    expect(depositSchema.safeParse(deposit).success).toBe(true);
    expect(depositSchema.safeParse({ ...deposit, depositPercent: "120" }).success).toBe(false);
    expect(depositSchema.safeParse({ ...deposit, depositKind: "amount", depositAmount: "" }).success).toBe(false);
    expect(depositSchema.safeParse({ ...deposit, depositKind: "amount", depositAmount: "1,980.50" }).success).toBe(true);
    expect(depositSchema.safeParse({ ...deposit, depositPaid: "1980" }).success).toBe(false);
    expect(depositSchema.safeParse({ ...deposit, depositPaid: "1980", depositPaidOn: "2027-03-10" }).success).toBe(true);
    expect(depositSchema.safeParse({ ...deposit, depositBillId: "nope" }).success).toBe(false);
  });
});
