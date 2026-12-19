import { Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { DesignerPicker } from "@/components/projects/workspace/designer-picker";
import { OnOverview, ProjectCrumbs, ProjectTabs, ProjectTitle, type ProjectTab } from "@/components/projects/workspace/project-chrome";
import { HelpLink } from "@/components/shell/page-header";
import { Pill } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { getMarginSettings } from "@/lib/finance/margin-guard";
import { formatDate } from "@/lib/format";
import { unreadProjectMailCount } from "@/lib/mail/queries";
import { projectTitles } from "@/lib/metadata";
import { projectNameForTitle } from "@/lib/metadata/records";
import { unreadText } from "@/lib/messages/unread";
import { assessMargin, marginHealthLabels, marginPercent } from "@/lib/pricing/guardrail";
import { formatMoney } from "@/lib/pricing/money";
import { listDesigners } from "@/lib/projects/designers";
import { loadProject } from "@/lib/projects/load";
import { loadWorkspaceSummary, projectSchedule } from "@/lib/projects/workspace";
import { scheduleMarginLines } from "@/lib/selection/margin-lines";
import { countOpenAlerts } from "@/lib/sourcing/alerts-server";
import { countOpenTasks } from "@/lib/tasks/queries";
import { accentSolid, stageAccent } from "@/lib/ui/accents";
import { cn } from "@/lib/utils";
import { stageLabel } from "@/lib/validation/projects";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

// Every page of a project is titled with the project's name first, such as "Project Name: Selections". The
// project is read once for the request and shared with the page. When there is no project to name, each page
// keeps its plain title.
export async function generateMetadata({ params }: LayoutProps<"/projects/[projectId]">): Promise<Metadata> {
  const name = await projectNameForTitle(params);
  return name ? projectTitles(name) : {};
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Every project page sits inside this: a compact header with the project's key facts, then a bar of tabs that
 * stays in view while scrolling. Each tab is its own page, so a long project never has to be one long screen.
 */
export default async function ProjectLayout({ children, params }: LayoutProps<"/projects/[projectId]">) {
  const { ctx, project, client } = await loadProject(params);
  const showCosts = can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.view_costs");
  // The counts on the Email and Price Alerts tabs are extras: a problem reading one never stops the project showing.
  const [summary, designers, openAlerts, unreadMail, openTasks] = await Promise.all([
    loadWorkspaceSummary(ctx.studio.id, project.id, project.gstInclusive),
    listDesigners(ctx.studio.id),
    countOpenAlerts(ctx.studio.id, project.id).catch(() => 0),
    unreadProjectMailCount(ctx.studio.id, ctx.user.id, project.id).catch(() => 0),
    countOpenTasks(ctx.studio.id, project.id).catch(() => 0),
  ]);
  const base = `/projects/${project.id}`;
  // Margin health against the project's target and the studio's guardrails, for people allowed to see costs.
  const health = showCosts
    ? await Promise.all([projectSchedule(ctx.studio.id, project.id), getMarginSettings(ctx.studio.id)])
        .then(([schedule, guardrails]) => assessMargin(scheduleMarginLines(schedule), { targetBps: project.targetMarginBps, warnBelowBps: guardrails.warnBelowBps, blockBelowBps: guardrails.blockBelowBps }))
        .catch(() => null)
    : null;

  // Trade cost and margin are only for people allowed to see costs. Clients never reach project pages at all.
  const facts = [
    { label: "Budget", value: project.budgetCents == null ? "Not set" : formatMoney(project.budgetCents) },
    { label: "Selected", value: formatMoney(summary.selectedCents) },
    ...(showCosts ? [{ label: "Margin", value: formatMoney(summary.marginCents) }] : []),
    { label: "Target Date", value: project.targetDate ? formatDate(project.targetDate) : "Not set" },
  ];

  // Ordering and Money show trade cost, so they are only for people allowed to see costs.
  const tabs: ProjectTab[] = [
    { key: "overview", label: "Overview", href: base, match: ["", "edit"] },
    { key: "tasks", label: "Tasks", href: `${base}/tasks`, match: ["tasks"], count: openTasks, countText: plural(openTasks, "open task", "open tasks") },
    { key: "rooms", label: "Rooms", href: `${base}/rooms`, match: ["rooms", "schemes"], count: summary.rooms, countText: plural(summary.rooms, "room", "rooms") },
    { key: "selections", label: "Selections", href: `${base}/schedule`, match: ["schedule"], count: summary.itemsToChoose, countText: plural(summary.itemsToChoose, "item to choose", "items to choose") },
    { key: "inspiration", label: "Inspiration", href: `${base}/inspiration`, match: ["inspiration", "moodboard"] },
    { key: "plans", label: "Plans", href: `${base}/plans`, match: ["plans"] },
    { key: "renders", label: "Renders", href: `${base}/renders`, match: ["renders"] },
    { key: "presentations", label: "Presentations", href: `${base}/presentations`, match: ["presentations"] },
    { key: "proposal", label: "Proposal", href: `${base}/proposal`, match: ["proposal"] },
    ...(showCosts ? [{ key: "ordering", label: "Ordering", href: `${base}/orders`, match: ["orders"] }] : []),
    { key: "receiving", label: "Receiving", href: `${base}/receiving`, match: ["receiving"] },
    ...(showCosts ? [{ key: "money", label: "Money", href: `${base}/money`, match: ["money"] }] : []),
    { key: "time", label: "Time", href: `${base}/time`, match: ["time"] },
    { key: "variations", label: "Variations", href: `${base}/variations`, match: ["variations"] },
    { key: "email", label: "Email", href: `${base}/mail`, match: ["mail"], count: unreadMail, countText: plural(unreadMail, "unread conversation", "unread conversations"), tone: "brand" },
    { key: "messages", label: "Messages", href: `${base}/messages`, match: ["messages"], count: summary.unreadMessages, countText: unreadText(summary.unreadMessages), tone: "brand" },
    { key: "activity", label: "Activity", href: `${base}/activity`, match: ["activity"] },
  ];
  // Less used parts: dates and meetings first, then sourcing, then the project's files.
  const more: ProjectTab[] = [
    { key: "calendar", label: "Calendar", href: `${base}/calendar`, match: ["calendar"] },
    { key: "visits", label: "Site Visits", href: `${base}/visits`, match: ["visits", "visit"] },
    { key: "meetings", label: "Meeting Notes", href: `${base}/meetings`, match: ["meetings"] },
    { key: "finishes", label: "Finishes", href: `${base}/finishes`, match: ["finishes"] },
    { key: "samples", label: "Samples", href: `${base}/samples`, match: ["samples"] },
    { key: "fit", label: "Fit Check", href: `${base}/fit`, match: ["fit"] },
    { key: "alerts", label: "Price Alerts", href: `${base}/alerts`, match: ["alerts"], count: openAlerts, countText: plural(openAlerts, "open alert", "open alerts"), tone: "brand" },
    { key: "documents", label: "Documents", href: `${base}/documents`, match: ["documents"], count: summary.documents, countText: plural(summary.documents, "document", "documents") },
  ];

  return (
    // The tab bar sits under the phone's top bar, and at the very top once the side menu shows instead.
    <div className="[--tabs-h:3rem] [--tabs-top:3.75rem] lg:[--tabs-top:0px] pointer-fine:[--tabs-h:2.75rem]">
      <header className="rise">
        <ProjectCrumbs base={base} name={project.name} />
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <ProjectTitle base={base} name={project.name} />
              <span className={cn("inline-flex items-center rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap", accentSolid[stageAccent[project.stage] ?? "slate"])}>{stageLabel(project.stage)} Stage</span>
            </div>
            <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{[client ? client.name : "No client yet", project.siteAddress].filter(Boolean).join(", ")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <Link href={`${base}/edit`} className="inline-flex h-10 items-center gap-2 rounded-full bg-foreground px-4 font-medium text-background transition-opacity hover:opacity-90 pointer-coarse:h-11">
              <Pencil aria-hidden className="size-3.5" strokeWidth={1.8} />
              Edit Details
            </Link>
            <OnOverview base={base}>
              <HelpLink route="/projects/[projectId]" />
            </OnOverview>
          </div>
        </div>
        <ul aria-label="Key facts" className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-1.5 text-sm">
          <li className="flex items-center gap-2">
            <span className="text-muted-foreground">Designer</span>
            <DesignerPicker projectId={project.id} value={project.assignedTo} designers={designers} />
          </li>
          {facts.map((fact) => (
            <li key={fact.label} className="flex items-baseline gap-1.5">
              <span className="text-muted-foreground">{fact.label}</span>
              <span className="font-medium text-foreground">{fact.value}</span>
            </li>
          ))}
          {health && health.health !== "unknown" ? (
            <li className="flex items-center gap-1.5">
              <span className="text-muted-foreground">Margin Health</span>
              {health.health === "above_target" ? <span className="font-medium text-foreground">{marginHealthLabels[health.health]}</span> : <Pill tone="warn">{marginHealthLabels[health.health]}</Pill>}
              <span className="sr-only">
                {marginPercent(health.marginBps)} against a target of {marginPercent(health.targetBps)}
              </span>
            </li>
          ) : null}
        </ul>
      </header>

      <ProjectTabs base={base} tabs={tabs} more={more} />

      {/* Always at least a screen tall, so a short page or the loading placeholder cannot shrink the page and
          pull the pinned tab bar up and down while moving between tabs. */}
      <div className="min-h-dvh">{children}</div>
    </div>
  );
}
