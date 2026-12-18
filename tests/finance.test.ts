import { describe, expect, it } from "vitest";
import {
  ageDocuments,
  ageingBucket,
  basSummary,
  combinePayments,
  csvAmount,
  csvCell,
  formatMarginBps,
  gstFromInclusive,
  marginBps,
  monthlyTrend,
  payablesDue,
  projectPnl,
  shareOf,
  sortPnl,
  sumGst,
  summarisePeriod,
  totalPnl,
  type FinanceDoc,
  type ProjectPlan,
} from "@/lib/finance/figures";
import { basPeriodsIn, basQuarter, daysBetween, financialYear, isIsoDate, lastMonths, resolvePeriod } from "@/lib/finance/periods";
import { defaultFinanceSettings, financeSettingsFrom, percentText } from "@/lib/finance/settings";
import { financeSettingsSchema } from "@/lib/validation/accounting";

const doc = (over: Partial<FinanceDoc>): FinanceDoc => ({ id: Math.random().toString(36).slice(2), projectId: "p1", status: "in_xero", issueDate: "2026-08-01", dueDate: "2026-08-15", totalCents: 110_000, amountPaidCents: 0, ...over });

describe("GST from amounts that include it", () => {
  it("takes one eleventh out", () => {
    expect(gstFromInclusive(110_000)).toEqual({ incGst: 110_000, gst: 10_000, exGst: 100_000 });
    expect(gstFromInclusive(660_000)).toEqual({ incGst: 660_000, gst: 60_000, exGst: 600_000 });
  });

  it("rounds to the cent and always adds back up", () => {
    for (const cents of [1, 5, 99, 100, 333, 407_500, 1_234_567]) {
      const { exGst, gst } = gstFromInclusive(cents);
      expect(Number.isInteger(gst) && Number.isInteger(exGst)).toBe(true);
      expect(exGst + gst).toBe(cents);
    }
    // $40.75 including GST: $37.05 before GST and $3.70 GST.
    expect(gstFromInclusive(4075)).toEqual({ incGst: 4075, gst: 370, exGst: 3705 });
  });

  it("has no GST for a studio that is not registered", () => {
    expect(gstFromInclusive(110_000, false)).toEqual({ incGst: 110_000, gst: 0, exGst: 110_000 });
  });

  it("sums document by document", () => {
    expect(sumGst([{ totalCents: 110_000 }, { totalCents: 4075 }])).toEqual({ incGst: 114_075, gst: 10_370, exGst: 103_705 });
  });
});

