// The tabs of the Finance area, and how older addresses map onto them. Pure, so it is unit tested.
//
// Finance used to be one long page with a link to each section (#owed, #bills, #payments and so on). Each section
// is now a tab of its own, kept in the address as ?tab=, so older links and bookmarks still land in the right place.

export type FinanceTab = "overview" | "profit-and-loss" | "margin" | "gst" | "money-in" | "money-out" | "trend";
export type FinanceTabKey = FinanceTab | "cash-flow" | "reminders";
export type MoneyInView = "owed" | "payments";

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
const legacy: Record<string, { tab: FinanceTab; view?: MoneyInView }> = {
  "margin-watch": { tab: "margin" },
  owed: { tab: "money-in", view: "owed" },
  payments: { tab: "money-in", view: "payments" },
  bills: { tab: "money-out" },
};

/** The tab, and the part of Money In, that an address asks for. Anything unknown is the overview. */
export function resolveFinanceTab(tab?: string | null, view?: string | null): { tab: FinanceTab; view: MoneyInView } {
  const key = (tab ?? "").trim().toLowerCase().replace(/^#/, "");
  const old = legacy[key];
  const resolved: FinanceTab = old ? old.tab : inPage.has(key) ? (key as FinanceTab) : "overview";
  const moneyView: MoneyInView = old?.view ?? (view === "payments" ? "payments" : "owed");
  return { tab: resolved, view: moneyView };
}

/** Where an old #anchor link should go now, as tab and view, or null when the anchor is not an old section. */
export function tabFromHash(hash: string): { tab: FinanceTab; view?: MoneyInView } | null {
  const key = hash.replace(/^#/, "").toLowerCase();
  if (!key) return null;
  if (legacy[key]) return legacy[key];
  return inPage.has(key) ? { tab: key as FinanceTab } : null;
}

/** The address of a tab on the Finance page, keeping the chosen period and anything else given. */
export function financeTabHref(tab: FinanceTab, keep: Record<string, string> = {}, view?: MoneyInView) {
  const query = new URLSearchParams(keep);
  query.delete("tab");
  query.delete("view");
  query.delete("all");
  if (tab !== "overview") query.set("tab", tab);
  if (tab === "money-in" && view === "payments") query.set("view", "payments");
  const text = query.toString();
  return text ? `/finance?${text}` : "/finance";
}
