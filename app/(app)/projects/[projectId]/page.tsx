import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { PlanningStatus } from "@/components/planning/planning-status";
import { ActivityTimeline } from "@/components/projects/activity-timeline";
import { KeyNumbers, NextStepPanel, StageBar, WaitingPanel, type KeyNumber, type OverviewSection } from "@/components/projects/overview";
import { SetupChecklist } from "@/components/projects/setup-checklist";
import { ClampedText } from "@/components/projects/workspace/clamped-text";
import { HashRedirect } from "@/components/projects/workspace/hash-redirect";
import { Panel } from "@/components/ui/panel";
import { OpenTasksPanel, WeeklySummaryCard } from "@/components/weekly/weekly-summary-card";
import { can } from "@/lib/auth/permissions";
import { formatDate } from "@/lib/format";
import { nameForTitle, SITE_NAME } from "@/lib/metadata";
import { projectNameForTitle } from "@/lib/metadata/records";
import { formatMoney } from "@/lib/pricing/money";
import { loadProjectActivity } from "@/lib/projects/activity";
import { loadProject } from "@/lib/projects/load";
import { daysBetween, overviewNextStep, phaseFor, waitingOnYou } from "@/lib/projects/overview";
import { loadOverview } from "@/lib/projects/overview-data";
import { loadWorkspaceSummary } from "@/lib/projects/workspace";
import { checklistFacts } from "@/lib/setup/queries";
import { checklistState } from "@/lib/setup/wizard";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

// The overview is titled with the project's name alone, to match its heading.
export async function generateMetadata({ params }: { params: Promise<{ projectId: string }> }): Promise<Metadata> {
  const name = await projectNameForTitle(params);
  return { title: name ? { absolute: `${nameForTitle(name, "Project")} | ${SITE_NAME}` } : "Project" };
}

// How many activity entries the overview shows before pointing to the Activity page.
const RECENT = 5;

const linkClass = "inline-flex min-h-11 items-center text-sm font-medium underline decoration-foreground/25 underline-offset-4 transition-colors hover:decoration-foreground pointer-fine:min-h-0";

function targetNote(today: string, target: string | null) {
  if (!target) return undefined;
  const days = daysBetween(today, target);
  if (days === 0) return "Today";
  if (days > 0) return days === 1 ? "In 1 day" : `In ${days} days`;
  return days === -1 ? "1 day ago" : `${-days} days ago`;
}

/**
 * A project's front page: where it is up to, the one thing to do next, and what is waiting on the studio. Changing
 * the project's details is under Project, Details; the budget breakdown is on the Budget page.
 */
export default async function ProjectOverviewPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const showCosts = can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.view_costs");
  const base = `/projects/${project.id}`;
  const summary = await loadWorkspaceSummary(ctx.studio.id, project.id, project.gstInclusive);
  const [overview, activity, setupFacts] = await Promise.all([
    loadOverview(ctx.studio.id, ctx.user.id, project, { canSeeCosts: showCosts, unreadMessages: summary.unreadMessages }),
    loadProjectActivity(ctx.studio.id, project.id, { limit: RECENT, canSeeCosts: showCosts }),
    // The setup checklist never stops the overview loading.
    checklistFacts(ctx.studio.id, project).catch(() => null),
  ]);
  const { facts, waiting, today } = overview;
  const checklist = setupFacts && !setupFacts.dismissed ? checklistState(setupFacts, base, project.clientId ? `/clients/${project.clientId}` : `${base}/edit`) : null;
  const dates = project.startDate || project.targetDate ? `${formatDate(project.startDate)} to ${formatDate(project.targetDate)}` : "No dates set";

  const budget = project.budgetCents;
  const used = budget ? Math.round((summary.selectedCents / budget) * 100) : null;
  const numbers: KeyNumber[] = [
    { label: "Budget", value: budget == null ? "Not Set" : formatMoney(budget), note: budget == null ? undefined : project.gstInclusive ? "Including GST" : "Before GST" },
    { label: "Selected Spend", value: formatMoney(summary.selectedCents), note: used == null ? undefined : `${used}% of the budget`, tone: used != null && used > 100 ? "warn" : undefined },
    ...(showCosts ? [{ label: "Margin", value: formatMoney(summary.marginCents), note: "Before GST" }] : []),
    { label: "Target Completion", value: project.targetDate ? formatDate(project.targetDate) : "Not Set", note: targetNote(today, project.targetDate) },
    ...(overview.deliveries ? [{ label: "Deliveries", value: overview.deliveries }] : []),
  ];

  // The page is a list of sections in order. A section with nothing to show is left out.
  const sections: OverviewSection[] = [
    { key: "stage", node: <StageBar phase={phaseFor(project.stage, facts.deliveries.complete)} dates={dates} changeHref={`${base}/settings`} /> },
    // Where the project's status line (On Track or At Risk) and its next deadlines go.
    { key: "status", node: <PlanningStatus studioId={ctx.studio.id} projectId={project.id} /> },
    { key: "next", node: <NextStepPanel step={overviewNextStep(facts)} /> },
    { key: "setup", node: checklist && !checklist.allDone ? <SetupChecklist projectId={project.id} items={checklist.items} done={checklist.done} /> : null },
    {
      key: "now",
      node: (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <WaitingPanel rows={waitingOnYou(project.id, waiting)} />
          <KeyNumbers numbers={numbers} moreHref={`${base}/budget`} />
        </div>
      ),
    },
    {
      key: "more",
      node: (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div className="grid min-w-0 gap-5">
          <div data-guide="project.brief">
            <Panel
              title="Brief"
              action={
                <Link href={`${base}/brief`} className={linkClass}>
                  Open Brief
                </Link>
              }
            >
              {project.brief ? <ClampedText text={project.brief} lines={4} /> : <p className="text-muted-foreground">No brief yet. Write what the client wants, in their own words.</p>}
            </Panel>
          </div>
          <Panel
            id="activity"
            title="Activity"
            description="The latest on this project, newest first."
            action={
              activity.more ? (
                <Link href={`${base}/activity`} className={linkClass}>
                  Show All
                </Link>
              ) : undefined
            }
          >
            <ActivityTimeline items={activity.items} />
          </Panel>
          </div>
          <div className="grid min-w-0 gap-5">
            <WeeklySummaryCard studioId={ctx.studio.id} projectId={project.id} />
            <OpenTasksPanel studioId={ctx.studio.id} projectId={project.id} />
          </div>
        </div>
      ),
    },
  ];

  return (
    <>
      <HashRedirect routes={{ "#messages": `${base}/messages`, "#rooms": `${base}/rooms`, "#finishes": `${base}/finishes` }} />
      <div className="grid gap-6">
        {sections
          .filter((s) => s.node)
          .map((s) => (
            <Fragment key={s.key}>{s.node}</Fragment>
          ))}
      </div>
    </>
  );
}
