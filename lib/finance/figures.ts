import { splitGst } from "@/lib/pricing/money";
import { basPeriodsIn, daysBetween, inRange, type DateRange } from "./periods";

// The sums behind the Finance page and each project's profit and loss. Pure, integer cents, unit tested.
//
// How GST is worked out: client invoices and supplier bills are kept including GST, and are sent to Xero with
// line amounts marked as inclusive. So the GST in a document is one eleventh of its total, rounded to the cent:
// total less round(total x 10 / 11). A studio that is not registered for GST has no GST in its figures. This is
// a guide only. Xero holds the real tax rate on each line, and a GST free line would make the figure here too high.

export type FinanceDoc = {
  id: string;
  projectId: string;
  status: string;
  issueDate: string;
  dueDate: string;
  totalCents: number;
  amountPaidCents: number;
};

// Drafts are only here and voided documents never count.
export const isLive = (doc: { status: string }) => doc.status !== "draft" && doc.status !== "voided";

export type GstSplit = { incGst: number; gst: number; exGst: number };

// GST inside an amount that includes it. Not registered means no GST at all.
export function gstFromInclusive(cents: number, gstRegistered = true): GstSplit {
  if (!gstRegistered) return { incGst: cents, gst: 0, exGst: cents };
  const { exGst, gst } = splitGst(cents, true);
  return { incGst: cents, gst, exGst };
}

export function sumGst(docs: { totalCents: number }[], gstRegistered = true): GstSplit {
  return docs.reduce<GstSplit>(
    (acc, doc) => {
      const split = gstFromInclusive(doc.totalCents, gstRegistered);
      return { incGst: acc.incGst + split.incGst, gst: acc.gst + split.gst, exGst: acc.exGst + split.exGst };
    },
    { incGst: 0, gst: 0, exGst: 0 },
  );
}

// Margin as basis points of revenue (2500 = 25%). Null when there is no revenue to measure against.
export function marginBps(profitCents: number, revenueCents: number): number | null {
  if (revenueCents <= 0) return null;
  return Math.round((profitCents * 10_000) / revenueCents);
}

export const outstanding = (doc: { totalCents: number; amountPaidCents: number }) => Math.max(0, doc.totalCents - doc.amountPaidCents);

// ---------- Ageing ----------

export type AgeingBucket = "current" | "1-30" | "31-60" | "61-90" | "90+";
export const ageingBuckets: { key: AgeingBucket; label: string }[] = [
  { key: "current", label: "Current" },
  { key: "1-30", label: "1 to 30 Days" },
  { key: "31-60", label: "31 to 60 Days" },
  { key: "61-90", label: "61 to 90 Days" },
  { key: "90+", label: "Over 90 Days" },
];

// Which bucket an unpaid document sits in, by days past its due date. Not yet due is Current.
export function ageingBucket(dueDate: string, today: string): AgeingBucket {
  const overdue = daysBetween(dueDate, today);
  if (overdue <= 0) return "current";
  if (overdue <= 30) return "1-30";
  if (overdue <= 60) return "31-60";
  if (overdue <= 90) return "61-90";
  return "90+";
}

// Live documents with money still owing, grouped by how overdue they are.
export function ageDocuments<T extends FinanceDoc>(docs: T[], today: string) {
  const buckets = ageingBuckets.map((b) => ({ ...b, docs: [] as (T & { owingCents: number; daysOverdue: number })[], totalCents: 0 }));
  for (const doc of docs) {
    if (!isLive(doc)) continue;
    const owing = outstanding(doc);
    if (owing <= 0) continue;
    const bucket = buckets.find((b) => b.key === ageingBucket(doc.dueDate, today))!;
    bucket.docs.push({ ...doc, owingCents: owing, daysOverdue: Math.max(0, daysBetween(doc.dueDate, today)) });
    bucket.totalCents += owing;
  }
  for (const b of buckets) b.docs.sort((x, y) => x.dueDate.localeCompare(y.dueDate));
  return { buckets, totalCents: buckets.reduce((sum, b) => sum + b.totalCents, 0) };
}

