import { Check, Clock, Pause, RefreshCw, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { runResult, type RunStatus } from "@/components/suppliers/run-result";
import { cn } from "@/lib/utils";

// How supplier states read across the suppliers list, a supplier's page and its import history: a small line icon
// and the words in one colour. Sage when all is well, clay when something needs doing, muted when idle.

const icon = "size-3.5 shrink-0";

/** In Use or Paused, in a small tinted box. */
export function StatusTag({ active }: { active: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-[3px] px-1.5 py-0.5 text-[12.5px] font-medium leading-4", active ? "bg-sage/12 text-sage" : "bg-muted text-muted-foreground")}>
      {active ? <Check aria-hidden className="size-3 shrink-0" /> : <Pause aria-hidden className="size-3 shrink-0" />}
      {active ? "In Use" : "Paused"}
    </span>
  );
}

const runLook: Record<RunStatus, { icon: typeof Check; tone: string; spin?: boolean }> = {
  succeeded: { icon: Check, tone: "text-sage" },
  partial: { icon: TriangleAlert, tone: "text-ochre" },
  failed: { icon: TriangleAlert, tone: "text-clay" },
  running: { icon: RefreshCw, tone: "text-muted-foreground", spin: true },
  queued: { icon: Clock, tone: "text-muted-foreground" },
};

/** How an import went: the icon and result in its colour, then when it ran if given. */
export function RunStatusText({ status, when, className }: { status: RunStatus; when?: string; className?: string }) {
  const { icon: Icon, tone, spin } = runLook[status];
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap text-[13px] leading-5", className)}>
      <Icon aria-hidden className={cn(icon, tone, spin && "animate-spin motion-reduce:animate-none")} />
      <span className={cn("font-medium", tone)}>{runResult[status].label}</span>
      {when ? <span className="text-muted-foreground">{when}</span> : null}
    </span>
  );
}

/** Something that needs doing, such as Needs Order Email, in clay with a warning sign. */
export function ProblemText({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <span title={title} className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium leading-5 text-clay">
      <TriangleAlert aria-hidden className={icon} />
      {children}
    </span>
  );
}

/** All is well, such as Ready, in sage with a tick. */
export function GoodText({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium leading-5 text-sage">
      <Check aria-hidden className={icon} />
      {children}
    </span>
  );
}
