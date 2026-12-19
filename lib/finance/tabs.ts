// The tabs of the Finance area, and how older addresses map onto them. Pure, so it is unit tested.
//
// Finance used to be one long page with a link to each section (#owed, #bills, #payments and so on). Each section
// is now a tab of its own, kept in the address as ?tab=, so older links and bookmarks still land in the right place.

export type FinanceTab = "overview" | "profit-and-loss" | "margin" | "gst" | "money-in" | "money-out" | "trend";
export type FinanceTabKey = FinanceTab | "cash-flow" | "reminders";
export type MoneyInView = "owed" | "payments";
// Money Out has two views too: supplier bills to pay, and deposits and balances owed on purchase orders.
export type MoneyOutView = "bills" | "supplier-payments";

export const financeTabs: { key: FinanceTabKey; label: string; href?: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "profit-and-loss", label: "Profit and Loss" },
  { key: "margin", label: "Margin" },
  { key: "gst", label: "GST and BAS" },
  { key: "money-in", label: "Money In" },
  { key: "money-out", label: "Money Out" },
  { key: "trend", label: "Trend" },
  { key: "cash-flow", label: "Cash Flow", href: "/finance/cash-flow" },
  { key: "reminders", label: "Reminders", href: "/finance/reminders" },
];

const inPage = new Set<string>(["overview", "profit-and-loss", "margin", "gst", "money-in", "money-out", "trend"]);

// Old section names, from the ?tab= value or the #anchor, and where each one lives now.
// Supplier Payments was a page of its own at /supplier-payments, and is now a view of Money Out.
const legacy: Record<string, { tab: FinanceTab; view?: MoneyInView; out?: MoneyOutView }> = {
  "margin-watch": { tab: "margin" },
  owed: { tab: "money-in", view: "owed" },
  payments: { tab: "money-in", view: "payments" },
  bills: { tab: "money-out", out: "bills" },
  "supplier-payments": { tab: "money-out", out: "supplier-payments" },
};

/** The tab, and the view within Money In and Money Out, that an address asks for. Anything unknown is the overview. */
export function resolveFinanceTab(tab?: string | null, view?: string | null): { tab: FinanceTab; view: MoneyInView; out: MoneyOutView } {
  const key = (tab ?? "").trim().toLowerCase().replace(/^#/, "");
  const old = legacy[key];
  const resolved: FinanceTab = old ? old.tab : inPage.has(key) ? (key as FinanceTab) : "overview";
  const moneyView: MoneyInView = old?.view ?? (view === "payments" ? "payments" : "owed");
  const outView: MoneyOutView = old?.out ?? (view === "supplier-payments" ? "supplier-payments" : "bills");
  return { tab: resolved, view: moneyView, out: outView };
}

/** Where an old #anchor link should go now, as tab and view, or null when the anchor is not an old section. */
export function tabFromHash(hash: string): { tab: FinanceTab; view?: MoneyInView | MoneyOutView } | null {
  const key = hash.replace(/^#/, "").toLowerCase();
  if (!key) return null;
  const old = legacy[key];
  if (old) return old.out === "supplier-payments" ? { tab: old.tab, view: old.out } : old.view ? { tab: old.tab, view: old.view } : { tab: old.tab };
  return inPage.has(key) ? { tab: key as FinanceTab } : null;
}

/** The address of a tab on the Finance page, keeping the chosen period and anything else given. */
export function financeTabHref(tab: FinanceTab, keep: Record<string, string> = {}, view?: MoneyInView | MoneyOutView) {
  const query = new URLSearchParams(keep);
  query.delete("tab");
  query.delete("view");
  query.delete("all");
  if (tab !== "overview") query.set("tab", tab);
  if (tab === "money-in" && view === "payments") query.set("view", "payments");
  if (tab === "money-out" && view === "supplier-payments") query.set("view", "supplier-payments");
  const text = query.toString();
  return text ? `/finance?${text}` : "/finance";
}
