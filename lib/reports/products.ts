import "server-only";
import { brisbaneDate, inRange, type DateRange } from "@/lib/finance/periods";
import { selectedItems, studioProjects } from "./data";
import { countByMonth, delta, foldGroups, groupItems, type GroupFigures, type PricedItem } from "./figures";
import { trendMonths } from "./periods";
import type { ReportTable } from "./table";
import type { Figure, ReportInput, ReportResult } from "./types";

// Products and Categories: the products chosen most often, spend and margin by category and by brand, the products
// that keep coming back across projects, and what clients pay against the retail price. A product counts in the
// period when it was added to the item it is chosen for.

const moneyColumns = [
  { key: "cost", label: "Trade Cost", kind: "money" as const, note: "Before GST" },
  { key: "sell", label: "Client Price", kind: "money" as const, note: "Before GST" },
  { key: "margin", label: "Margin", kind: "money" as const, note: "Before GST" },
  { key: "marginPct", label: "Margin Share", kind: "percent" as const },
  { key: "sellVsRetail", label: "Sold at Retail", kind: "percent" as const },
];
const moneyCells = (g: GroupFigures) => ({ cost: g.costExGstCents, sell: g.sellExGstCents, margin: g.marginExGstCents, marginPct: g.marginBps, sellVsRetail: g.sellVsRetailBps });

export async function productsReport(input: ReportInput) {
  const [selected, projects] = await Promise.all([selectedItems(input.studioId), studioProjects(input.studioId)]);
  const { period, comparison, today } = input;
  const chosenIn = (range: DateRange) => selected.filter((i) => inRange(brisbaneDate(i.chosenAt), range));
  const items = chosenIn(period);
  const projectName = new Map(projects.map((p) => [p.id, p.name]));

  const byProduct = groupItems(items, (i) => ({ key: i.productId, label: i.productName }));
  const firstOf = (productId: string) => items.find((i) => i.productId === productId) as PricedItem;
  const byCategory = groupItems(items, (i) => ({ key: (i.category ?? "").trim().toLowerCase() || "none", label: i.category?.trim() || "No Category" }));
  const byBrand = groupItems(items, (i) => ({ key: (i.brand ?? "").trim().toLowerCase() || "none", label: i.brand?.trim() || "No Brand" }));
  const repeat = byProduct.filter((g) => g.projects >= 2).sort((a, b) => b.projects - a.projects || b.quantity - a.quantity);

  const productTable: ReportTable = {
    key: "products",
    title: "Most Chosen Products",
    description: "The products chosen most often in the period, by how many items they were chosen for. Sold at Retail compares the client's price with the retail price: under 100% means clients paid less than retail.",
    columns: [{ key: "product", label: "Product", kind: "text" }, { key: "times", label: "Times Chosen", kind: "count" }, { key: "quantity", label: "Quantity", kind: "count" }, { key: "projects", label: "Projects", kind: "count" }, ...moneyColumns],
    rows: [...byProduct]
      .sort((a, b) => b.lines - a.lines || b.quantity - a.quantity || b.sellExGstCents - a.sellExGstCents)
      .slice(0, 50)
      .map((g) => {
        const first = firstOf(g.key);
        return { id: g.key, href: `/catalogue/${g.key}`, sub: [first.brand, first.supplierName].filter(Boolean).join(", "), cells: { product: g.label, times: g.lines, quantity: g.quantity, projects: g.projects, ...moneyCells(g) } };
      }),
    empty: "No products were chosen in this period.",
  };

  const groupTable = (key: string, title: string, label: string, groups: GroupFigures[], description: string): ReportTable => ({
    key,
    title,
    description,
    columns: [{ key: "name", label, kind: "text" }, { key: "quantity", label: "Items", kind: "count" }, { key: "projects", label: "Projects", kind: "count" }, ...moneyColumns],
    rows: groups.map((g) => ({ id: g.key, cells: { name: g.label, quantity: g.quantity, projects: g.projects, ...moneyCells(g) } })),
    totals: { quantity: groups.reduce((s, g) => s + g.quantity, 0), cost: groups.reduce((s, g) => s + g.costExGstCents, 0), sell: groups.reduce((s, g) => s + g.sellExGstCents, 0), margin: groups.reduce((s, g) => s + g.marginExGstCents, 0) },
    empty: "No products were chosen in this period.",
  });

  const repeatTable: ReportTable = {
    key: "repeat",
    title: "Used on Several Projects",
    description: "Products chosen for two or more projects in the period: the studio's favourites.",
    columns: [
      { key: "product", label: "Product", kind: "text" },
      { key: "projects", label: "Projects", kind: "count" },
      { key: "names", label: "Which Projects", kind: "text" },
      { key: "quantity", label: "Quantity", kind: "count" },
      { key: "marginPct", label: "Margin Share", kind: "percent" },
    ],
    rows: repeat.map((g) => ({
      id: g.key,
      href: `/catalogue/${g.key}`,
      sub: firstOf(g.key).supplierName,
      cells: { product: g.label, projects: g.projects, names: [...new Set(items.filter((i) => i.productId === g.key).map((i) => projectName.get(i.projectId) ?? ""))].filter(Boolean).join(", "), quantity: g.quantity, marginPct: g.marginBps },
    })),
    empty: "No product was chosen for more than one project in this period.",
  };

  const all = groupItems(items, () => ({ key: "all", label: "" }))[0];
  const lines = (range: DateRange) => chosenIn(range).length;
  const figures: Figure[] = [
    { label: "Items Chosen", value: String(items.length), sub: "Products chosen for items", delta: delta(items.length, lines(comparison)), deltaKind: "count", upIsGood: true, previous: String(lines(comparison)) },
    { label: "Different Products", value: String(byProduct.length), sub: `${repeat.length} used on several projects` },
    { label: "Top Category", value: byCategory[0]?.label ?? "None Yet", sub: byCategory[0] ? `${byCategory[0].quantity} items` : "No products chosen" },
    { label: "Margin Share", value: all?.marginBps == null ? "None Yet" : `${Number((all.marginBps / 100).toFixed(1))}%`, sub: "Of the client price, before GST", upIsGood: true },
    { label: "Sold at Retail", value: all?.sellVsRetailBps == null ? "None Yet" : `${Number((all.sellVsRetailBps / 100).toFixed(1))}%`, sub: "Client price against retail" },
  ];

  const months = trendMonths(period.to < today ? period.to : today);
  const result: ReportResult = {
    headline: { ...figures[0], trend: countByMonth(selected.map((i) => brisbaneDate(i.chosenAt)), months), trendLabels: months.map((m) => m.label), note: byCategory[0] ? `Most chosen: ${byCategory[0].label}` : undefined },
    figures,
    tables: [
      productTable,
      groupTable("categories", "By Category", "Category", byCategory, "Spend and margin for each product category, before GST."),
      groupTable("brands", "By Brand", "Brand", byBrand, "Spend and margin for each brand, before GST."),
      repeatTable,
    ],
  };
  return { ...result, categories: foldGroups(byCategory, 6) };
}
