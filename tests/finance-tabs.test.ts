import { describe, expect, it } from "vitest";
import { customPeriodReady, parseCustomPeriod, periodSummary, resolvePeriod } from "@/lib/finance/periods";
import { financeTabHref, resolveFinanceTab, tabFromHash } from "@/lib/finance/tabs";

describe("finance tabs", () => {
  it("maps the old section names onto the new tabs", () => {
    expect(resolveFinanceTab("margin-watch")).toEqual({ tab: "margin", view: "owed", out: "bills" });
    expect(resolveFinanceTab("owed")).toMatchObject({ tab: "money-in", view: "owed" });
    expect(resolveFinanceTab("payments")).toMatchObject({ tab: "money-in", view: "payments" });
    expect(resolveFinanceTab("bills")).toEqual({ tab: "money-out", view: "owed", out: "bills" });
    expect(resolveFinanceTab("supplier-payments")).toMatchObject({ tab: "money-out", out: "supplier-payments" });
    expect(resolveFinanceTab("profit-and-loss").tab).toBe("profit-and-loss");
    expect(resolveFinanceTab("gst").tab).toBe("gst");
    expect(resolveFinanceTab("trend").tab).toBe("trend");
  });

  it("keeps the new names, and falls back to the overview", () => {
    expect(resolveFinanceTab("money-in", "payments")).toMatchObject({ tab: "money-in", view: "payments" });
    expect(resolveFinanceTab("money-in", "nonsense")).toMatchObject({ tab: "money-in", view: "owed" });
    expect(resolveFinanceTab("money-out", "supplier-payments")).toMatchObject({ tab: "money-out", out: "supplier-payments" });
    expect(resolveFinanceTab("money-out", "nonsense").out).toBe("bills");
    expect(resolveFinanceTab("Money-Out").tab).toBe("money-out");
    expect(resolveFinanceTab(undefined).tab).toBe("overview");
    expect(resolveFinanceTab("cash-flow").tab).toBe("overview");
    expect(resolveFinanceTab("<script>").tab).toBe("overview");
  });

  it("reads old anchor links", () => {
    expect(tabFromHash("#owed")).toEqual({ tab: "money-in", view: "owed" });
    expect(tabFromHash("#payments")).toEqual({ tab: "money-in", view: "payments" });
    expect(tabFromHash("#bills")).toEqual({ tab: "money-out" });
    expect(tabFromHash("#supplier-payments")).toEqual({ tab: "money-out", view: "supplier-payments" });
    expect(tabFromHash("#margin-watch")).toEqual({ tab: "margin" });
    expect(tabFromHash("#gst")).toEqual({ tab: "gst" });
    expect(tabFromHash("#overview")).toEqual({ tab: "overview" });
    expect(tabFromHash("")).toBeNull();
    expect(tabFromHash("#something-else")).toBeNull();
  });

  it("builds tab addresses that keep the period", () => {
    expect(financeTabHref("overview")).toBe("/finance");
    expect(financeTabHref("overview", { period: "month" })).toBe("/finance?period=month");
    expect(financeTabHref("gst", { period: "custom", from: "2026-08-01", to: "2026-08-31" })).toBe("/finance?period=custom&from=2026-08-01&to=2026-08-31&tab=gst");
    expect(financeTabHref("money-in", { period: "fy", tab: "trend", all: "owed" }, "payments")).toBe("/finance?period=fy&tab=money-in&view=payments");
    expect(financeTabHref("money-out", {}, "payments")).toBe("/finance?tab=money-out");
    expect(financeTabHref("money-out", { period: "fy" }, "supplier-payments")).toBe("/finance?period=fy&tab=money-out&view=supplier-payments");
  });
});

describe("custom periods", () => {
  it("accepts two real dates in order", () => {
    expect(parseCustomPeriod("2026-08-01", "2026-08-31")).toEqual({ from: "2026-08-01", to: "2026-08-31" });
    expect(parseCustomPeriod("2026-08-01", "2026-08-01")).toEqual({ from: "2026-08-01", to: "2026-08-01" });
  });

  it("rejects missing, invalid and backwards dates", () => {
    expect(parseCustomPeriod("2026-09-01", "2026-08-01")).toBeNull();
    expect(parseCustomPeriod("2026-02-30", "2026-03-01")).toBeNull();
    expect(parseCustomPeriod("", "2026-03-01")).toBeNull();
    expect(parseCustomPeriod(undefined, undefined)).toBeNull();
    expect(parseCustomPeriod("1/8/2026", "31/8/2026")).toBeNull();
  });

  it("waits for a real year while a date is typed", () => {
    expect(customPeriodReady("0002-08-01", "2026-08-31")).toBeNull();
    expect(customPeriodReady("2026-08-01", "20260-08-31")).toBeNull();
    expect(customPeriodReady("2026-08-01", "2026-08-31")).toEqual({ from: "2026-08-01", to: "2026-08-31" });
  });

  it("resolves the same way on the page", () => {
    expect(resolvePeriod({ period: "custom", from: "2026-08-01", to: "2026-08-31" }, "2026-12-18")).toMatchObject({ key: "custom", label: "1 Aug 2026 to 31 Aug 2026" });
    expect(resolvePeriod({ period: "custom", from: "2026-09-01", to: "2026-08-01" }, "2026-12-18").key).toBe("fy");
  });

  it("sums up the period in one short line", () => {
    expect(periodSummary(resolvePeriod({}, "2026-12-18"))).toBe("1 Jul 2026 to 30 Jun 2027, compared with the year before");
    expect(periodSummary(resolvePeriod({ period: "quarter" }, "2026-12-18"))).toBe("1 Oct 2026 to 31 Dec 2026, compared with the quarter before");
    expect(periodSummary(resolvePeriod({ period: "custom", from: "2026-08-01", to: "2026-08-10" }, "2026-12-18"))).toBe("1 Aug 2026 to 10 Aug 2026, compared with the 10 days before");
    expect(periodSummary(resolvePeriod({ period: "custom", from: "2026-08-01", to: "2026-08-01" }, "2026-12-18"))).toBe("1 Aug 2026 to 1 Aug 2026, compared with the day before");
  });
});
