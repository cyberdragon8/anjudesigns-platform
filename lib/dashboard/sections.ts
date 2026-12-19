import type { InboxItem } from "@/lib/inbox/group";
import type { AttentionItem } from "@/lib/tasks/attention-items";

// The dashboard's sections and the order of the Today list. Pure, so the tab choice and the order can be tested
// without a database: the page reads the data, and this decides what goes where.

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

// ---------- Today ----------

export type TodayGroupKey = "needsYou" | "due" | "planning" | "waiting";

export const todayGroupLabels: Record<TodayGroupKey, string> = {
  needsYou: "Needs You",
  due: "Overdue and Due Today",
  planning: "Order By and At Risk",
  waiting: "Waiting on Others",
};

/** Which Today list an attention item belongs in. Kinds the list does not know yet are left out rather than guessed. */
export function todayGroupOf(item: Pick<AttentionItem, "kind">): Exclude<TodayGroupKey, "needsYou"> | null {
  // Read as a plain string, so kinds added by the planning work (at_risk, order_by) sort here whether or not they exist yet.
  const kind: string = item.kind;
  if (kind === "overdue" || kind === "today") return "due";
  if (kind === "at_risk" || kind === "order_by") return "planning";
  if (kind === "approval" || kind === "supplier") return "waiting";
  return null;
}

// Within a list: overdue before due today, at risk before to order. Then whatever has waited longest.
const kindRank: Record<string, number> = { overdue: 0, today: 1, at_risk: 0, order_by: 1, approval: 0, supplier: 1 };

export type TodayGroups = { needsYou: InboxItem[]; due: AttentionItem[]; planning: AttentionItem[]; waiting: AttentionItem[] };

/** Inbox kinds that wait on someone in the studio: replies, comments, approvals, signatures, enquiries and supplier answers. */
export const needsYouKinds: readonly InboxItem["kind"][] = ["enquiry", "message", "mail", "comment", "decision", "signature", "supplier"];

/** Whether an inbox item asks something of the studio, rather than simply reporting finished work. Anything late or gone wrong counts. */
export function asksForAction(item: Pick<InboxItem, "kind" | "problem">) {
  return Boolean(item.problem) || needsYouKinds.includes(item.kind);
}

/**
 * The Today lists in priority order: what other people have sent (Needs You), overdue and due today tasks, order
 * by dates and deliveries at risk, then what is waiting on clients and suppliers. An overdue task shows once: in
 * its own list, not again under Needs You.
 */
export function todayGroups(input: { inbox: InboxItem[]; attention: AttentionItem[] }): TodayGroups {
  const listed = new Set(input.attention.filter((a) => todayGroupOf(a) === "due").map((a) => a.id));
  const needsYou = input.inbox.filter((item) => asksForAction(item) && !(item.id.startsWith("task-overdue:") && listed.has(`task:${item.id.slice("task-overdue:".length)}`)));
  const groups: TodayGroups = { needsYou, due: [], planning: [], waiting: [] };
  for (const item of input.attention) {
    const key = todayGroupOf(item);
    if (key) groups[key].push(item);
  }
  for (const key of ["due", "planning", "waiting"] as const) groups[key].sort((a, b) => (kindRank[a.kind] ?? 9) - (kindRank[b.kind] ?? 9) || b.days - a.days || a.title.localeCompare(b.title));
  return groups;
}

/** The lists that have something in them, in the order they show. Empty means the person is up to date. */
export function todayOrder(groups: TodayGroups): TodayGroupKey[] {
  return (["needsYou", "due", "planning", "waiting"] as const).filter((key) => groups[key].length > 0);
}

/** How many things wait on the person today, for the quiet count on the Today tab. */
export function todayCount(groups: TodayGroups) {
  return groups.needsYou.length + groups.due.length + groups.planning.length + groups.waiting.length;
}

// ---------- Tab counts ----------

/** The quiet words beside a tab. Only when something needs action, so a calm studio sees plain tabs. */
export function tabNote(view: DashboardView, counts: { today: number; atRisk: number; overdueInvoices: number }): string | null {
  if (view === "today") return counts.today > 0 ? `${counts.today} to do` : null;
  if (view === "projects") return counts.atRisk > 0 ? `${counts.atRisk} at risk` : null;
  if (view === "money") return counts.overdueInvoices > 0 ? `${counts.overdueInvoices} overdue` : null;
  return null;
}
