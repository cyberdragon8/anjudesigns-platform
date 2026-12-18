import { describe, expect, it } from "vitest";
import type { ScheduleRoom } from "@/lib/selection/queries";
import { documentHash } from "@/lib/signatures/document";
import { lineFromInput, parseSignedMoney, variationSchema } from "@/lib/validation/variations";
import { changeFromSchedule, costFor, prefillFromChange, scheduleChoices } from "@/lib/variations/choices";
import { billingState, budgetEffect, isApprovedSelection, lineAmounts, lineDetail, linesForChange, marginEffect, signedMoney, variationDocument, variationInvoiceLines, variationTotals, variationsSummary, type VariationLine } from "@/lib/variations/totals";

const line = (over: Partial<VariationLine>): VariationLine => ({ kind: "other", description: "Line", quantity: 1, unitCents: 0, minutes: null, rateCents: null, unitCostCents: null, ...over });
const removed = line({ kind: "item_removed", description: "Living: Sofa, Linen Sofa", unitCents: 440_000, unitCostCents: 264_000 });
const added = line({ kind: "item_added", description: "Living: Sofa, Boucle Sofa", unitCents: 550_000, unitCostCents: 330_000 });
const hours = line({ kind: "design_hours", description: "Finding a substitute", minutes: 90, rateCents: 20_000 });

describe("variation lines", () => {
  it("credits a removed item at its client price, which already includes GST", () => {
    expect(lineAmounts(removed, true)).toEqual({ exGst: -400_000, gst: -40_000, incGst: -440_000 });
  });
  it("charges an added item at its client price, by quantity", () => {
    expect(lineAmounts(line({ kind: "item_added", unitCents: 55_000, quantity: 6 }), true)).toEqual({ exGst: 300_000, gst: 30_000, incGst: 330_000 });
  });
  it("charges design hours at the hourly rate plus GST", () => {
    expect(lineAmounts(hours, true)).toEqual({ exGst: 30_000, gst: 3_000, incGst: 33_000 });
  });
  it("adds GST to another amount, and treats a minus as a credit", () => {
    expect(lineAmounts(line({ unitCents: 25_000 }), true)).toEqual({ exGst: 25_000, gst: 2_500, incGst: 27_500 });
    expect(lineAmounts(line({ unitCents: -25_005 }), true)).toEqual({ exGst: -25_005, gst: -2_501, incGst: -27_506 });
  });
  it("charges no GST for a studio that is not registered", () => {
    expect(lineAmounts(removed, false)).toEqual({ exGst: -440_000, gst: 0, incGst: -440_000 });
    expect(lineAmounts(hours, false)).toEqual({ exGst: 30_000, gst: 0, incGst: 30_000 });
  });
});

describe("variation totals", () => {
  it("adds up a swap with extra hours", () => {
    const t = variationTotals([removed, added, hours], true);
    // Items: $5,500 less $4,400 is $1,100 including GST. Hours: $300 plus $30 GST.
    expect(t.subtotalExGstCents).toBe(130_000);
    expect(t.gstCents).toBe(13_000);
    expect(t.totalCents).toBe(143_000);
    expect(t.itemsCents).toBe(110_000);
    expect(t.itemsExGstCents).toBe(100_000);
    expect(t.offScheduleCents).toBe(33_000);
    expect(t.subtotalExGstCents + t.gstCents).toBe(t.totalCents);
  });
  it("comes to a credit when an item is only removed", () => {
    const t = variationTotals([removed], true);
    expect(t.totalCents).toBe(-440_000);
    expect(signedMoney(t.totalCents)).toBe("$4,400 credit");
  });
  it("always makes the lines add up to the totals, even with awkward cents", () => {
    const lines = [line({ kind: "item_added", unitCents: 33_333, quantity: 3 }), line({ kind: "item_removed", unitCents: 9_999, quantity: 7 }), line({ kind: "design_hours", minutes: 10, rateCents: 20_000 }), line({ unitCents: 1 })];
    const t = variationTotals(lines, true);
    expect(t.lines.reduce((n, a) => n + a.incGst, 0)).toBe(t.totalCents);
    expect(t.lines.every((a) => a.exGst + a.gst === a.incGst)).toBe(true);
    expect(t.subtotalExGstCents + t.gstCents).toBe(t.totalCents);
  });
  it("is nothing with no lines", () => {
    expect(variationTotals([], true)).toMatchObject({ subtotalExGstCents: 0, gstCents: 0, totalCents: 0 });
  });
});

