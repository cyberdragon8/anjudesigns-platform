import Link from "next/link";
import { Panel, Pill } from "@/components/ui/panel";
import type { NextFourWeeks } from "@/lib/finance/cashflow";
import { formatMoney } from "@/lib/pricing/money";
import { cn } from "@/lib/utils";

/**
 * Next Four Weeks: a small cash summary for the dashboard. Money expected in and out over the four weeks from
 * this Monday, the balance at the end and the lowest point on the way.
 *
 * Only for people with projects.view_costs. Load its figures with nextFourWeeksCash(studioId) from
 * lib/finance/cashflow-queries, and pass them in:
 *
 *   const cash = can(actor, "projects.view_costs") ? await nextFourWeeksCash(ctx.studio.id) : null;
 *   {cash ? <NextFourWeeksCash summary={cash} /> : null}
 */
export function NextFourWeeksCash({ summary, className }: { summary: NextFourWeeks; className?: string }) {
  const balance = summary.hasOpening ? "Balance" : "Running Net";
  const low = summary.lowest;
  const short = Boolean(low && low.cents < 0);
  return (
    <Panel
      as="div"
      title="Next Four Weeks"
      description={summary.hasOpening ? "Cash expected in and out, from your opening balance." : "Cash expected in and out. Add an opening balance in the forecast to see your bank balance."}
      action={
        <Link href="/finance/cash-flow" className="underline underline-offset-4">
          Open Cash Flow Forecast
        </Link>
      }
      className={className}
      flush
    >
      <dl className="grid grid-cols-2 gap-px bg-border/70 sm:grid-cols-4">
        <div className="bg-card px-5 py-4">
          <dt className="text-xs text-muted-foreground">Money In</dt>
          <dd className="mt-1 font-heading text-[1.5rem] leading-none">{formatMoney(summary.inCents)}</dd>
          {summary.lateInCents > 0 ? <p className="mt-1.5 text-xs text-muted-foreground">{formatMoney(summary.lateInCents)} of it is late</p> : null}
        </div>
        <div className="bg-card px-5 py-4">
          <dt className="text-xs text-muted-foreground">Money Out</dt>
          <dd className="mt-1 font-heading text-[1.5rem] leading-none">{formatMoney(summary.outCents)}</dd>
        </div>
        <div className="bg-card px-5 py-4">
          <dt className="text-xs text-muted-foreground">{balance} in Four Weeks</dt>
          <dd className={cn("mt-1 font-heading text-[1.5rem] leading-none", summary.endCents < 0 && "text-destructive")}>{formatMoney(summary.endCents)}</dd>
          <p className="mt-1.5 text-xs text-muted-foreground">Net {formatMoney(summary.netCents)}</p>
        </div>
        <div className="bg-card px-5 py-4">
          <dt className="text-xs text-muted-foreground">Lowest Point</dt>
          <dd className={cn("mt-1 font-heading text-[1.5rem] leading-none", short && "text-destructive")}>{low ? formatMoney(low.cents) : "Not Yet"}</dd>
          {low ? <p className="mt-1.5 text-xs text-muted-foreground">{low.label}</p> : null}
        </div>
      </dl>
      <ul aria-label="Each of the next four weeks" className="divide-y divide-border/70 border-t border-border/70">
        {summary.weeks.map((week) => (
          <li key={week.key} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-3 text-sm sm:px-6">
            <span className="flex items-center gap-2 font-medium">
              {week.label}
              {low && week.label === low.label && summary.weeks.some((w) => w.closingCents !== low.cents) ? <Pill tone={short ? "warn" : "neutral"}>Lowest Point</Pill> : null}
            </span>
            <span className="text-muted-foreground">
              {formatMoney(week.inCents)} in, {formatMoney(week.outCents)} out, <span className={cn("font-medium text-foreground", week.closingCents < 0 && "text-destructive")}>{formatMoney(week.closingCents)}</span>
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