// Supplier bills overdue, and those falling due within the next number of days.
export function payablesDue<T extends FinanceDoc>(bills: T[], today: string, withinDays = 14) {
  const owing = bills.filter((b) => isLive(b) && outstanding(b) > 0).map((b) => ({ ...b, owingCents: outstanding(b), days: daysBetween(today, b.dueDate) }));
  const overdue = owing.filter((b) => b.days < 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const dueSoon = owing.filter((b) => b.days >= 0 && b.days <= withinDays).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const sum = (list: { owingCents: number }[]) => list.reduce((s, b) => s + b.owingCents, 0);
  return { overdue, dueSoon, overdueCents: sum(overdue), dueSoonCents: sum(dueSoon) };
}

// ---------- Payments ----------

export type PaymentMethod = "Card" | "Xero" | "Bank";
export type MoneyMovement = { id: string; direction: "in" | "out"; date: string; amountCents: number; method: PaymentMethod; documentId: string; projectId: string };

// Payments Xero recorded on invoices and bills, and card payments taken here. A card payment is also recorded in
// Xero, and Xero then reports it back as an ordinary payment with the same id, so that copy is left out.
export function combinePayments(input: {
  xeroPayments: { id: string; invoiceId: string | null; billId: string | null; xeroPaymentId: string; paidOn: string; amountCents: number }[];
  cardPayments: { id: string; invoiceId: string; status: string; paidOn: string | null; amountCents: number; xeroPaymentId: string | null }[];
  invoiceProjects: Map<string, string>;
  bills: Map<string, { projectId: string; batch: boolean }>;
}): MoneyMovement[] {
  const fromCard = new Set(input.cardPayments.flatMap((c) => (c.xeroPaymentId ? [c.xeroPaymentId] : [])));
  const out: MoneyMovement[] = [];
  for (const c of input.cardPayments) {
    if (c.status !== "paid" || !c.paidOn) continue;
    out.push({ id: `card-${c.id}`, direction: "in", date: c.paidOn, amountCents: c.amountCents, method: "Card", documentId: c.invoiceId, projectId: input.invoiceProjects.get(c.invoiceId) ?? "" });
  }
  for (const p of input.xeroPayments) {
    if (p.invoiceId) {
      if (fromCard.has(p.xeroPaymentId)) continue;
      out.push({ id: p.id, direction: "in", date: p.paidOn, amountCents: p.amountCents, method: "Xero", documentId: p.invoiceId, projectId: input.invoiceProjects.get(p.invoiceId) ?? "" });
    } else if (p.billId) {
      const bill = input.bills.get(p.billId);
      // Bills paid from here go out as a Xero batch payment loaded into the bank.
      out.push({ id: p.id, direction: "out", date: p.paidOn, amountCents: p.amountCents, method: bill?.batch ? "Bank" : "Xero", documentId: p.billId, projectId: bill?.projectId ?? "" });
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

// ---------- Period summary ----------

export type PeriodSummary = {
  revenue: GstSplit;
  costOfSales: GstSplit;
  grossProfitCents: number;
  marginBps: number | null;
  cashReceivedCents: number;
  cashPaidCents: number;
  owedToYouCents: number;
  youOweCents: number;
};

// Revenue and cost of sales count invoices and bills by their date (the accruals basis). Cash counts payments by
// the day they were made. What is owed is as of today, whatever the period.
export function summarisePeriod(input: { invoices: FinanceDoc[]; bills: FinanceDoc[]; movements: MoneyMovement[]; range: DateRange; gstRegistered: boolean }): PeriodSummary {
  const inPeriod = (doc: FinanceDoc) => isLive(doc) && inRange(doc.issueDate, input.range);
  const revenue = sumGst(input.invoices.filter(inPeriod), input.gstRegistered);
  const costOfSales = sumGst(input.bills.filter(inPeriod), input.gstRegistered);
  const grossProfitCents = revenue.exGst - costOfSales.exGst;
  const moved = (direction: "in" | "out") => input.movements.filter((m) => m.direction === direction && inRange(m.date, input.range)).reduce((s, m) => s + m.amountCents, 0);
  const owing = (docs: FinanceDoc[]) => docs.filter(isLive).reduce((s, d) => s + outstanding(d), 0);
  return {
    revenue,
    costOfSales,
    grossProfitCents,
    marginBps: marginBps(grossProfitCents, revenue.exGst),
    cashReceivedCents: moved("in"),
    cashPaidCents: moved("out"),
    owedToYouCents: owing(input.invoices),
    youOweCents: owing(input.bills),
  };
}

// ---------- Project profit and loss ----------

export type ProjectPlan = {
  budgetExGstCents: number | null;
  // Everything selected, at the client's price including GST, and the studio's margin on it before GST.
  plannedSellCents: number;
  plannedSellExGstCents: number;
  plannedMarginExGstCents: number;
  targetMarginBps: number;
};

export type ProjectPnl = ProjectPlan & {
  invoiced: GstSplit;
  billed: GstSplit;
  receivedCents: number;
  paidCents: number;
  owingCents: number;
  owedToSuppliersCents: number;
  grossProfitCents: number;
  marginBps: number | null;
  plannedMarginBps: number | null;
  // Invoiced, and earning less than the project's target margin.
  belowTarget: boolean;
};

// A project's figures to date. Profit is before GST, so it compares with the project's target margin.
export function projectPnl(input: { plan: ProjectPlan; invoices: FinanceDoc[]; bills: FinanceDoc[]; gstRegistered: boolean }): ProjectPnl {
  const invoices = input.invoices.filter(isLive);
  const bills = input.bills.filter(isLive);
  const invoiced = sumGst(invoices, input.gstRegistered);
  const billed = sumGst(bills, input.gstRegistered);
  const receivedCents = invoices.reduce((s, d) => s + d.amountPaidCents, 0);
  const paidCents = bills.reduce((s, d) => s + d.amountPaidCents, 0);
  const grossProfitCents = invoiced.exGst - billed.exGst;
  const margin = marginBps(grossProfitCents, invoiced.exGst);
  return {
    ...input.plan,
    invoiced,
    billed,
    receivedCents,
    paidCents,
    owingCents: invoices.reduce((s, d) => s + outstanding(d), 0),
    owedToSuppliersCents: bills.reduce((s, d) => s + outstanding(d), 0),
    grossProfitCents,
    marginBps: margin,
    plannedMarginBps: marginBps(input.plan.plannedMarginExGstCents, input.plan.plannedSellExGstCents),
    belowTarget: margin != null && margin < input.plan.targetMarginBps,
  };
}

export type PnlTotals = Pick<ProjectPnl, "invoiced" | "billed" | "receivedCents" | "owingCents" | "grossProfitCents" | "marginBps" | "plannedSellCents" | "plannedSellExGstCents" | "plannedMarginExGstCents"> & { budgetExGstCents: number };

export function totalPnl(rows: ProjectPnl[]): PnlTotals {
  const add = (a: GstSplit, b: GstSplit): GstSplit => ({ incGst: a.incGst + b.incGst, gst: a.gst + b.gst, exGst: a.exGst + b.exGst });
  const zero: GstSplit = { incGst: 0, gst: 0, exGst: 0 };
  const t = rows.reduce(
    (acc, r) => ({
      invoiced: add(acc.invoiced, r.invoiced),
      billed: add(acc.billed, r.billed),
      receivedCents: acc.receivedCents + r.receivedCents,
      owingCents: acc.owingCents + r.owingCents,
      grossProfitCents: acc.grossProfitCents + r.grossProfitCents,
      plannedSellCents: acc.plannedSellCents + r.plannedSellCents,
      plannedSellExGstCents: acc.plannedSellExGstCents + r.plannedSellExGstCents,
      plannedMarginExGstCents: acc.plannedMarginExGstCents + r.plannedMarginExGstCents,
      budgetExGstCents: acc.budgetExGstCents + (r.budgetExGstCents ?? 0),
    }),
    { invoiced: zero, billed: zero, receivedCents: 0, owingCents: 0, grossProfitCents: 0, plannedSellCents: 0, plannedSellExGstCents: 0, plannedMarginExGstCents: 0, budgetExGstCents: 0 },
  );
  return { ...t, marginBps: marginBps(t.grossProfitCents, t.invoiced.exGst) };
}

export type PnlSort = "margin" | "profit" | "invoiced" | "name";

// Sorts the project table. Projects with no margin yet always sit at the end.
export function sortPnl<T extends { name: string; pnl: ProjectPnl }>(rows: T[], sort: PnlSort, dir: "asc" | "desc"): T[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (sort === "name") return sign * a.name.localeCompare(b.name);
    if (sort === "margin") {
      if (a.pnl.marginBps == null || b.pnl.marginBps == null) return a.pnl.marginBps == null ? (b.pnl.marginBps == null ? a.name.localeCompare(b.name) : 1) : -1;
      return sign * (a.pnl.marginBps - b.pnl.marginBps) || a.name.localeCompare(b.name);
    }
    const pick = (r: T) => (sort === "profit" ? r.pnl.grossProfitCents : r.pnl.invoiced.exGst);
    return sign * (pick(a) - pick(b)) || a.name.localeCompare(b.name);
  });
}

// ---------- GST and BAS ----------

export type BasRow = DateRange & {
  key: string;
  label: string;
  // G1: total sales including GST. 1A: GST on sales. 1B: GST on purchases.
  g1Cents: number;
  gstOnSalesCents: number;
  purchasesCents: number;
  gstOnPurchasesCents: number;
  // Positive is GST to pay, negative is a refund.
  netGstCents: number;
};

// GST for each BAS period that overlaps the range, by invoice and bill date (the accruals basis). Only the part
// of each BAS period inside the range is counted, so a custom range gives a part period.
export function basSummary(input: { invoices: FinanceDoc[]; bills: FinanceDoc[]; range: DateRange; basPeriod: "quarterly" | "monthly"; gstRegistered: boolean }): { rows: BasRow[]; totals: Omit<BasRow, "key" | "label" | "from" | "to"> } {
  const rows = basPeriodsIn(input.range, input.basPeriod).map((p) => {
    const window = { from: p.from < input.range.from ? input.range.from : p.from, to: p.to > input.range.to ? input.range.to : p.to };
    const pick = (docs: FinanceDoc[]) => docs.filter((d) => isLive(d) && inRange(d.issueDate, window));
    const sales = sumGst(pick(input.invoices), input.gstRegistered);
    const purchases = sumGst(pick(input.bills), input.gstRegistered);
    return { key: p.key, label: p.label, from: window.from, to: window.to, g1Cents: sales.incGst, gstOnSalesCents: sales.gst, purchasesCents: purchases.incGst, gstOnPurchasesCents: purchases.gst, netGstCents: sales.gst - purchases.gst };
  });
  const totals = rows.reduce(
    (t, r) => ({ g1Cents: t.g1Cents + r.g1Cents, gstOnSalesCents: t.gstOnSalesCents + r.gstOnSalesCents, purchasesCents: t.purchasesCents + r.purchasesCents, gstOnPurchasesCents: t.gstOnPurchasesCents + r.gstOnPurchasesCents, netGstCents: t.netGstCents + r.netGstCents }),
    { g1Cents: 0, gstOnSalesCents: 0, purchasesCents: 0, gstOnPurchasesCents: 0, netGstCents: 0 },
  );
  return { rows, totals };
}

// Plain dollars and cents for a spreadsheet, for example 1234.50. Integer maths, so no rounding drift.
export function csvAmount(cents: number) {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export function csvCell(value: string | number) {
  const text = String(value);
  // Quotes doubled, and a leading formula character neutralised so a spreadsheet does not run it.
  const safe = /^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export const csvLine = (cells: (string | number)[]) => cells.map(csvCell).join(",");

// ---------- Monthly trend ----------

export type TrendMonth = { key: string; label: string; short: string; revenueCents: number; costCents: number; profitCents: number };

export function monthlyTrend(input: { months: (DateRange & { key: string; label: string; short: string })[]; invoices: FinanceDoc[]; bills: FinanceDoc[]; gstRegistered: boolean }): TrendMonth[] {
  return input.months.map((m) => {
    const revenue = sumGst(input.invoices.filter((d) => isLive(d) && inRange(d.issueDate, m)), input.gstRegistered).exGst;
    const cost = sumGst(input.bills.filter((d) => isLive(d) && inRange(d.issueDate, m)), input.gstRegistered).exGst;
    return { key: m.key, label: m.label, short: m.short, revenueCents: revenue, costCents: cost, profitCents: revenue - cost };
  });
}

// Basis points as a percentage for display, to one decimal place: 2537 becomes "25.4%".
export function formatMarginBps(bps: number | null) {
  if (bps == null) return "Not Yet";
  return `${(bps / 100).toFixed(1).replace(/\.0$/, "")}%`;
}

// The share of one amount in another, as a whole percentage capped to 0 to 100, for progress bars.
export function shareOf(part: number, whole: number) {
  if (whole <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((part * 100) / whole)));
}
