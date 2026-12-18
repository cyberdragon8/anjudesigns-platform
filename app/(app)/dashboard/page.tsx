import { ArrowUpRight, Check, Inbox, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { HelpTip } from "@/components/help-tip";
import { InboxItemLink } from "@/components/inbox/inbox-item";
import { PageHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { can, roleLabels } from "@/lib/auth/permissions";
import { requireContext } from "@/lib/auth/session";
import { inboxFeed } from "@/lib/inbox/feed";
import { isUnread, whenLabel } from "@/lib/inbox/group";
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

  if (ctx.role === "client") {
    return (
      <>
        <PageHeader eyebrow={today} title={`${greeting(now)}, ${firstName}`} intro={`Your designs from ${ctx.studio.name}.`} route="/dashboard" />
        <Link href="/portal" className="card-link block max-w-xl rounded-2xl border border-border bg-card p-8 shadow-[var(--shadow-soft)]">
          <p className="eyebrow">Your Presentations</p>
          <p className="mt-3 font-heading text-3xl">See what your designer has shared</p>
          <p className="mt-2 text-muted-foreground">Look through each room, comment and approve.</p>
        </Link>
      </>
    );
  }

  const isStudio = can(actor, "projects.manage");
  const [overview, steps, feed] = await Promise.all([
    isStudio ? studioOverview(ctx.studio.id) : null,
    can(actor, "studio.manage_branding") ? setupSteps(ctx.studio.id) : [],
    isStudio ? inboxFeed(ctx, { limit: 5, now }) : null,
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
        <Panel
          title="Needs You"
          description={feed.unreadCount > 0 ? `${feed.unreadCount} new since you last looked.` : "The latest things waiting on you across every project."}
          action={
            <Link href="/inbox" className="inline-flex min-h-11 items-center gap-1 text-muted-foreground hover:text-foreground pointer-fine:min-h-0">
              Open Inbox <ArrowUpRight aria-hidden className="size-4" />
            </Link>
          }
          flush
          className="rise"
        >
          {feed.items.length ? (
            <ul aria-label="Needs you" className="divide-y divide-border/70" style={{ animationDelay: "60ms" }}>
              {feed.items.map((item) => (
                <li key={item.id}>
                  <InboxItemLink item={item} when={whenLabel(item.at, now)} unread={isUnread(item, feed.seenAt)} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex items-center gap-4 px-6 py-6 sm:px-8">
              <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-foreground/60">
                <Inbox className="size-[18px]" strokeWidth={1.6} />
              </span>
              <div>
                <p className="font-medium">All Caught Up</p>
                <p className="text-sm text-muted-foreground">Client comments, supplier replies and finished work show here as they happen.</p>
              </div>
            </div>
          )}
        </Panel>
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
                      <span className="absolute left-4 top-4 rounded-full bg-card/90 px-3 py-1 text-xs font-medium backdrop-blur">{stageLabel(p.stage)}</span>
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