describe("effect on budget and margin", () => {
  const totals = variationTotals([removed, added, hours], true);
  it("moves the selected figure by the item change only, on the budget's GST basis", () => {
    expect(budgetEffect({ totals, budgetCents: 5_000_000, gstInclusive: true, selectedCents: 4_000_000 })).toEqual({ deltaCents: 110_000, selectedAfterCents: 4_110_000, leftAfterCents: 890_000, overBudget: false });
    expect(budgetEffect({ totals, budgetCents: 4_050_000, gstInclusive: false, selectedCents: 4_000_000 })).toEqual({ deltaCents: 100_000, selectedAfterCents: 4_100_000, leftAfterCents: -50_000, overBudget: true });
  });
  it("has nothing left to report without a budget", () => {
    expect(budgetEffect({ totals, budgetCents: null, gstInclusive: true, selectedCents: 0 }).leftAfterCents).toBeNull();
  });
  it("works out margin before GST, with hours as pure margin", () => {
    // Removed: $4,000 less $2,400 is $1,600 lost. Added: $5,000 less $3,000 is $2,000. Hours: $300.
    expect(marginEffect([removed, added, hours], true)).toBe(70_000);
    expect(marginEffect([removed], true)).toBe(-160_000);
  });
  it("does not guess margin when a trade cost is missing", () => {
    expect(marginEffect([removed, { ...added, unitCostCents: null }], true)).toBeNull();
  });
});

describe("running total and billing", () => {
  it("totals approved variations only", () => {
    const s = variationsSummary([
      { status: "approved", totalCents: 143_000, subtotalExGstCents: 130_000, billing: null, invoiceId: null },
      { status: "approved", totalCents: -44_000, subtotalExGstCents: -40_000, billing: "invoiced", invoiceId: "i1" },
      { status: "sent", totalCents: 55_000, subtotalExGstCents: 50_000, billing: null, invoiceId: null },
      { status: "draft", totalCents: 11_000, subtotalExGstCents: 10_000, billing: null, invoiceId: null },
      { status: "declined", totalCents: 99_000, subtotalExGstCents: 90_000, billing: null, invoiceId: null },
    ]);
    expect(s).toEqual({ approvedCount: 2, approvedCents: 99_000, approvedExGstCents: 90_000, waitingCount: 1, waitingCents: 55_000, draftCount: 1, unbilledCount: 1 });
  });
  it("treats a variation whose draft invoice was deleted as unbilled again", () => {
    expect(billingState({ billing: "invoiced", invoiceId: "i1" })).toBe("invoiced");
    expect(billingState({ billing: "invoiced", invoiceId: null })).toBeNull();
    expect(billingState({ billing: "next_invoice", invoiceId: null })).toBe("next_invoice");
  });
  it("makes invoice lines that include GST and add up to the variation", () => {
    const lines = variationInvoiceLines({ number: 3, lines: [removed, added, hours], gstRegistered: true });
    expect(lines.map((l) => [l.quantity * l.unitCents, l.offSchedule])).toEqual([[-440_000, false], [550_000, false], [33_000, true]]);
    expect(lines.reduce((n, l) => n + l.quantity * l.unitCents, 0)).toBe(143_000);
    expect(lines[2].description).toBe("Variation 3, Extra Design Hours: Finding a substitute, 1.5 hours at $200 an hour plus GST");
  });
  it("carries only hours and other amounts onto the next invoice", () => {
    const lines = variationInvoiceLines({ number: 3, lines: [removed, added, hours, line({ description: "Freight", unitCents: 10_000 })], gstRegistered: true, only: "off_schedule" });
    expect(lines.map((l) => l.unitCents)).toEqual([33_000, 11_000]);
    expect(lines.every((l) => l.offSchedule)).toBe(true);
  });
});

