import { ArrowUpRight, Check, Inbox, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { accentSoft, accentSolid, stageAccent } from "@/lib/ui/accents";
import { HelpTip } from "@/components/help-tip";
import { InboxItemRow } from "@/components/inbox/inbox-item";
import { ClientHome } from "@/components/portal/client-home";
import { PageHeader } from "@/components/shell/page-header";
import { Pill } from "@/components/ui/panel";
import { can, roleLabels } from "@/lib/auth/permissions";
import { requireContext } from "@/lib/auth/session";
import { inboxFeed } from "@/lib/inbox/feed";
import { foldRepeats, isUnread, whenLabel } from "@/lib/inbox/group";
import { formatMoney } from "@/lib/pricing/money";
import { studioOverview } from "@/lib/studio/overview";
import { setupSteps } from "@/lib/studio/setup";
import { stageLabel } from "@/lib/validation/projects";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Dashboard" };

const zone = "Australia/Brisbane";
function greeting(now: Date) {
  const hour = Number(new Intl.DateTimeFormat("en-AU", { hour: "numeric", hourCycle: "h23", timeZone: zone }).format(now));
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

export default async function DashboardPage() {
  const ctx = await requireContext();
  const actor = { platformRole: ctx.user.platformRole, role: ctx.role };
  const firstName = ctx.user.name.split(" ")[0];
  const now = new Date();
  const today = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "long", timeZone: zone }).format(now);

  // Clients land here after signing in, so they see their home straight away.
  if (ctx.role === "client") return <ClientHome ctx={ctx} basePath="/portal" />;

  const isStudio = can(actor, "projects.manage");
  const [overview, steps, feed] = await Promise.all([
    isStudio ? studioOverview(ctx.studio.id) : null,
    can(actor, "studio.manage_branding") ? setupSteps(ctx.studio.id) : [],
    isStudio ? inboxFeed(ctx, { limit: 12, now }) : null,
  ]);
  const remaining = steps.filter((s) => !s.done).length;

  return (
    <>
      <PageHeader eyebrow={today} title={`${greeting(now)}, ${firstName}`} route="/dashboard">
        {isStudio ? (
          <Link href="/projects/new" className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/85">
            <Plus aria-hidden className="size-4" />
            New Project
          </Link>
        ) : null}
      </PageHeader>

      <p className="rise -mt-8 mb-10 flex items-center gap-1.5 text-[17px] text-muted-foreground">
        {ctx.studio.name}, signed in as {roleLabels[ctx.role]} <HelpTip tip="dashboard.role" />
      </p>

      {feed ? (
        <div className="rise grid items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <section aria-label="Needs You" className="overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
            <header className="flex items-center justify-between gap-4 border-b border-border/60 px-5 py-3.5 sm:px-6">
              <h2 className="flex items-center gap-2.5 font-heading text-[1.4rem] leading-none">
                Needs You
                {feed.unreadCount > 0 ? <span className="font-sans"><Pill tone="clay">{feed.unreadCount} new</Pill></span> : null}
              </h2>
              <Link href="/inbox" className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground pointer-fine:min-h-0">
                Open Inbox <ArrowUpRight aria-hidden className="size-4" />
              </Link>
            </header>
            {feed.items.length ? (
              <ul aria-label="Needs you" className="divide-y divide-border/60">
                {foldRepeats(feed.items).slice(0, 4).map(({ item, count }) => (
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
          {overview ? (
            <section aria-label="At a glance" className="rounded-2xl bg-card p-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-6">
              <h2 className="font-heading text-[1.4rem] leading-none">At a Glance</h2>
              <dl className="mt-4 grid grid-cols-2 gap-3">
                {[
                  { label: "Projects in Progress", value: overview.figures.inProgress, tone: "slate" as const, href: "/projects" },
                  { label: "Rooms With a Scheme", value: overview.figures.chosenSchemes, tone: "sage" as const },
                  { label: "Presentations Shared", value: overview.figures.published, tone: "plum" as const },
                  { label: "Renders This Week", value: overview.figures.rendersThisWeek, tone: "ochre" as const },
                ].map((f) => (
                  <div key={f.label} className={cn("rounded-xl px-3.5 py-3", accentSoft[f.tone])}>
                    <dt className="text-[11.5px] leading-tight opacity-90">{f.label}</dt>
                    <dd className="mt-1 font-heading text-[1.9rem] leading-none text-foreground">{f.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
        </div>
      ) : null}

      {overview ? (
        <section className="rise mt-14" style={{ animationDelay: "120ms" }} aria-label="Projects">
          <div className="mb-6 flex items-end justify-between gap-6">
            <h2 className="text-4xl">Projects</h2>
            <Link href="/projects" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
              All Projects <ArrowUpRight aria-hidden className="size-4" />
            </Link>
          </div>
          {overview.projects.length ? (
            <ul className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {overview.projects.map((p) => (
                <li key={p.id}>
                  <Link href={`/projects/${p.id}`} className="card-link group block overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
                    <div className="relative aspect-[4/3] bg-muted">
                      {p.cover ? (
                        // eslint-disable-next-line @next/next/no-img-element -- private file served by our own route
                        <img src={p.cover} alt="" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
                      ) : (
                        <div className="flex h-full items-end bg-[linear-gradient(135deg,#ebe7df,#d9d2c5)] p-6">
                          <span className="font-heading text-5xl italic text-foreground/25">{p.name.slice(0, 1)}</span>
                        </div>
                      )}
                      <span className={cn("absolute left-4 top-4 rounded-full px-3 py-1 text-xs font-medium shadow-sm", accentSolid[stageAccent[p.stage] ?? "slate"])}>{stageLabel(p.stage)}</span>
                    </div>
                    <div className="p-5">
                      <p className="font-heading text-2xl leading-tight">{p.name}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {[p.clientName, `${p.rooms} ${p.rooms === 1 ? "room" : "rooms"}`, p.budgetCents != null ? `${formatMoney(p.budgetCents)} budget` : null].filter(Boolean).join(", ")}
                      </p>
                    </div>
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
        <section className="rise mt-14 rounded-2xl border border-border bg-card p-7 shadow-[var(--shadow-soft)]" style={{ animationDelay: "180ms" }} aria-label="Studio setup">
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
