// The dashboard's sections and the notes beside each tab. Pure, so the tab choice can be tested without a
// database: the page reads the data, and this decides what shows.

export const dashboardViews = ["today", "projects", "money", "studio"] as const;
export type DashboardView = (typeof dashboardViews)[number];

export const dashboardViewLabels: Record<DashboardView, string> = { today: "Today", projects: "Projects", money: "Money", studio: "Studio" };

/** The sections a person may open. Money is only for people who may see Finance (trade cost and margin). */
export function viewsFor(access: { seesMoney: boolean }): DashboardView[] {
  return dashboardViews.filter((v) => v !== "money" || access.seesMoney);
}

/** The section named in the address when the person may open it, otherwise Today. */
export function pickView(value: string | string[] | null | undefined, allowed: readonly DashboardView[]): DashboardView {
  const raw = Array.isArray(value) ? value[0] : value;
  const wanted = (raw ?? "").trim().toLowerCase();
  return (allowed as readonly string[]).includes(wanted) ? (wanted as DashboardView) : "today";
}

/** The address of a section. Today is the plain dashboard, so a bookmark of the dashboard always lands there. */
export function viewHref(view: DashboardView) {
  return view === "today" ? "/dashboard" : `/dashboard?view=${view}`;
}

/** The section before or after the current one for the arrow keys, wrapping round at the ends. Home and End jump to the ends. */
export function stepView(current: DashboardView, key: string, allowed: readonly DashboardView[]): DashboardView | null {
  const i = Math.max(0, allowed.indexOf(current));
  if (key === "ArrowRight") return allowed[(i + 1) % allowed.length];
  if (key === "ArrowLeft") return allowed[(i - 1 + allowed.length) % allowed.length];
  if (key === "Home") return allowed[0];
  if (key === "End") return allowed[allowed.length - 1];
  return null;
}

// ---------- Tab counts ----------

/** The quiet words beside a tab. Only when something needs action, so a calm studio sees plain tabs. */
export function tabNote(view: DashboardView, counts: { today: number; atRisk: number; overdueInvoices: number }): string | null {
  if (view === "today") return counts.today > 0 ? `${counts.today} to do` : null;
  if (view === "projects") return counts.atRisk > 0 ? `${counts.atRisk} at risk` : null;
  if (view === "money") return counts.overdueInvoices > 0 ? `${counts.overdueInvoices} overdue` : null;
  return null;
}
