import { ArrowRight, Check, ChevronRight, PlayCircle } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { phases, type OverviewStep, type Phase, type WaitingRow } from "@/lib/projects/overview";
import { cn } from "@/lib/utils";

// The parts of a project's front page. Each is its own block, so the page is a plain list of sections and new
// ones (such as a status line or a checklist) slot in without touching the others.

const card = "rounded-2xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]";
const quietLink = "inline-flex min-h-11 items-center gap-1 text-sm font-medium underline decoration-foreground/25 underline-offset-4 transition-colors hover:decoration-foreground pointer-fine:min-h-0";

/** One section of the overview, by name, so another branch can add its own between the others. */
export type OverviewSection = { key: string; node: ReactNode };

/** The six steps of a project, with the current one filled and earlier ones ticked. */
export function StageBar({ phase, dates, changeHref }: { phase: Phase; dates: string; changeHref: string }) {
  const at = phases.findIndex((p) => p.key === phase);
  return (
    <section aria-labelledby="stage-heading" data-guide="project.stage-bar" className="rise">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="stage-heading" className="eyebrow">
          Project Stage
        </h2>
        <p className="flex flex-wrap items-baseline gap-x-4 text-sm text-muted-foreground">
          <span>{dates}</span>
          <Link href={changeHref} className={quietLink}>
            Change Stage
          </Link>
        </p>
      </div>
      <ol className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {phases.map((p, i) => {
          const done = i < at;
          const now = i === at;
          return (
            <li
              key={p.key}
              aria-current={now ? "step" : undefined}
              className={cn(
                "flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 text-[13px]",
                now && "bg-foreground font-semibold text-background shadow-[var(--shadow-soft)]",
                done && "bg-muted text-foreground",
                !now && !done && "text-muted-foreground ring-1 ring-inset ring-border",
              )}
            >
              {done ? <Check aria-hidden className="size-3.5 shrink-0" strokeWidth={2.4} /> : null}
              <span className="truncate">{p.label}</span>
              <span className="sr-only">{now ? ", current stage" : done ? ", done" : ", still to come"}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The one thing to do next, with a big button straight to it and a short lesson on how. */
export function NextStepPanel({ step }: { step: OverviewStep | null }) {
  return (
    <section aria-labelledby="next-step-heading" data-guide="project.next-step" className={cn(card, "rise relative overflow-hidden p-5 ring-foreground/10 sm:p-7")}>
      <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-brand" />
      <p className="eyebrow mb-1.5">Next Step</p>
      {step ? (
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div className="min-w-0 max-w-2xl">
            <h2 id="next-step-heading" className="text-[1.5rem] leading-tight sm:text-[1.75rem]">
              {step.title}
            </h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{step.text}</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link href={`/learn/${step.learn}`} className={cn(quietLink, "text-muted-foreground hover:text-foreground")}>
              <PlayCircle aria-hidden className="size-4" strokeWidth={1.8} />
              Show Me How
            </Link>
            <Link href={step.href} className="inline-flex h-12 shrink-0 items-center gap-2 rounded-lg bg-foreground px-6 text-[15px] font-medium text-background transition-opacity hover:opacity-90">
              {step.action}
              <ArrowRight aria-hidden className="size-4" strokeWidth={1.8} />
            </Link>
          </div>
        </div>
      ) : (
        <div className="max-w-2xl">
          <h2 id="next-step-heading" className="text-[1.5rem] leading-tight">
            You Are Up to Date
          </h2>
          <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">Nothing needs doing at this stage right now. Anything new that needs you will show here and under Waiting on You.</p>
        </div>
      )}
    </section>
  );
}

/** What is waiting on the studio, one row each, each going to where it can be dealt with. */
export function WaitingPanel({ rows }: { rows: WaitingRow[] }) {
  return (
    <section aria-labelledby="waiting-heading" data-guide="project.waiting" className={cn(card, "rise p-5 sm:p-6")}>
      <h2 id="waiting-heading" className="text-[1.25rem] leading-tight">
        Waiting on You
      </h2>
      {rows.length ? (
        <ul className="-mx-2 mt-3 grid gap-0.5">
          {rows.map((row) => (
            <li key={row.key}>
              <Link href={row.href} className="group flex min-h-14 items-center gap-4 rounded-lg px-2 py-2 transition-colors hover:bg-muted">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{row.label}</span>
                  <span className="block text-[13px] text-muted-foreground">{row.detail}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-sm font-medium text-foreground/80 group-hover:text-foreground">
                  {row.action}
                  <ChevronRight aria-hidden className="size-4" strokeWidth={1.8} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Nothing is waiting on you. Client approvals, supplier replies, overdue tasks and deliveries due this week show here when they come up.</p>
      )}
    </section>
  );
}

export type KeyNumber = { label: string; value: string; note?: string; tone?: "warn"; href?: string };

/** The few figures that matter at a glance. */
export function KeyNumbers({ numbers, moreHref }: { numbers: KeyNumber[]; moreHref: string }) {
  return (
    <section aria-labelledby="numbers-heading" className={cn(card, "rise p-5 sm:p-6")}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="numbers-heading" className="text-[1.25rem] leading-tight">
          Key Numbers
        </h2>
        <Link href={moreHref} className={quietLink}>
          Open Budget
        </Link>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-4">
        {numbers.map((n) => (
          <div key={n.label} className="min-w-0">
            <dt className="text-[13px] text-muted-foreground">{n.label}</dt>
            <dd className={cn("mt-0.5 text-lg font-medium", n.tone === "warn" && "text-destructive")}>{n.value}</dd>
            {n.note ? <dd className="text-[13px] text-muted-foreground">{n.note}</dd> : null}
          </div>
        ))}
      </dl>
    </section>
  );
}