describe("financial years and BAS periods", () => {
  it("runs 1 July to 30 June", () => {
    expect(financialYear("2026-12-18")).toMatchObject({ from: "2026-07-01", to: "2027-06-30", label: "Financial Year 2026 to 2027" });
    expect(financialYear("2026-06-30")).toMatchObject({ from: "2025-07-01", to: "2026-06-30" });
    expect(financialYear("2026-07-01")).toMatchObject({ from: "2026-07-01", to: "2027-06-30" });
  });

  it("follows another start month", () => {
    expect(financialYear("2026-03-10", 1)).toMatchObject({ from: "2026-01-01", to: "2026-12-31", label: "Year 2026" });
    expect(financialYear("2026-03-10", 4)).toMatchObject({ from: "2025-04-01", to: "2026-03-31" });
  });

  it("puts dates in their BAS quarter", () => {
    expect(basQuarter("2026-07-01")).toMatchObject({ from: "2026-07-01", to: "2026-09-30", label: "Jul to Sep 2026" });
    expect(basQuarter("2026-12-31")).toMatchObject({ from: "2026-10-01", to: "2026-12-31", label: "Oct to Dec 2026" });
    expect(basQuarter("2027-02-28")).toMatchObject({ from: "2027-01-01", to: "2027-03-31", label: "Jan to Mar 2027" });
    expect(basQuarter("2027-06-30")).toMatchObject({ from: "2027-04-01", to: "2027-06-30", label: "Apr to Jun 2027" });
  });

  it("lists the four quarters of a financial year, and twelve months when monthly", () => {
    const fy = financialYear("2026-12-18");
    expect(basPeriodsIn(fy, "quarterly").map((q) => q.label)).toEqual(["Jul to Sep 2026", "Oct to Dec 2026", "Jan to Mar 2027", "Apr to Jun 2027"]);
    const months = basPeriodsIn(fy, "monthly");
    expect(months).toHaveLength(12);
    expect(months[0].label).toBe("July 2026");
    expect(months[11]).toMatchObject({ label: "June 2027", to: "2027-06-30" });
  });

  it("gives February its right length", () => {
    expect(basPeriodsIn({ from: "2028-02-10", to: "2028-02-20" }, "monthly")[0].to).toBe("2028-02-29");
  });

  it("lists the last twelve months, oldest first", () => {
    const months = lastMonths("2026-12-18");
    expect(months).toHaveLength(12);
    expect(months[0]).toMatchObject({ key: "2026-01", from: "2026-01-01" });
    expect(months[11]).toMatchObject({ key: "2026-12", to: "2026-12-31", short: "Dec" });
    expect(lastMonths("2027-02-01")[0].key).toBe("2026-03");
  });

  it("reads the period from the page address", () => {
    expect(resolvePeriod({}, "2026-12-18")).toMatchObject({ key: "fy", from: "2026-07-01", to: "2027-06-30" });
    expect(resolvePeriod({ period: "month" }, "2026-12-18")).toMatchObject({ from: "2026-12-01", to: "2026-12-31", label: "December 2026" });
    expect(resolvePeriod({ period: "quarter" }, "2026-12-18")).toMatchObject({ from: "2026-10-01", to: "2026-12-31" });
    expect(resolvePeriod({ period: "last-fy" }, "2026-12-18")).toMatchObject({ from: "2025-07-01", to: "2026-06-30" });
    expect(resolvePeriod({ period: "custom", from: "2026-08-01", to: "2026-08-31" }, "2026-12-18")).toMatchObject({ key: "custom", label: "1 Aug 2026 to 31 Aug 2026" });
    // Backwards or broken dates fall back to this financial year.
    expect(resolvePeriod({ period: "custom", from: "2026-09-01", to: "2026-08-01" }, "2026-12-18").key).toBe("fy");
    expect(resolvePeriod({ period: "custom", from: "2026-02-30", to: "2026-03-01" }, "2026-12-18").key).toBe("fy");
  });

  it("checks dates and counts days", () => {
    expect(isIsoDate("2026-02-28")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("26-2-1")).toBe(false);
    expect(daysBetween("2026-12-01", "2026-12-18")).toBe(17);
    expect(daysBetween("2026-12-18", "2026-12-01")).toBe(-17);
  });
});

describe("ageing", () => {
  const today = "2026-12-18";
  it("buckets by days past due", () => {
    expect(ageingBucket("2026-12-18", today)).toBe("current");
    expect(ageingBucket("2026-12-30", today)).toBe("current");
    expect(ageingBucket("2026-12-17", today)).toBe("1-30");
    expect(ageingBucket("2026-11-18", today)).toBe("1-30");
    expect(ageingBucket("2026-11-17", today)).toBe("31-60");
    expect(ageingBucket("2026-10-19", today)).toBe("31-60");
    expect(ageingBucket("2026-10-18", today)).toBe("61-90");
    expect(ageingBucket("2026-09-19", today)).toBe("61-90");
    expect(ageingBucket("2026-09-18", today)).toBe("90+");
  });

  it("counts only what is owing on live documents", () => {
    const result = ageDocuments(
      [
        doc({ dueDate: "2026-12-30", totalCents: 1000 }),
        doc({ dueDate: "2026-12-01", totalCents: 5000, amountPaidCents: 2000 }),
        doc({ dueDate: "2026-08-01", totalCents: 7000 }),
        doc({ dueDate: "2026-08-01", totalCents: 9000, status: "draft" }),
        doc({ dueDate: "2026-08-01", totalCents: 9000, status: "voided" }),
        doc({ dueDate: "2026-08-01", totalCents: 9000, amountPaidCents: 9000, status: "paid" }),
      ],
      today,
    );
    expect(result.buckets.map((b) => b.totalCents)).toEqual([1000, 3000, 0, 0, 7000]);
    expect(result.totalCents).toBe(11_000);
    expect(result.buckets[1].docs[0]).toMatchObject({ owingCents: 3000, daysOverdue: 17 });
  });

  it("finds bills overdue and due in the next 14 days", () => {
    const result = payablesDue([doc({ dueDate: "2026-12-10", totalCents: 100 }), doc({ dueDate: "2026-12-18", totalCents: 200 }), doc({ dueDate: "2027-01-01", totalCents: 300 }), doc({ dueDate: "2027-01-02", totalCents: 400 }), doc({ dueDate: "2026-12-01", totalCents: 500, status: "draft" })], today);
    expect(result.overdue.map((b) => b.totalCents)).toEqual([100]);
    expect(result.dueSoon.map((b) => b.totalCents)).toEqual([200, 300]);
    expect(result.overdueCents).toBe(100);
    expect(result.dueSoonCents).toBe(500);
  });
});