describe("what the client signs", () => {
  const doc = variationDocument({ number: 2, title: "Swap the Sofa", reason: "The linen sofa is discontinued.", lines: [removed, added, hours], gstRegistered: true });
  it("shows client prices and totals", () => {
    expect(doc.title).toBe("Variation 2: Swap the Sofa");
    expect(doc.lines.map((l) => [l.label, l.amountCents])).toEqual([["Item Removed", -440_000], ["Item Added", 550_000], ["Extra Design Hours", 33_000]]);
    expect(doc.totalCents).toBe(143_000);
    expect(doc.lines[2].detail).toBe("1.5 hours at $200 an hour plus GST");
  });
  it("never carries trade cost or margin", () => {
    const text = JSON.stringify(doc);
    expect(text).not.toMatch(/cost|margin/i);
    // The trade costs used above, in cents.
    for (const secret of ["264000", "330000"]) expect(text.includes(secret), secret).toBe(false);
  });
  it("has a fingerprint that changes when a price does", () => {
    const again = variationDocument({ number: 2, title: "Swap the Sofa", reason: "The linen sofa is discontinued.", lines: [removed, added, hours], gstRegistered: true });
    const dearer = variationDocument({ number: 2, title: "Swap the Sofa", reason: "The linen sofa is discontinued.", lines: [removed, { ...added, unitCents: 550_100 }, hours], gstRegistered: true });
    expect(documentHash(again)).toBe(documentHash(doc));
    expect(documentHash(dearer)).not.toBe(documentHash(doc));
    // Trade cost is not part of what is signed, so changing it leaves the fingerprint alone.
    expect(documentHash(variationDocument({ number: 2, title: "Swap the Sofa", reason: "The linen sofa is discontinued.", lines: [removed, { ...added, unitCostCents: 1 }, hours], gstRegistered: true }))).toBe(documentHash(doc));
  });
  it("says how each amount was reached", () => {
    expect(lineDetail(line({ kind: "item_added", unitCents: 55_000, quantity: 6 }), true)).toBe("6 at $550 each");
    expect(lineDetail(added, true)).toBeNull();
    expect(lineDetail(line({ unitCents: -25_000 }), true)).toBe("$250 credit plus GST");
  });
});

const option = (id: string, variantId: string, name: string, sellCents: number | null, selected: boolean) =>
  ({ id, variantId, productId: `p-${id}`, productName: name, variantName: "Standard", selected, locked: false, figures: { sellCents, costCents: sellCents == null ? null : Math.round(sellCents * 0.6), marginExGstCents: null, basis: "discount" } }) as unknown as ScheduleRoom["slots"][number]["options"][number];
const rooms = [
  {
    id: "room-1",
    name: "Living",
    budgetCents: null,
    lengthMm: null,
    widthMm: null,
    totals: { items: 0, sellCents: 0, costCents: 0, marginExGstCents: 0, sellExGstCents: 0 },
    slots: [
      { id: "slot-1", name: "Sofa", searchTerms: null, quantity: 1, notes: null, sellOverrideCents: null, options: [option("o1", "v1", "Linen Sofa", 440_000, true), option("o2", "v2", "Boucle Sofa", 550_000, false), option("o3", "v3", "Unpriced Sofa", null, false)] },
      { id: "slot-2", name: "Rug", searchTerms: null, quantity: 2, notes: null, sellOverrideCents: null, options: [option("o4", "v4", "Wool Rug", 120_000, false)] },
    ],
  },
] as ScheduleRoom[];

