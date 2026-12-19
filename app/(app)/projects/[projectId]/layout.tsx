import { Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { DesignerPicker } from "@/components/projects/workspace/designer-picker";
import { OnOverview, ProjectCrumbs, ProjectTabs, ProjectTitle, type ProjectGroup } from "@/components/projects/workspace/project-chrome";
import { WorkspaceBody } from "@/components/projects/workspace/workspace-body";
import { HelpIconLink } from "@/components/shell/page-header";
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
  const groups: ProjectGroup[] = [
    { key: "overview", label: "Overview", pages: [{ key: "overview", label: "Overview", description: "Where the project stands and what is next.", href: base, match: ["", "edit"] }] },
    {
      key: "design",
      label: "Design",
      pages: [
        { key: "rooms", label: "Rooms", description: "The rooms in the project and their schemes.", href: `${base}/rooms`, match: ["rooms", "schemes"], count: summary.rooms, countText: plural(summary.rooms, "room", "rooms") },
        { key: "selections", label: "Selections", description: "What each room needs and what has been chosen.", href: `${base}/schedule`, match: ["schedule"], count: summary.itemsToChoose, countText: plural(summary.itemsToChoose, "item to choose", "items to choose"), attention: true },
        { key: "inspiration", label: "Inspiration", description: "Reference pictures and ideas for the project.", href: `${base}/inspiration`, match: ["inspiration"] },
        { key: "moodboard", label: "Moodboard", description: "A board of pictures, finishes and notes.", href: `${base}/moodboard`, match: ["moodboard"] },
        { key: "plans", label: "Plans", description: "Floor plans and furniture layouts.", href: `${base}/plans`, match: ["plans"] },
        { key: "renders", label: "Renders", description: "Pictures of how each room will look.", href: `${base}/renders`, match: ["renders"] },
        { key: "finishes", label: "Finishes", description: "Paint, flooring, stone and fabric by room.", href: `${base}/finishes`, match: ["finishes"] },
        { key: "samples", label: "Samples", description: "Samples requested, received and returned.", href: `${base}/samples`, match: ["samples"] },
        { key: "fit", label: "Fit Check", description: "Whether each piece fits its room and the way in.", href: `${base}/fit`, match: ["fit"] },
      ],
    },
    {
      key: "client",
      label: "Client",
      pages: [
        { key: "presentations", label: "Presentations", description: "Design presentations to share with the client.", href: `${base}/presentations`, match: ["presentations"] },
        { key: "proposal", label: "Proposal", description: "The priced proposal and its approval.", href: `${base}/proposal`, match: ["proposal"] },
        { key: "variations", label: "Variations", description: "Changes to scope for the client to approve.", href: `${base}/variations`, match: ["variations"] },
        { key: "messages", label: "Messages", description: "The conversation with the client.", href: `${base}/messages`, match: ["messages"], count: summary.unreadMessages, countText: unreadText(summary.unreadMessages), attention: true },
        { key: "email", label: "Email", description: "Email about this project.", href: `${base}/mail`, match: ["mail"], count: unreadMail, countText: plural(unreadMail, "unread conversation", "unread conversations"), attention: true },
        { key: "meetings", label: "Meeting Notes", description: "Notes, decisions and actions from meetings.", href: `${base}/meetings`, match: ["meetings"] },
      ],
    },
    {
      key: "delivery",
      label: "Delivery",
      pages: [
        ...(showCosts ? [{ key: "ordering", label: "Ordering", description: "Purchase orders to suppliers.", href: `${base}/orders`, match: ["orders"] }] : []),
        { key: "receiving", label: "Receiving", description: "What has arrived, and any damage claims.", href: `${base}/receiving`, match: ["receiving"] },
        { key: "calendar", label: "Calendar", description: "Key dates, deliveries and visits.", href: `${base}/calendar`, match: ["calendar"] },
        { key: "visits", label: "Site Visits", description: "Measures, photos and notes from site.", href: `${base}/visits`, match: ["visits", "visit"] },
        { key: "alerts", label: "Price Alerts", description: "Price and stock changes on chosen products.", href: `${base}/alerts`, match: ["alerts"], count: openAlerts, countText: plural(openAlerts, "open alert", "open alerts"), attention: true },
      ],
    },
    {
      // The area is Budget, so it does not read the same as its first page, Money.
      key: "money",
      label: "Budget",
      pages: [
        ...(showCosts ? [{ key: "money", label: "Money", description: "Budget, invoices, payments and margin.", href: `${base}/money`, match: ["money"] }] : []),
        { key: "time", label: "Time", description: "Hours logged against the project.", href: `${base}/time`, match: ["time"] },
      ],
    },
    {
      key: "project",
      label: "Project",
      pages: [
        { key: "tasks", label: "Tasks", description: "What needs doing, by whom and when.", href: `${base}/tasks`, match: ["tasks"], count: openTasks, countText: plural(openTasks, "open task", "open tasks"), attention: true },
        { key: "documents", label: "Documents", description: "Contracts, drawings and other files.", href: `${base}/documents`, match: ["documents"], count: summary.documents, countText: plural(summary.documents, "document", "documents") },
        { key: "activity", label: "Activity", description: "Everything that has happened, newest first.", href: `${base}/activity`, match: ["activity"] },
      ],
    },
  ];

  return (
    // The navigation sits under the phone's top bar, and at the very top once the side menu shows instead. It is one
    // row on phones and tablets and two rows on wide screens, and the same height on every page.
    <div className="[--tabs-h:3rem] [--tabs-top:3.75rem] lg:[--tabs-h:5.75rem] lg:[--tabs-top:0px] lg:pointer-fine:[--tabs-h:5.25rem]">
      <header className="rise -mt-2 sm:-mt-5">
        <ProjectCrumbs base={base} name={project.name} />
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <ProjectTitle base={base} name={project.name} />
              <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", accentSolid[stageAccent[project.stage] ?? "slate"])}>{stageLabel(project.stage)} Stage</span>
            </div>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{[client ? client.name : "No client yet", project.siteAddress].filter(Boolean).join(", ")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Link href={`${base}/edit`} className="inline-flex h-9 items-center gap-2 rounded-full px-3.5 font-medium text-foreground ring-1 ring-foreground/15 transition-colors hover:bg-card hover:ring-foreground/30 pointer-coarse:h-11">
              <Pencil aria-hidden className="size-3.5" strokeWidth={1.8} />
              Edit Details
            </Link>
            <OnOverview base={base}>
              <HelpIconLink route="/projects/[projectId]" />
            </OnOverview>
          </div>
        </div>
        <ul aria-label="Key facts" className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm min-[480px]:flex min-[480px]:flex-wrap min-[480px]:items-stretch min-[480px]:gap-x-7">
          <li className="col-span-2 flex flex-col justify-between gap-0.5">
            <span className="text-xs text-muted-foreground">Designer</span>
            <DesignerPicker projectId={project.id} value={project.assignedTo} designers={designers} />
          </li>
          {facts.map((fact) => (
            <li key={fact.label} className="flex flex-col justify-between gap-0.5 min-[480px]:border-l min-[480px]:border-border/70 min-[480px]:pl-7">
              <span className="text-xs text-muted-foreground">{fact.label}</span>
              <span className="flex h-6 items-center font-medium tabular-nums text-foreground min-[480px]:pointer-coarse:h-11">{fact.value}</span>
            </li>
          ))}
          {health && health.health !== "unknown" ? (
            <li className="flex flex-col justify-between gap-0.5 min-[480px]:border-l min-[480px]:border-border/70 min-[480px]:pl-7">
              <span className="text-xs text-muted-foreground">Margin Health</span>
              <span className={cn("flex h-6 items-center font-medium min-[480px]:pointer-coarse:h-11", health.health === "above_target" ? "text-foreground" : "text-destructive")}>
                {marginHealthLabels[health.health]}
                <span className="sr-only">
                  , {marginPercent(health.marginBps)} against a target of {marginPercent(health.targetBps)}
                </span>
              </span>
            </li>
          ) : null}
        </ul>
      </header>

      <ProjectTabs base={base} groups={groups} />

      <WorkspaceBody base={base}>{children}</WorkspaceBody>
    </div>
  );
}
