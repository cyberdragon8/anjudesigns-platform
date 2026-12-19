import { Check, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { DashboardTabs, type DashboardTab } from "@/components/dashboard/dashboard-tabs";
import { DashCard } from "@/components/dashboard/parts";
import { MoneySection } from "@/components/dashboard/money-section";
import { ProjectsSection } from "@/components/dashboard/projects-section";
import { StudioSection } from "@/components/dashboard/studio-section";
import { TodaySection } from "@/components/dashboard/today-section";
import { HelpTip } from "@/components/help-tip";
import { ClientHome } from "@/components/portal/client-home";
import { HelpLink } from "@/components/shell/page-header";
import { can, roleLabels } from "@/lib/auth/permissions";
import { requireContext } from "@/lib/auth/session";
import { studioActivity } from "@/lib/dashboard/activity";
import { boardGroups } from "@/lib/dashboard/board";
import { dashboardInsights } from "@/lib/dashboard/insights";
import { projectsBoard } from "@/lib/dashboard/projects-board";
import { dashboardViewLabels, pickView, tabNote, todayCount, todayGroups, viewsFor } from "@/lib/dashboard/sections";
import { studioFigures } from "@/lib/dashboard/studio-figures";
import { firstEvents, upcoming } from "@/lib/dashboard/upcoming";
import { nextFourWeeksCash } from "@/lib/finance/cashflow-queries";
import { brisbaneDate } from "@/lib/finance/periods";
import { inboxFeed } from "@/lib/inbox/feed";
import { studioOverview } from "@/lib/studio/overview";
import { setupSteps } from "@/lib/studio/setup";
import { needsAttention } from "@/lib/tasks/attention";
import { canUseTasks } from "@/lib/tasks/permissions";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Dashboard" };

const zone = "Australia/Brisbane";
function greeting(now: Date) {
  const hour = Number(new Intl.DateTimeFormat("en-AU", { hour: "numeric", hourCycle: "h23", timeZone: zone }).format(now));
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

// The dashboard in four sections with tabs across the top: Today (what needs doing now), Projects, Money (for
// people who may see Finance) and Studio. Every section is read here, so switching tabs is instant; the address
// keeps the open section as ?view=, so it can be bookmarked.
export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  const ctx = await requireContext();
  const actor = { platformRole: ctx.user.platformRole, role: ctx.role };
  const firstName = ctx.user.name.split(" ")[0];
  const now = new Date();
  const today = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "long", timeZone: zone }).format(now);

  // Clients land here after signing in, so they see their home straight away.
  if (ctx.role === "client") return <ClientHome ctx={ctx} basePath="/portal" />;

  const isStudio = can(actor, "projects.manage");
  const seesCosts = can(actor, "projects.view_costs");
  // Money is for the people who may open Finance.
  const views = viewsFor({ seesMoney: isStudio && seesCosts });
  const view = pickView((await searchParams).view, views);
  const todayIso = brisbaneDate(now);
  const [overview, steps, feed, insights, activity, attention, cash, board, extra] = await Promise.all([
    isStudio ? studioOverview(ctx.studio.id) : null,
    can(actor, "studio.manage_branding") ? setupSteps(ctx.studio.id) : [],
    isStudio ? inboxFeed(ctx, { limit: 12, now }) : null,
    isStudio ? dashboardInsights(ctx.studio.id, actor, now) : null,
    isStudio ? studioActivity(ctx.studio.id, { limit: 8, canSeeCosts: seesCosts }) : null,
    // What is late or due today. A problem reading it never stops the dashboard: those lists are simply left out.
    isStudio && canUseTasks(actor)
      ? needsAttention(ctx, { now }).catch((error) => {
          console.error("Needs Attention failed", error instanceof Error ? error.message : error);
          return null;
        })
      : null,
    // Cash expected in and out, only for people who see costs.
    isStudio && seesCosts
      ? nextFourWeeksCash(ctx.studio.id).catch((error) => {
          console.error("Next Four Weeks failed", error instanceof Error ? error.message : error);
          return null;
        })
      : null,
    isStudio ? projectsBoard(ctx.studio.id, todayIso) : [],
    isStudio ? studioFigures(ctx.studio.id, todayIso, now) : null,
  ]);
  const remaining = steps.filter((s) => !s.done).length;

  const header = (
    <header className="rise mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="min-w-0">
        <p className="eyebrow mb-1.5">{today}</p>
        <h1 className="text-[2rem] leading-tight sm:text-[2.35rem]">{`${greeting(now)}, ${firstName}`}</h1>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
          {ctx.studio.name}, signed in as {roleLabels[ctx.role]} <HelpTip tip="dashboard.role" />
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <HelpLink route="/dashboard" />
        {isStudio ? (
          <Link href="/projects/new" className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-5 font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/85 pointer-coarse:h-11">
            <Plus aria-hidden className="size-4" />
            New Project
          </Link>
        ) : null}
      </div>
    </header>
  );
  if (!isStudio || !feed || !insights || !overview) return header;

  const groups = todayGroups({ inbox: feed.items, attention: attention ?? [] });
  const projects = boardGroups(board, insights.today);
  const counts = { today: todayCount(groups), atRisk: projects.atRisk, overdueInvoices: insights.overdueInvoices };
  const tabs: DashboardTab[] = views.map((v) => ({ view: v, label: dashboardViewLabels[v], note: tabNote(v, counts) }));
  // At most eight events, soonest first, so the list stays a sensible length.
  const coming = firstEvents(upcoming(insights.events, insights.today, 14), 8);

  const setup =
    remaining > 0 ? (
      <DashCard title="Set Up Your Studio" label="Studio setup" action={<span className="text-sm text-muted-foreground">{steps.length - remaining} of {steps.length} Done</span>} bodyClassName="px-5 pt-4 pb-5 sm:px-6">
        <div className="h-1 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className="h-full rounded-full bg-foreground/70" style={{ width: `${((steps.length - remaining) / steps.length) * 100}%` }} />
        </div>
        <ol className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {steps.map((step) => (
            <li key={step.key} className={step.done ? "flex gap-3 rounded-xl bg-muted/60 p-4 text-muted-foreground" : "flex gap-3 rounded-xl border border-input p-4"}>
              <span aria-hidden className={step.done ? "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-foreground text-background" : "mt-0.5 size-5 shrink-0 rounded-full border-2 border-input"}>
                {step.done ? <Check className="size-3" strokeWidth={3} /> : null}
              </span>
              <span>
                {step.done ? (
                  <span className="font-medium">{step.title}</span>
                ) : (
                  <Link href={step.href} className="font-medium underline underline-offset-4">
                    {step.title}
                  </Link>
                )}
                <span className="mt-0.5 block text-sm">{step.text}</span>
                <span className="sr-only">{step.done ? "Done" : "To Do"}</span>
              </span>
            </li>
          ))}
        </ol>
      </DashCard>
    ) : null;

  return (
    <>
      {header}
      <DashboardTabs
        tabs={tabs}
        initial={view}
        panels={{
          today: <TodaySection groups={groups} seenAt={feed.seenAt} now={now} setup={setup} />,
          projects: <ProjectsSection board={projects} tiles={insights.tiles} completeThisYear={insights.completeThisYear} upcoming={coming} today={insights.today} seesCosts={seesCosts} />,
          money: views.includes("money") ? <MoneySection tiles={insights.tiles} cash={cash} /> : null,
          studio: (
            <StudioSection
              figures={extra ? { ...overview.figures, ...extra } : null}
              activity={activity ?? []}
              now={now}
            />
          ),
        }}
      />
    </>
  );
}