describe("margin and totals", () => {
  it("works out margin in basis points", () => {
    expect(marginBps(25_000, 100_000)).toBe(2500);
    expect(marginBps(-5000, 100_000)).toBe(-500);
    expect(marginBps(100, 0)).toBeNull();
    expect(formatMarginBps(2537)).toBe("25.4%");
    expect(formatMarginBps(2500)).toBe("25%");
    expect(formatMarginBps(null)).toBe("Not Yet");
  });

  it("caps progress shares", () => {
    expect(shareOf(50, 200)).toBe(25);
    expect(shareOf(500, 200)).toBe(100);
    expect(shareOf(5, 0)).toBe(0);
  });

  const plan: ProjectPlan = { budgetExGstCents: 1_000_000, plannedSellCents: 660_000, plannedSellExGstCents: 600_000, plannedMarginExGstCents: 240_000, targetMarginBps: 3000 };

  it("gives a project's profit before GST and flags a margin below target", () => {
    // Invoiced $6,600, billed $4,075, both including GST.
    const pnl = projectPnl({ plan, invoices: [doc({ totalCents: 330_000, amountPaidCents: 330_000, status: "paid" }), doc({ totalCents: 330_000 }), doc({ totalCents: 99_000, status: "draft" })], bills: [doc({ totalCents: 407_500, amountPaidCents: 100_000 })], gstRegistered: true });
    expect(pnl.invoiced).toEqual({ incGst: 660_000, gst: 60_000, exGst: 600_000 });
    expect(pnl.billed).toEqual({ incGst: 407_500, gst: 37_045, exGst: 370_455 });
    expect(pnl.grossProfitCents).toBe(229_545);
    expect(pnl.marginBps).toBe(3826);
    expect(pnl.belowTarget).toBe(false);
    expect(pnl.receivedCents).toBe(330_000);
    expect(pnl.owingCents).toBe(330_000);
    expect(pnl.paidCents).toBe(100_000);
    expect(pnl.owedToSuppliersCents).toBe(307_500);
    expect(pnl.plannedMarginBps).toBe(4000);

    const thin = projectPnl({ plan, invoices: [doc({ totalCents: 110_000 })], bills: [doc({ totalCents: 88_000 })], gstRegistered: true });
    expect(thin.marginBps).toBe(2000);
    expect(thin.belowTarget).toBe(true);

    // Nothing invoiced yet is not flagged.
    expect(projectPnl({ plan, invoices: [], bills: [doc({ totalCents: 1000 })], gstRegistered: true }).belowTarget).toBe(false);
  });

  it("totals projects and sorts by margin with no margin last", () => {
    const rows = [
      { name: "B", pnl: projectPnl({ plan, invoices: [doc({ totalCents: 110_000 })], bills: [doc({ totalCents: 88_000 })], gstRegistered: true }) },
      { name: "A", pnl: projectPnl({ plan, invoices: [], bills: [], gstRegistered: true }) },
      { name: "C", pnl: projectPnl({ plan, invoices: [doc({ totalCents: 110_000 })], bills: [doc({ totalCents: 11_000 })], gstRegistered: true }) },
    ];
    expect(sortPnl(rows, "margin", "asc").map((r) => r.name)).toEqual(["B", "C", "A"]);
    expect(sortPnl(rows, "margin", "desc").map((r) => r.name)).toEqual(["C", "B", "A"]);
    expect(sortPnl(rows, "name", "asc").map((r) => r.name)).toEqual(["A", "B", "C"]);
    const total = totalPnl(rows.map((r) => r.pnl));
    expect(total.invoiced.exGst).toBe(200_000);
    expect(total.billed.exGst).toBe(90_000);
    expect(total.grossProfitCents).toBe(110_000);
    expect(total.marginBps).toBe(5500);
    expect(total.budgetExGstCents).toBe(3_000_000);
  });
});