describe("spotting a change to an approved item", () => {
  it("knows when the selected product is the one the client approved", () => {
    expect(isApprovedSelection({ decision: "approved", variantId: "v1" }, "v1")).toBe(true);
    expect(isApprovedSelection({ decision: "approved", variantId: "v9" }, "v1")).toBe(false);
    expect(isApprovedSelection({ decision: "declined", variantId: "v1" }, "v1")).toBe(false);
    expect(isApprovedSelection({ decision: "approved", variantId: null }, "v1")).toBe(true);
    expect(isApprovedSelection({ decision: "approved", variantId: "v1" }, null)).toBe(false);
    expect(isApprovedSelection(undefined, "v1")).toBe(false);
  });
  it("prefills a swap as a credit and a charge", () => {
    const change = changeFromSchedule(rooms, "slot-1", "o2");
    if (!change) throw new Error("no change");
    const { title, lines } = prefillFromChange(change);
    expect(title).toBe("Swap Sofa in Living");
    expect(lines.map((l) => [l.kind, l.description, l.unitCents, l.variantId, l.slotId])).toEqual([
      ["item_removed", "Living: Sofa, Linen Sofa", 440_000, "v1", "slot-1"],
      ["item_added", "Living: Sofa, Boucle Sofa", 550_000, "v2", "slot-1"],
    ]);
    expect(variationTotals(lines, true).totalCents).toBe(110_000);
  });
  it("prefills a removal as a credit only", () => {
    const change = changeFromSchedule(rooms, "slot-1", null);
    expect(change?.change).toBe("remove");
    expect(linesForChange(change!).map((l) => l.kind)).toEqual(["item_removed"]);
  });
  it("finds no change for an item with nothing selected, or an option that is not there", () => {
    expect(changeFromSchedule(rooms, "slot-2", "o4")).toBeNull();
    expect(changeFromSchedule(rooms, "slot-1", "missing")).toBeNull();
    expect(changeFromSchedule(rooms, "nowhere", null)).toBeNull();
  });
  it("lists what can be taken off and put on, with approved and ordered marked", () => {
    const choices = scheduleChoices(rooms, new Map([["slot-1", { decision: "approved", variantId: "v1" }]]), new Set(["slot-1"]));
    expect(choices.map((c) => [c.kind, c.slotId, c.variantId, c.unitCents, c.approved, c.ordered])).toEqual([
      ["item_removed", "slot-1", "v1", 440_000, true, true],
      ["item_added", "slot-1", "v2", 550_000, true, true],
      ["item_added", "slot-2", "v4", 120_000, false, false],
    ]);
    expect(choices[1].label).toBe("Living: Sofa, Boucle Sofa (in place of Linen Sofa)");
    expect(choices[2].quantity).toBe(2);
  });
  it("looks up trade cost on the server side only", () => {
    expect(costFor(rooms, "slot-1", "v2")).toBe(330_000);
    expect(costFor(rooms, "slot-1", "nope")).toBeNull();
    expect(costFor(rooms, null, "v2")).toBeNull();
  });
});

describe("variation form", () => {
  const item = { kind: "item_added" as const, description: "Living: Sofa, Boucle Sofa", quantity: "2", amount: "5,500", hours: "", slotId: "", roomId: "", variantId: "" };
  const base = { title: "Swap the Sofa", reason: "The linen sofa is discontinued.", lines: [item] };
  it("accepts each kind of line", () => {
    expect(variationSchema.safeParse(base).success).toBe(true);
    expect(variationSchema.safeParse({ ...base, lines: [{ ...item, kind: "design_hours", quantity: "", amount: "", hours: "1.5" }] }).success).toBe(true);
    expect(variationSchema.safeParse({ ...base, lines: [{ ...item, kind: "other", amount: "-250" }] }).success).toBe(true);
  });
  it("names what is wrong", () => {
    expect(variationSchema.safeParse({ ...base, lines: [] }).success).toBe(false);
    expect(variationSchema.safeParse({ ...base, title: "" }).success).toBe(false);
    expect(variationSchema.safeParse({ ...base, lines: [{ ...item, quantity: "0" }] }).success).toBe(false);
    expect(variationSchema.safeParse({ ...base, lines: [{ ...item, amount: "lots" }] }).success).toBe(false);
    expect(variationSchema.safeParse({ ...base, lines: [{ ...item, kind: "design_hours", hours: "" }] }).success).toBe(false);
    expect(variationSchema.safeParse({ ...base, lines: [{ ...item, kind: "other", amount: "0" }] }).success).toBe(false);
    expect(variationSchema.safeParse({ ...base, lines: [{ ...item, slotId: "not-an-id" }] }).success).toBe(false);
  });
  it("reads a credit typed with a minus", () => {
    expect(parseSignedMoney("-250")).toBe(-25_000);
    expect(parseSignedMoney("-$1,250.50")).toBe(-125_050);
    expect(parseSignedMoney("250")).toBe(25_000);
    expect(parseSignedMoney("--5")).toBeNull();
  });
  it("turns typed lines into the same sums the server uses, at the project's rate", () => {
    expect(lineFromInput(item, 20_000)).toMatchObject({ kind: "item_added", quantity: 2, unitCents: 550_000, unitCostCents: null });
    expect(lineFromInput({ ...item, kind: "design_hours", hours: "1:30" }, 22_000)).toMatchObject({ minutes: 90, rateCents: 22_000, quantity: 1, unitCents: 0 });
    expect(lineFromInput({ ...item, kind: "other", amount: "-250" }, 20_000)).toMatchObject({ unitCents: -25_000, quantity: 1 });
  });
});
