import { can, type Action, type Actor } from "@/lib/auth/permissions";
import type { Accent } from "@/lib/ui/accents";

// Every report in the Reports section, in the order the hub lists them, with who may open each. Money reports
// need "projects.view_costs". Team Workload is for studio admins. Clients never reach any of them.

export type ReportSlug = "studio-performance" | "projects" | "suppliers-and-spend" | "products-and-categories" | "client-decisions" | "team-workload" | "ai-usage" | "leads-and-proposals";

export type ReportDefinition = {
  slug: ReportSlug;
  title: string;
  // The question the report answers, in the studio's words. Shown on the hub card and under the title.
  question: string;
  permission: Action;
  accent: Accent;
  icon: "trending-up" | "folder-kanban" | "truck" | "sofa" | "thumbs-up" | "users" | "sparkles" | "user-plus";
  // A report that is planned but not built yet. The hub shows nothing for it until it is ready.
  ready: boolean;
};

export const reports: ReportDefinition[] = [
  { slug: "studio-performance", title: "Studio Performance", question: "How much are we earning, what are we keeping, and is cash coming in?", permission: "projects.view_costs", accent: "slate", icon: "trending-up", ready: true },
  { slug: "projects", title: "Projects", question: "Which projects are on budget, on margin and on time, and where does the time go?", permission: "projects.view_costs", accent: "clay", icon: "folder-kanban", ready: true },
  { slug: "suppliers-and-spend", title: "Suppliers and Spend", question: "Who do we spend the most with, what do we make on them, and how quickly do they answer?", permission: "projects.view_costs", accent: "ochre", icon: "truck", ready: true },
  { slug: "products-and-categories", title: "Products and Categories", question: "What do we choose most often, and which categories and brands earn the best margin?", permission: "projects.view_costs", accent: "sage", icon: "sofa", ready: true },
  { slug: "client-decisions", title: "Client Decisions", question: "How quickly do clients look and decide, and what is still waiting on them?", permission: "projects.manage", accent: "plum", icon: "thumbs-up", ready: true },
  { slug: "team-workload", title: "Team Workload", question: "Who is working on what, and how much each person is getting through?", permission: "studio.manage_team", accent: "olive", icon: "users", ready: true },
  { slug: "ai-usage", title: "AI Usage", question: "What is the AI doing for the studio each month?", permission: "projects.manage", accent: "plum", icon: "sparkles", ready: true },
  // Fed by the leads and proposals work, which adds its own tables. Not built yet, so it never shows.
  { slug: "leads-and-proposals", title: "Leads and Proposals", question: "Where do new clients come from, and how many proposals turn into projects?", permission: "projects.view_costs", accent: "clay", icon: "user-plus", ready: false },
];

export const getReport = (slug: string) => reports.find((r) => r.slug === slug && r.ready);

// The reports this person may open, ready ones only. Clients get none, whatever the matrix says.
export function reportsFor(actor: Actor & { role?: string | null }): ReportDefinition[] {
  if (actor.role === "client") return [];
  return reports.filter((r) => r.ready && can(actor, r.permission));
}

// Whether this person may see the Reports section at all.
export const canSeeReports = (actor: Actor & { role?: string | null }) => actor.role !== "client" && can(actor, "projects.manage");
