import { budgetUse } from "@/components/projects/budget-bar";
import { formatMoney, formatPercent } from "@/lib/pricing/money";
import { spentAgainstBudget, sumsMarginBps, type ScheduleView, type Sums } from "@/lib/selection/view-model";
import { cn } from "@/lib/utils";

function Figure({ label, value, sub, tone, className }: { label: string; value: string; sub?: string; tone?: "warn"; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="truncate text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("mt-0.5 font-heading text-[1.15rem] leading-none sm:text-[1.6rem]", tone === "warn" && "text-destructive")}>{value}</dd>
      {sub ? <p className={cn("mt-1 truncate text-[11px] leading-tight text-muted-foreground max-sm:hidden", tone === "warn" && "text-destructive")}>{sub}</p> : null}
    </div>
  );
}

/**
 * The project's figures in one slim band that stays at the top while the schedule scrolls: selected against budget,
 * what is left or over, and for people who may see costs, trade cost and margin with its rate.
 */
export function SummaryBar({ view, sums, canSeeCosts }: { view: ScheduleView; sums: Sums; canSeeCosts: boolean }) {
  const basis = view.gstInclusive ? "including GST" : "before GST";
  const spent = spentAgainstBudget(sums, view.gstInclusive);
  const left = view.budgetCents == null ? null : view.budgetCents - spent;
  const over = left != null && left < 0;
  const use = budgetUse(spent, view.budgetCents, "project");
  const rate = sumsMarginBps(sums);
  const under = rate != null && rate < view.targetMarginBps;
  return (
    <section aria-label="Project budget">
      <dl className={cn("grid items-start gap-x-3 gap-y-2 sm:gap-x-5", canSeeCosts ? "grid-cols-3 sm:grid-cols-4" : "grid-cols-2 sm:grid-cols-[repeat(2,minmax(0,14rem))]", !view.gstInclusive && (canSeeCosts ? "lg:grid-cols-5" : "sm:grid-cols-[repeat(3,minmax(0,14rem))]"))}>
        <Figure label="Selected So Far" value={formatMoney(spent)} sub={`${sums.chosen} of ${sums.items} items chosen, ${basis}`} />
        <Figure label={over ? "Over Budget By" : "Budget Left"} value={left == null ? "No budget set" : formatMoney(Math.abs(left))} sub={view.budgetCents == null ? undefined : `of ${formatMoney(view.budgetCents)} ${basis}`} tone={over ? "warn" : undefined} />
        {view.gstInclusive ? null : <Figure label="Client Total" value={formatMoney(sums.sellCents)} sub="including GST" className="max-sm:hidden" />}
        {canSeeCosts ? (
          <>
            <Figure label="Trade Cost" value={formatMoney(sums.costCents)} sub="including GST" className="max-sm:hidden" />
            <Figure label="Margin So Far" value={formatMoney(sums.marginCents)} sub={rate == null ? "before GST" : `${formatPercent(rate)} of sales, before GST. Target ${formatPercent(view.targetMarginBps)}`} tone={under ? "warn" : undefined} />
          </>
        ) : null}
      </dl>
      <p className="sr-only">{use.text}</p>
      {use.share != null ? (
        <span aria-hidden className="mt-2.5 block h-1 w-full overflow-hidden rounded-full bg-foreground/10">
          <span className={cn("block h-full rounded-full transition-[width] duration-300", use.over ? "bg-destructive" : "bg-foreground")} style={{ width: `${use.share}%` }} />
        </span>
      ) : null}
    </section>
  );
}
