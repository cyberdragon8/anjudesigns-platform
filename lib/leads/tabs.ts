import { resolveTab, tabHref } from "@/lib/section/tabs";
import type { LeadStatus } from "./pipeline";

// The tabs of the Leads page: an overview, every lead on the board, then one tab per stage. Pure, unit tested.
// The board used to be the whole page, with ?view=list for the list. Those addresses now open All Leads.

export type LeadTab = "overview" | "all" | "new" | "drafted" | "sent" | "signed" | "lost";
export const leadTabs: readonly LeadTab[] = ["overview", "all", "new", "drafted", "sent", "signed", "lost"];

export const leadTabStatus: Record<Exclude<LeadTab, "overview" | "all">, LeadStatus> = { new: "new", drafted: "proposal_drafted", sent: "proposal_sent", signed: "signed", lost: "lost" };

const legacy: Record<string, LeadTab> = { board: "all", list: "all", proposal_drafted: "drafted", proposal_sent: "sent", "proposal-drafted": "drafted", "proposal-sent": "sent", won: "signed" };

/** The tab and the All Leads view an address asks for. An old ?view=list or ?view=board opens All Leads. */
export function resolveLeadTab(tab?: string | null, view?: string | null): { tab: LeadTab; view: "board" | "list" } {
  const resolved = tab ? resolveTab(tab, leadTabs, legacy) : view === "list" || view === "board" ? "all" : "overview";
  return { tab: resolved, view: view === "list" ? "list" : "board" };
}

/** The address of a tab. All Leads keeps the list view when it is chosen. */
export function leadTabHref(tab: LeadTab, view?: "board" | "list"): string {
  return tabHref("/leads", tab, leadTabs, { view: tab === "all" && view === "list" ? "list" : undefined });
}
