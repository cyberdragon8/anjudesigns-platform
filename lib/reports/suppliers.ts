import "server-only";
import { gstFromInclusive, isLive } from "@/lib/finance/figures";
import { splitGst } from "@/lib/pricing/money";
import { brisbaneDate, inRange, type DateRange } from "@/lib/finance/periods";
import { financeData, orderData, selectedItems, snapshotsFor, studioProjects, supplierBills } from "./data";
import { average, delta, groupItems, priceChanges, sumByMonth, type PricedItem } from "./figures";
import { trendMonths } from "./periods";
import { wholeMoney, type ReportTable } from "./table";
import type { Figure, ReportInput, ReportResult } from "./types";

// Suppliers and Spend: for each supplier, the trade cost and client price of the products chosen from them, the
// margin and discount, how many orders went out and how quickly they replied, what is still open or back ordered,
// and price changes on products chosen for projects still running.

const HOUR = 3_600_000;
const OPEN_LINES = new Set(["requested", "available", "ordered", "backordered"]);

export async function suppliersReport(input: ReportInput) {
  const [fin, selected, orders, billRows, projects] = await Promise.all([financeData(input.studioId), selectedItems(input.studioId), orderData(input.studioId), supplierBills(input.studioId), studioProjects(input.studioId)]);
  const { period, comparison, today } = input;
  const gst = fin.settings.gstRegistered;
  const chosenIn = (range: DateRange) => selected.filter((i) => inRange(brisbaneDate(i.chosenAt), range));
  const bySupplier = (items: PricedItem[]) => groupItems(items, (i) => ({ key: i.supplierId, label: i.supplierName }));

  const groups = bySupplier(chosenIn(period));
  const before = bySupplier(chosenIn(comparison));
  const sentIn = (range: DateRange) => orders.filter((o) => o.sentAt && inRange(brisbaneDate(o.sentAt), range));
  const ordersNow = sentIn(period);
  const billedIn = (range: DateRange) => billRows.filter((b) => isLive(b) && inRange(b.issueDate, range));

  // Every supplier with something in the period, or with lines still open today.
  const names = new Map<string, string>();
  for (const g of groups) names.set(g.key, g.label);
  for (const o of orders) if (!names.has(o.supplierId) && (ordersNow.includes(o) || (o.kind === "order" && o.status !== "closed" && o.lines.some((l) => OPEN_LINES.has(l.status))))) names.set(o.supplierId, o.supplierName);
  const billed = new Map<string, number>();
  for (const b of billedIn(period)) billed.set(b.supplierId, (billed.get(b.supplierId) ?? 0) + gstFromInclusive(b.totalCents, gst).exGst);

  const rows = [...names.entries()].map(([supplierId, name]) => {
    const g = groups.find((x) => x.key === supplierId);
    const sent = ordersNow.filter((o) => o.supplierId === supplierId);
    const replyHours = average(sent.map((o) => (o.sentAt && o.firstReplyAt && o.firstReplyAt >= o.sentAt ? (o.firstReplyAt.getTime() - o.sentAt.getTime()) / HOUR : null)));
    const openLines = orders.filter((o) => o.supplierId === supplierId && o.kind === "order" && o.status !== "closed").flatMap((o) => o.lines);
    return {
      supplierId,
      name,
      g,
      orders: sent.filter((o) => o.kind === "order").length,
      stockChecks: sent.filter((o) => o.kind === "availability").length,
      replyHours,
      billed: billed.get(supplierId) ?? 0,
      open: openLines.filter((l) => OPEN_LINES.has(l.status)).length,
      backordered: openLines.filter((l) => l.status === "backordered").length,
    };
  });
  rows.sort((a, b) => (b.g?.costExGstCents ?? 0) - (a.g?.costExGstCents ?? 0) || b.billed - a.billed || a.name.localeCompare(b.name));

  const supplierTable: ReportTable = {
    key: "suppliers",
    title: "By Supplier",
    description: "Products chosen in the period, at trade cost and at the client's price, both before GST. Orders and reply times count requests sent in the period. Open and back ordered lines are as of today.",
    columns: [
      { key: "supplier", label: "Supplier", kind: "text" },
      { key: "items", label: "Items Chosen", kind: "count" },
      { key: "cost", label: "Trade Cost", kind: "money", note: "Before GST" },
      { key: "sell", label: "Client Price", kind: "money", note: "Before GST" },
      { key: "margin", label: "Margin", kind: "money", note: "Before GST" },
      { key: "marginPct", label: "Margin Share", kind: "percent" },
      { key: "discount", label: "Discount Off Retail", kind: "percent" },
      { key: "orders", label: "Orders Sent", kind: "count" },
      { key: "reply", label: "Average Reply Time", kind: "hours" },
      { key: "billed", label: "Billed", kind: "money", note: gst ? "Before GST" : undefined },
      { key: "open", label: "Open Lines", kind: "count" },
      { key: "backordered", label: "Back Ordered", kind: "count" },
    ],
    rows: rows.map((r) => ({
      id: r.supplierId,
      href: `/suppliers/${r.supplierId}`,
      sub: r.stockChecks ? `${r.stockChecks} stock ${r.stockChecks === 1 ? "check" : "checks"} sent` : undefined,
      cells: {
        supplier: r.name,
        items: r.g?.quantity ?? 0,
        cost: r.g?.costExGstCents ?? 0,
        sell: r.g?.sellExGstCents ?? 0,
        margin: r.g?.marginExGstCents ?? 0,
        marginPct: r.g?.marginBps ?? null,
        discount: r.g?.discountBps ?? null,
        orders: r.orders,
        reply: r.replyHours,
        billed: r.billed,
        open: r.open,
        backordered: r.backordered,
      },
    })),
    totals: {
      items: rows.reduce((s, r) => s + (r.g?.quantity ?? 0), 0),
      cost: rows.reduce((s, r) => s + (r.g?.costExGstCents ?? 0), 0),
      sell: rows.reduce((s, r) => s + (r.g?.sellExGstCents ?? 0), 0),
      margin: rows.reduce((s, r) => s + (r.g?.marginExGstCents ?? 0), 0),
      orders: rows.reduce((s, r) => s + r.orders, 0),
      billed: rows.reduce((s, r) => s + r.billed, 0),
      open: rows.reduce((s, r) => s + r.open, 0),
      backordered: rows.reduce((s, r) => s + r.backordered, 0),
    },
    empty: "No products were chosen and no requests were sent in this period.",
  };

  // Price changes in the period on products chosen for projects that are still running.
  const running = new Map(projects.filter((p) => p.stage !== "complete").map((p) => [p.id, p.name]));
  const live = selected.filter((i) => running.has(i.projectId));
  const variants = [...new Set(live.map((i) => i.variantId))];
  const changes = priceChanges(await snapshotsFor(input.studioId, variants), period);
  const changeTable: ReportTable = {
    key: "price-changes",
    title: "Price Changes on Running Projects",
    description: "Prices that changed in the period on products chosen for projects still running. Trade prices are compared where the supplier gives one, otherwise retail. Prices include GST.",
    columns: [
      { key: "product", label: "Product", kind: "text" },
      { key: "supplier", label: "Supplier", kind: "text" },
      { key: "projects", label: "Projects", kind: "text" },
      { key: "on", label: "Changed On", kind: "date" },
      { key: "was", label: "Was", kind: "money" },
      { key: "now", label: "Now", kind: "money" },
      { key: "change", label: "Change", kind: "percent" },
    ],
    rows: changes.map((c, i) => {
      const uses = live.filter((item) => item.variantId === c.variantId);
      const trade = c.wasTradeCents != null && c.nowTradeCents != null;
      return {
        id: `${c.variantId}-${i}`,
        sub: trade ? "Trade price" : "Retail price",
        cells: {
          product: uses[0]?.productName ?? "Product",
          supplier: uses[0]?.supplierName ?? "",
          projects: [...new Set(uses.map((u) => running.get(u.projectId) ?? ""))].filter(Boolean).join(", "),
          on: c.on,
          was: trade ? c.wasTradeCents : c.wasRetailCents,
          now: trade ? c.nowTradeCents : c.nowRetailCents,
          change: c.changeBps,
        },
      };
    }),
    empty: "No price changes in this period on products chosen for running projects.",
  };

  const sum = (list: typeof groups, pick: (g: (typeof groups)[number]) => number) => list.reduce((s, g) => s + pick(g), 0);
  const costNow = sum(groups, (g) => g.costExGstCents);
  const costBefore = sum(before, (g) => g.costExGstCents);
  const marginNow = sum(groups, (g) => g.marginExGstCents);
  const sellNow = sum(groups, (g) => g.sellExGstCents);
  const discount = groupItems(chosenIn(period), () => ({ key: "all", label: "" }))[0]?.discountBps ?? null;
  const replies = average(ordersNow.map((o) => (o.sentAt && o.firstReplyAt && o.firstReplyAt >= o.sentAt ? (o.firstReplyAt.getTime() - o.sentAt.getTime()) / HOUR : null)));
  const repliesBefore = average(sentIn(comparison).map((o) => (o.sentAt && o.firstReplyAt && o.firstReplyAt >= o.sentAt ? (o.firstReplyAt.getTime() - o.sentAt.getTime()) / HOUR : null)));
  const ordersCount = (range: DateRange) => sentIn(range).filter((o) => o.kind === "order").length;

  const figures: Figure[] = [
    { label: "Trade Cost Chosen", value: wholeMoney(costNow), sub: "Products chosen, before GST", delta: delta(costNow, costBefore), deltaKind: "percent", previous: wholeMoney(costBefore) },
    { label: "Margin on Them", value: wholeMoney(marginNow), sub: sellNow > 0 ? `${Number(((marginNow * 100) / sellNow).toFixed(1))}% of the client price` : "Before GST", upIsGood: true },
    { label: "Discount Off Retail", value: discount == null ? "None Yet" : `${Number((discount / 100).toFixed(1))}%`, sub: "Across products with a retail price" },
    { label: "Orders Sent", value: String(ordersCount(period)), sub: "Purchase orders", delta: delta(ordersCount(period), ordersCount(comparison)), deltaKind: "count", previous: String(ordersCount(comparison)) },
    { label: "Average Reply Time", value: replies == null ? "No Replies" : formatReply(replies), sub: "From sending to the first reply", delta: replies != null && repliesBefore != null ? delta(Math.round(replies), Math.round(repliesBefore)) : null, deltaKind: "percent", upIsGood: false },
    { label: "Back Ordered", value: String(supplierTable.totals?.backordered ?? 0), sub: `${supplierTable.totals?.open ?? 0} lines still open today` },
  ];

  const months = trendMonths(period.to < today ? period.to : today);
  const result: ReportResult = {
    headline: {
      ...figures[0],
      trend: sumByMonth(selected, (i) => brisbaneDate(i.chosenAt), (i) => (i.costCents == null ? 0 : splitGst(i.costCents, true).exGst * i.quantity), months),
      trendKind: "money",
      trendLabels: months.map((m) => m.label),
      note: groups[0] ? `Most with ${groups[0].label}` : undefined,
    },
    figures,
    tables: [supplierTable, changeTable],
  };
  return { ...result, chart: groups.map((g) => ({ key: g.key, label: g.label, value: g.costExGstCents })) };
}

function formatReply(hours: number) {
  if (hours < 1) return "Under an Hour";
  if (hours < 36) return `${Math.round(hours)} ${Math.round(hours) === 1 ? "Hour" : "Hours"}`;
  const days = hours / 24;
  return `${days >= 10 ? Math.round(days) : Number(days.toFixed(1))} Days`;
}