describe("period summary and payments", () => {
  const range = { from: "2026-07-01", to: "2026-09-30" };

  it("leaves out card payments Xero reports back, and labels each method", () => {
    const movements = combinePayments({
      xeroPayments: [
        { id: "x1", invoiceId: "i1", billId: null, xeroPaymentId: "XP-CARD", paidOn: "2026-08-02", amountCents: 50_000 },
        { id: "x2", invoiceId: "i1", billId: null, xeroPaymentId: "XP-BANK", paidOn: "2026-08-05", amountCents: 10_000 },
        { id: "x3", invoiceId: null, billId: "b1", xeroPaymentId: "XP-BATCH", paidOn: "2026-08-06", amountCents: 20_000 },
        { id: "x4", invoiceId: null, billId: "b2", xeroPaymentId: "XP-OTHER", paidOn: "2026-10-06", amountCents: 1000 },
      ],
      cardPayments: [
        { id: "c1", invoiceId: "i1", status: "paid", paidOn: "2026-08-01", amountCents: 50_000, xeroPaymentId: "XP-CARD" },
        { id: "c2", invoiceId: "i1", status: "expired", paidOn: null, amountCents: 50_000, xeroPaymentId: null },
      ],
      invoiceProjects: new Map([["i1", "p1"]]),
      bills: new Map([
        ["b1", { projectId: "p1", batch: true }],
        ["b2", { projectId: "p1", batch: false }],
      ]),
    });
    expect(movements.map((m) => [m.id, m.direction, m.method, m.amountCents])).toEqual([
      ["x4", "out", "Xero", 1000],
      ["x3", "out", "Bank", 20_000],
      ["x2", "in", "Xero", 10_000],
      ["card-c1", "in", "Card", 50_000],
    ]);

    const summary = summarisePeriod({
      invoices: [doc({ issueDate: "2026-08-01", totalCents: 660_000, amountPaidCents: 60_000 }), doc({ issueDate: "2026-10-01", totalCents: 110_000 }), doc({ issueDate: "2026-08-01", totalCents: 110_000, status: "voided" })],
      bills: [doc({ issueDate: "2026-09-01", totalCents: 407_500, amountPaidCents: 20_000 })],
      movements,
      range,
      gstRegistered: true,
    });
    expect(summary.revenue.exGst).toBe(600_000);
    expect(summary.costOfSales.exGst).toBe(370_455);
    expect(summary.grossProfitCents).toBe(229_545);
    expect(summary.marginBps).toBe(3826);
    expect(summary.cashReceivedCents).toBe(60_000);
    expect(summary.cashPaidCents).toBe(20_000);
    // Owed is as of today, whatever the period.
    expect(summary.owedToYouCents).toBe(600_000 + 110_000);
    expect(summary.youOweCents).toBe(387_500);
  });

  it("builds a BAS summary by quarter", () => {
    const bas = basSummary({
      invoices: [doc({ issueDate: "2026-08-01", totalCents: 660_000 }), doc({ issueDate: "2026-11-01", totalCents: 110_000 }), doc({ issueDate: "2026-11-02", totalCents: 110_000, status: "draft" })],
      bills: [doc({ issueDate: "2026-09-01", totalCents: 407_500 })],
      range: financialYear("2026-12-18"),
      basPeriod: "quarterly",
      gstRegistered: true,
    });
    expect(bas.rows).toHaveLength(4);
    expect(bas.rows[0]).toMatchObject({ label: "Jul to Sep 2026", g1Cents: 660_000, gstOnSalesCents: 60_000, purchasesCents: 407_500, gstOnPurchasesCents: 37_045, netGstCents: 22_955 });
    expect(bas.rows[1]).toMatchObject({ g1Cents: 110_000, gstOnSalesCents: 10_000, gstOnPurchasesCents: 0, netGstCents: 10_000 });
    expect(bas.totals).toEqual({ g1Cents: 770_000, gstOnSalesCents: 70_000, purchasesCents: 407_500, gstOnPurchasesCents: 37_045, netGstCents: 32_955 });
  });

  it("counts only the part of a quarter inside a custom range", () => {
    const bas = basSummary({ invoices: [doc({ issueDate: "2026-07-05", totalCents: 110_000 }), doc({ issueDate: "2026-08-20", totalCents: 220_000 })], bills: [], range: { from: "2026-08-01", to: "2026-08-31" }, basPeriod: "quarterly", gstRegistered: true });
    expect(bas.rows).toHaveLength(1);
    expect(bas.rows[0]).toMatchObject({ from: "2026-08-01", to: "2026-08-31", g1Cents: 220_000, gstOnSalesCents: 20_000 });
  });

  it("gives monthly trend figures before GST", () => {
    const trend = monthlyTrend({ months: lastMonths("2026-09-15", 3), invoices: [doc({ issueDate: "2026-08-01", totalCents: 110_000 })], bills: [doc({ issueDate: "2026-08-03", totalCents: 33_000 }), doc({ issueDate: "2026-09-03", totalCents: 11_000 })], gstRegistered: true });
    expect(trend.map((m) => [m.key, m.revenueCents, m.costCents, m.profitCents])).toEqual([
      ["2026-07", 0, 0, 0],
      ["2026-08", 100_000, 30_000, 70_000],
      ["2026-09", 0, 10_000, -10_000],
    ]);
  });
});

