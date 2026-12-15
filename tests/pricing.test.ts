import { describe, expect, it } from "vitest";
import { summariseBudget } from "@/lib/pricing/budget";
import { formatMoney, formatPercent, moneyInputValue, parseMoney, splitGst } from "@/lib/pricing/money";

describe("parseMoney", () => {
  it("reads common ways of typing an amount", () => {
    expect(parseMoney("45000")).toBe(4_500_000);
    expect(parseMoney("45,000")).toBe(4_500_000);
    expect(parseMoney("$45,000.50")).toBe(4_500_050);
    expect(parseMoney("0.5")).toBe(50);
    expect(parseMoney("19.99")).toBe(1999);
  });
  it("rejects anything that is not a plain positive amount", () => {
    for (const bad of ["", "abc", "-5", "1.234", "1e5", "12..3", "99999999999"]) expect(parseMoney(bad), bad).toBeNull();
  });
});

describe("formatting", () => {
  it("formats cents as Australian dollars", () => {
    expect(formatMoney(4_500_000)).toBe("$45,000");
    expect(formatMoney(4_500_050)).toBe("$45,000.50");
    expect(formatMoney(null)).toBe("Not set");
  });
  it("round trips input values", () => {
    expect(moneyInputValue(4_500_050)).toBe("45000.50");
    expect(parseMoney(moneyInputValue(4_500_050))).toBe(4_500_050);
    expect(moneyInputValue(null)).toBe("");
  });
  it("formats basis points", () => {
    expect(formatPercent(2500)).toBe("25%");
    expect(formatPercent(3250)).toBe("32.5%");
  });
});

describe("splitGst", () => {
  it("takes GST out of an inclusive amount", () => {
    expect(splitGst(11_000_00, true)).toEqual({ exGst: 10_000_00, gst: 1_000_00, incGst: 11_000_00 });
  });
  it("adds GST to an exclusive amount", () => {
    expect(splitGst(10_000_00, false)).toEqual({ exGst: 10_000_00, gst: 1_000_00, incGst: 11_000_00 });
  });
  it("always sums back to the inclusive amount after rounding", () => {
    for (const cents of [1, 99, 1001, 33_333, 4_500_050]) {
      const s = splitGst(cents, true);
      expect(s.exGst + s.gst).toBe(cents);
    }
  });
});

describe("summariseBudget", () => {
  it("works out margin, trade spend and what is left to allocate", () => {
    const s = summariseBudget({ budgetCents: 110_000_00, gstInclusive: true, targetMarginBps: 2500, roomBudgets: [40_000_00, 30_000_00, null] });
    expect(s.exGst).toBe(100_000_00);
    expect(s.gst).toBe(10_000_00);
    expect(s.targetMargin).toBe(25_000_00);
    expect(s.maxTradeSpend).toBe(75_000_00);
    expect(s.allocated).toBe(70_000_00);
    expect(s.unallocated).toBe(40_000_00);
    expect(s.overAllocated).toBe(false);
  });
  it("flags rooms that add up to more than the budget", () => {
    const s = summariseBudget({ budgetCents: 50_000_00, gstInclusive: true, targetMarginBps: 2000, roomBudgets: [30_000_00, 30_000_00] });
    expect(s.overAllocated).toBe(true);
    expect(s.unallocated).toBe(-10_000_00);
  });
  it("handles a project with no budget yet", () => {
    const s = summariseBudget({ budgetCents: null, gstInclusive: true, targetMarginBps: 2500, roomBudgets: [10_00] });
    expect(s.hasBudget).toBe(false);
    expect(s.allocated).toBe(10_00);
  });
});
