import { ArrowUpRight, CalendarDays, Check, History, Inbox, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { accentSoft, accentSolid, stageAccent } from "@/lib/ui/accents";
import { NextFourWeeksCash } from "@/components/finance/next-four-weeks";
import { HelpTip } from "@/components/help-tip";
import { InboxItemRow } from "@/components/inbox/inbox-item";
import { ClientHome } from "@/components/portal/client-home";
import { BarList } from "@/components/reports/bar-list";
import { FigureGrid, FigureTile } from "@/components/reports/figure-tile";
import { Sparkline } from "@/components/reports/sparkline";
import { HelpLink } from "@/components/shell/page-header";
import { NeedsAttentionList } from "@/components/tasks/needs-attention";
import { Pill } from "@/components/ui/panel";
import { can, roleLabels } from "@/lib/auth/permissions";
import { requireContext } from "@/lib/auth/session";
import { studioActivity } from "@/lib/dashboard/activity";
import { dashboardInsights } from "@/lib/dashboard/insights";
import { firstEvents, upcoming, upcomingLabels } from "@/lib/dashboard/upcoming";
import { nextFourWeeksCash } from "@/lib/finance/cashflow-queries";
import { inboxFeed } from "@/lib/inbox/feed";
import { foldRepeats, isUnread, whenLabel } from "@/lib/inbox/group";
import { formatMoney } from "@/lib/pricing/money";
import { percentText } from "@/lib/reports/figures";
import { wholeMoney } from "@/lib/reports/table";
import { studioOverview } from "@/lib/studio/overview";
import { setupSteps } from "@/lib/studio/setup";
import { needsAttention } from "@/lib/tasks/attention";
import { canUseTasks } from "@/lib/tasks/permissions";
import { stageLabel } from "@/lib/validation/projects";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Dashboard" };

const zone = "Australia/Brisbane";
function greeting(now: Date) {
  const hour = Number(new Intl.DateTimeFormat("en-AU", { hour: "numeric", hourCycle: "h23", timeZone: zone }).format(now));
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

const card = "rounded-2xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]";
const panelHead = "flex items-center justify-between gap-4 border-b border-border/60 px-5 py-3.5 sm:px-6";

export default async function DashboardPage() {
  const ctx = await requireContext();
  const actor = { platformRole: ctx.user.platformRole, role: ctx.role };
  const firstName = ctx.user.name.split(" ")[0];
  const now = new Date();
  const today = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "long", timeZone: zone }).format(now);

  // Clients land here after signing in, so they see their home straight away.
  if (ctx.role === "client") return <ClientHome ctx={ctx} basePath="/portal" />;

  const isStudio = can(actor, "projects.manage");
  const seesCosts = can(actor, "projects.view_costs");
  const [overview, steps, feed, insights, activity, attention, cash] = await Promise.all([
    isStudio ? studioOverview(ctx.studio.id) : null,
    can(actor, "studio.manage_branding") ? setupSteps(ctx.studio.id) : [],
    isStudio ? inboxFeed(ctx, { limit: 12, now }) : null,
    isStudio ? dashboardInsights(ctx.studio.id, actor, now) : null,
    isStudio ? studioActivity(ctx.studio.id, { limit: 8, canSeeCosts: seesCosts }) : null,
    // What is late or due today. A problem reading it never stops the dashboard: the tile is simply left out.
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
  ]);
  // An overdue task is listed once: under Needs Attention when that list is showing it, and not again under Needs You.
  const listedAsLate = new Set((attention ?? []).map((item) => item.id));
  const needsYou = feed ? feed.items.filter((item) => !(item.id.startsWith("task-overdue:") && listedAsLate.has(`task:${item.id.slice("task-overdue:".length)}`))) : [];
  const remaining = steps.filter((s) => !s.done).length;
  // At most eight events, soonest first, so the panel stays close to the height of its neighbours.
  const { groups: visibleDays, hidden } = firstEvents(insights ? upcoming(insights.events, insights.today, 14) : [], 8);

  return (
    <>
      <header className="rise mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <p className="eyebrow mb-2">{today}</p>
          <h1 className="text-[2.1rem] leading-tight sm:text-[2.6rem]">{`${greeting(now)}, ${firstName}`}</h1>
          <p className="mt-1.5 flex items-center gap-1.5 text-[15px] text-muted-foreground">
            {ctx.studio.name}, signed in as {roleLabels[ctx.role]} <HelpTip tip="dashboard.role" />
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {isStudio ? (
            <Link href="/projects/new" className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/85 pointer-coarse:h-11">
              <Plus aria-hidden className="size-4" />
              New Project
            </Link>
          ) : null}
          <HelpLink route="/dashboard" />
        </div>
      </header>

      {insights ? (
        <section aria-label="Key figures" className="rise">
          <h2 className="sr-only">Key Figures</h2>
          <FigureGrid fill="lg" className={insights.tiles.length >= 5 ? "lg:grid-cols-5" : insights.tiles.length === 4 ? "lg:grid-cols-4" : insights.tiles.length === 3 ? "lg:grid-cols-3" : undefined}>
            {insights.tiles.map((t) => (
              <FigureTile
                key={t.key}
                figure={t}
                against={t.against}
                href={t.href}
                warn={t.tone === "warn"}
                trend={
                  t.trend ? (
                    <Sparkline
                      values={t.trend.values}
                      labels={t.trend.labels}
                      label={t.label}
                      format={(v) => (t.trend?.kind === "money" ? wholeMoney(v) : t.trend?.kind === "percent" ? percentText(v) : v.toLocaleString("en-AU"))}
                      className="h-7 w-[5.5rem]"
                    />
                  ) : null
                }
              />
            ))}
          </FigureGrid>
          <p className="mt-2 text-xs text-muted-foreground">Changes compare this month so far with the same days last month. Small lines show the last twelve months.</p>
        </section>
      ) : null}

      {feed ? (
        <div className="rise mt-6 grid items-start gap-5 lg:grid-cols-2" style={{ animationDelay: "60ms" }}>
          {/* What other people have sent, beside what is late or due today. */}
          <section aria-label="Needs You" className={cn(card, "overflow-hidden", !attention && "lg:col-span-2")}>
            <header className={panelHead}>
              <h2 className="flex items-center gap-2.5 font-heading text-[1.4rem] leading-none">
                Needs You
                {feed.unreadCount > 0 ? <span className="font-sans"><Pill tone="clay">{feed.unreadCount} new</Pill></span> : null}
              </h2>
              <Link href="/inbox" className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground pointer-fine:min-h-0">
                Open Inbox <ArrowUpRight aria-hidden className="size-4" />
              </Link>
            </header>
            {needsYou.length ? (
              <ul aria-label="Needs you" className="divide-y divide-border/60">
                {foldRepeats(needsYou).slice(0, 4).map(({ item, count }) => (
                  <li key={item.id}>
                    <InboxItemRow item={item} count={count} when={whenLabel(item.at, now)} unread={isUnread(item, feed.seenAt)} compact />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex items-center gap-3 px-5 py-5 sm:px-6">
                <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sage/12 text-sage">
                  <Inbox className="size-4" strokeWidth={1.7} />
                </span>
                <p className="text-sm">
                  <span className="font-medium">All Caught Up.</span> <span className="text-muted-foreground">New client comments, supplier replies and finished work show here.</span>
                </p>
              </div>
            )}
          </section>
          {attention ? <NeedsAttentionList items={attention} max={4} /> : null}
        </div>
      ) : null}

      {overview ? (
        <div className={cn("rise mt-5 grid items-start gap-5", cash && "lg:grid-cols-3")} style={{ animationDelay: "80ms" }}>
          {cash ? <NextFourWeeksCash summary={cash} className="lg:col-span-2" /> : null}
          <section aria-label="At a glance" className={cn(card, "p-5 sm:p-6")}>
            <h2 className="font-heading text-[1.4rem] leading-none">At a Glance</h2>
            {/* Beside the cash summary the four figures sit two by two. On their own they run in one row. */}
            <dl className={cn("mt-4 grid grid-cols-2 gap-3", !cash && "sm:grid-cols-4")}>
              {[
                { label: "Projects in Progress", value: overview.figures.inProgress, tone: "slate" as const },
                { label: "Rooms With a Scheme", value: overview.figures.chosenSchemes, tone: "sage" as const },
                { label: "Presentations Shared", value: overview.figures.published, tone: "plum" as const },
                { label: "Renders This Week", value: overview.figures.rendersThisWeek, tone: "ochre" as const },
              ].map((f) => (
                <div key={f.label} className={cn("rounded-xl px-3.5 py-3", accentSoft[f.tone])}>
                  <dt className="text-[11.5px] leading-tight opacity-90">{f.label}</dt>
                  <dd className="mt-1 font-heading text-[1.75rem] leading-none text-foreground">{f.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      ) : null}

      {insights ? (
        <div className="rise mt-5 grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3" style={{ animationDelay: "100ms" }}>
          <section aria-label="Projects by stage" className={cn(card, "p-5 sm:p-6")}>
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-heading text-[1.4rem] leading-none">Projects by Stage</h2>
              {seesCosts ? (
                <Link href="/reports/projects" className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground pointer-fine:min-h-0">
                  Report <ArrowUpRight aria-hidden className="size-4" />
                </Link>
              ) : null}
            </div>
            {insights.byStage.some((s) => s.count) ? (
              <BarList
                className="mt-3"
                label="Running projects at each stage"
                bars={insights.byStage.map((s) => ({ key: s.value, label: s.label, value: s.count, display: String(s.count), accent: stageAccent[s.value] ?? "slate", href: seesCosts ? `/reports/projects?stage=${s.value}` : "/projects" }))}
              />
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">No projects are running. Start one with New Project.</p>
            )}
            <p className="mt-3 text-xs text-muted-foreground">
              {insights.completeThisYear} {insights.completeThisYear === 1 ? "project" : "projects"} completed this financial year.
            </p>
          </section>

          <section aria-label="Coming up" className={cn(card, "overflow-hidden")}>
            <header className={panelHead}>
              <h2 className="font-heading text-[1.4rem] leading-none">Coming Up</h2>
              <span className="text-sm text-muted-foreground">Next 14 Days</span>
            </header>
            {visibleDays.length ? (
              <ol aria-label="Coming up in the next 14 days" className="divide-y divide-border/60">
                {visibleDays.map((d) => (
                  <li key={d.on} className="px-5 py-3 sm:px-6">
                    <p className="text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">{d.label}</p>
                    <ul className="mt-1.5 flex flex-col gap-2">
                      {d.events.map((e) => (
                        <li key={e.id} className="text-sm">
                          <Link href={e.href} className="font-medium underline-offset-4 hover:underline">
                            {e.title}
                          </Link>
                          <span className="block text-muted-foreground">
                            {upcomingLabels[e.kind]}. {e.detail}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="flex items-center gap-3 px-5 py-5 sm:px-6">
                <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate/12 text-slate">
                  <CalendarDays className="size-4" strokeWidth={1.7} />
                </span>
                <p className="text-sm text-muted-foreground">Nothing due in the next fortnight: no target dates or deliveries{seesCosts ? ", and no invoices or bills" : ""}.</p>
              </div>
            )}
            {hidden > 0 ? <p className="border-t border-border/60 px-5 py-3 text-xs text-muted-foreground sm:px-6">And {hidden} more in the next fortnight.</p> : null}
          </section>

          <section aria-label="Recent activity" className={cn(card, "overflow-hidden md:col-span-2 xl:col-span-1")}>
            <header className={panelHead}>
              <h2 className="font-heading text-[1.4rem] leading-none">Recent Activity</h2>
            </header>
            {activity?.length ? (
              <ol aria-label="Latest activity across projects" className="divide-y divide-border/60">
                {activity.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-4 px-5 py-3 text-sm sm:px-6">
                    <span className="min-w-0">
                      <Link href={a.href ?? `/projects/${a.projectId}`} className="font-medium underline-offset-4 hover:underline">
                        {a.projectName}
                      </Link>
                      <span className="block text-muted-foreground">{a.text}</span>
                    </span>
                    <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground">{whenLabel(a.at.toISOString(), now)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="flex items-center gap-3 px-5 py-5 sm:px-6">
                <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ochre/12 text-ochre">
                  <History className="size-4" strokeWidth={1.7} />
                </span>
                <p className="text-sm text-muted-foreground">Work on projects shows here as it happens.</p>
              </div>
            )}
          </section>
        </div>
      ) : null}

      {overview ? (
        <section className="rise mt-12" style={{ animationDelay: "140ms" }} aria-label="Projects">
          <div className="mb-5 flex items-end justify-between gap-6">
            <h2 className="text-3xl">Projects</h2>
            <Link href="/projects" className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground pointer-fine:min-h-0">
              All Projects <ArrowUpRight aria-hidden className="size-4" />
            </Link>
          </div>
          {overview.projects.length ? (
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-3">
              {overview.projects.map((p) => (
                <li key={p.id} className="min-w-0">
                  <Link href={`/projects/${p.id}`} className={cn("card-link group flex h-full items-stretch gap-4 overflow-hidden p-3", card)}>
                    <span className="relative size-[5.5rem] shrink-0 overflow-hidden rounded-xl bg-muted">
                      {p.cover ? (
                        // eslint-disable-next-line @next/next/no-img-element -- private file served by our own route
                        <img src={p.cover} alt="" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
                      ) : (
                        <span className="flex h-full items-end bg-[linear-gradient(135deg,#ebe7df,#d9d2c5)] p-2.5 dark:bg-[linear-gradient(135deg,#2a2724,#1f1d1b)]">
                          <span className="font-heading text-3xl italic text-foreground/25">{p.name.slice(0, 1)}</span>
                        </span>
                      )}
                    </span>
                    <span className="flex min-w-0 flex-col justify-center py-1 pr-1">
                      <span className={cn("self-start rounded-full px-2.5 py-0.5 text-[11px] font-medium", accentSolid[stageAccent[p.stage] ?? "slate"])}>{stageLabel(p.stage)}</span>
                      <span className="mt-1.5 truncate font-heading text-[1.3rem] leading-tight">{p.name}</span>
                      <span className="mt-0.5 truncate text-sm text-muted-foreground">
                        {[p.clientName, `${p.rooms} ${p.rooms === 1 ? "room" : "rooms"}`, p.budgetCents != null ? `${formatMoney(p.budgetCents)} budget` : null].filter(Boolean).join(", ")}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-2xl border border-dashed border-input p-10 text-center">
              <p className="font-heading text-3xl">No projects in progress</p>
              <p className="mt-2 text-muted-foreground">Create one, or import a client proposal to start it.</p>
            </div>
          )}
        </section>
      ) : null}

      {remaining > 0 ? (
        <section className="rise mt-12 rounded-2xl border border-border bg-card p-7 shadow-[var(--shadow-soft)]" style={{ animationDelay: "180ms" }} aria-label="Studio setup">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <h2 className="text-3xl">Set Up Your Studio</h2>
            <p className="text-sm text-muted-foreground">
              {steps.length - remaining} of {steps.length} done
            </p>
          </div>
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            <div className="h-full rounded-full bg-foreground" style={{ width: `${((steps.length - remaining) / steps.length) * 100}%` }} />
          </div>
          <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
        </section>
      ) : null}
    </>
  );
}
