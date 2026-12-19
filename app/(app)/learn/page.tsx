import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { captured } from "@/content/learn/manifest";
import { journey, modulesFor } from "@/content/learn/modules";
import { JourneyMap, type JourneyNode } from "@/components/learn/journey-map";
import { Shot } from "@/components/learn/shot";
import { PageHeader } from "@/components/shell/page-header";
import { requireContext } from "@/lib/auth/session";
import { byStep, moduleProgress, moduleStateLabel, overallProgress, stepState } from "@/lib/learn/progress";
import { progressFor } from "@/lib/learn/queries";
import { cn } from "@/lib/utils";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Learn" };

export default async function LearnPage() {
  const ctx = await requireContext();
  if (ctx.role === "client") notFound();
  const mods = modulesFor(ctx.role);
  const records = byStep(await progressFor(ctx.studio.id, ctx.user.id));
  const overall = overallProgress(
    mods.filter((m) => !m.pendingCapture),
    records,
  );
  const progress = new Map(mods.map((m) => [m.id, moduleProgress(m, records)]));

  // Designers do not see Finance, so its stop on the path is shown but not opened.
  const nodes: JourneyNode[] = journey.map((j) => {
    const mod = mods.find((m) => m.id === j.module);
    if (!mod) return { stage: j.stage, label: j.label, icon: j.icon, href: null, fraction: 0, state: "For Admins" };
    if (mod.pendingCapture) return { stage: j.stage, label: j.label, icon: j.icon, href: null, fraction: 0, state: "Coming Soon" };
    const step = j.step ? mod.steps.find((s) => s.slug === j.step) : undefined;
    const p = progress.get(mod.id)!;
    if (step) {
      const st = stepState(step, records.get(step.id));
      return { stage: j.stage, label: j.label, icon: j.icon, href: `/learn/${mod.id}/${step.slug}`, fraction: st === "todo" ? 0 : 1, state: st === "todo" ? "Not Started" : st === "done" ? "Done" : "Updated" };
    }
    return { stage: j.stage, label: j.label, icon: j.icon, href: `/learn/${mod.id}`, fraction: p.fraction, state: moduleStateLabel[p.state] };
  });

  const started = overall.steps > 0;

  return (
    <>
      <PageHeader title="Learn" eyebrow="Training" route="/learn" intro="Short picture lessons for every part of the studio. Follow the path from first enquiry to final invoice, or pick any lesson below." />

      <section aria-label="Your progress" className="rise -mt-4 mb-10 flex flex-wrap items-center gap-x-8 gap-y-3 text-sm">
        <p>
          <span className="font-heading text-3xl">{overall.steps}</span>
          <span className="text-muted-foreground"> of {overall.totalSteps} steps done</span>
        </p>
        <div aria-hidden className="h-1.5 w-56 overflow-hidden rounded-full bg-foreground/10">
          <div className="h-full rounded-full bg-clay motion-safe:transition-[width] motion-safe:duration-700" style={{ width: `${Math.round(overall.fraction * 100)}%` }} />
        </div>
        {(() => {
          const next = mods.find((m) => !m.pendingCapture && progress.get(m.id)!.state !== "done");
          return next ? (
            <Link href={`/learn/${next.id}`} className="inline-flex items-center gap-1.5 font-medium underline decoration-clay underline-offset-4">
              {started ? `Carry On With ${next.title}` : `Start With ${next.title}`}
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          ) : null;
        })()}
      </section>

      <section aria-labelledby="journey-title" className="rise rounded-2xl bg-card px-4 pb-8 pt-7 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:px-8">
        <h2 id="journey-title" className="text-2xl">
          The Journey of a Job
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">Twelve stops, from a new lead to the last invoice. Click a stop to learn it.</p>
        <div className="mt-6">
          <JourneyMap nodes={nodes} />
        </div>
      </section>

      <section aria-labelledby="modules-title" className="mt-14">
        <h2 id="modules-title" className="text-2xl">
          All Lessons
        </h2>
        <ul className="mt-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {mods.map((m, i) => {
            const p = progress.get(m.id)!;
            const first = m.steps[0];
            const body = (
              <>
                <Shot shot={captured(first.id)} alt="" icon={m.icon} markers={false} className="rounded-lg shadow-none" />
                <div className="mt-4 flex items-baseline justify-between gap-3">
                  <h3 className="text-lg leading-snug">{m.title}</h3>
                  <span className="shrink-0 text-xs text-muted-foreground">{i + 1}</span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{m.summary}</p>
                <div className="mt-4 flex items-center justify-between gap-3 text-xs text-muted-foreground">
                  <span>
                    {m.steps.length} Steps, {m.minutes} Minutes
                  </span>
                  <span className={cn(p.state === "updated" && "font-medium text-clay", p.state === "done" && "text-foreground")}>
                    {m.pendingCapture ? "Coming Soon" : p.state === "updated" ? "Updated, 30 Second Refresher" : moduleStateLabel[p.state]}
                  </span>
                </div>
                <div aria-hidden className="mt-2 h-1 overflow-hidden rounded-full bg-foreground/10">
                  <div className="h-full rounded-full bg-clay" style={{ width: `${Math.round(p.fraction * 100)}%` }} />
                </div>
              </>
            );
            const card = "flex h-full flex-col rounded-2xl bg-card p-4 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]";
            return (
              <li key={m.id} className="rise" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                {m.pendingCapture ? (
                  <div className={cn(card, "opacity-70")}>{body}</div>
                ) : (
                  <Link href={p.state === "updated" ? `/learn/${m.id}/${p.updated[0].slug}?refresher=1` : `/learn/${m.id}`} className={cn(card, "card-link transition-shadow hover:shadow-[var(--shadow-lift)]")} data-guide={i === 0 ? "learn.module" : undefined}>
                    {body}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