describe("CSV export", () => {
  it("writes amounts with integer maths", () => {
    expect(csvAmount(123_450)).toBe("1234.50");
    expect(csvAmount(5)).toBe("0.05");
    expect(csvAmount(-37_045)).toBe("-370.45");
    expect(csvAmount(0)).toBe("0.00");
  });

  it("quotes cells and stops formulas", () => {
    expect(csvCell("Plain")).toBe("Plain");
    expect(csvCell('Say "hi", then')).toBe('"Say ""hi"", then"');
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell("-370.45")).toBe("-370.45");
  });
});

describe("finance settings", () => {
  it("falls back to the Australian defaults", () => {
    expect(financeSettingsFrom(null)).toEqual(defaultFinanceSettings);
    expect(defaultFinanceSettings).toMatchObject({ gstRegistered: true, basPeriod: "quarterly", paymentTermsDays: 14, depositPercentBps: 5000, financialYearStartMonth: 7 });
    expect(financeSettingsFrom({ gstRegistered: false, basPeriod: "monthly", paymentTermsDays: 7, depositPercentBps: 3000, financialYearStartMonth: 13 })).toMatchObject({ gstRegistered: false, basPeriod: "monthly", paymentTermsDays: 7, depositPercentBps: 3000, financialYearStartMonth: 7, saved: true });
    expect(percentText(5000)).toBe("50");
    expect(percentText(1250)).toBe("12.5");
  });

  it("checks the settings form", () => {
    const good = { gstRegistered: true, basPeriod: "quarterly", paymentTermsDays: "14", depositPercent: "50", financialYearStartMonth: "7" };
    expect(financeSettingsSchema.safeParse(good).success).toBe(true);
    expect(financeSettingsSchema.safeParse({ ...good, paymentTermsDays: "500" }).success).toBe(false);
    expect(financeSettingsSchema.safeParse({ ...good, depositPercent: "0" }).success).toBe(false);
    expect(financeSettingsSchema.safeParse({ ...good, financialYearStartMonth: "13" }).success).toBe(false);
    expect(financeSettingsSchema.safeParse({ ...good, basPeriod: "yearly" }).success).toBe(false);
  });
});
