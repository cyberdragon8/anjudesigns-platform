import Link from "next/link";
import { FigureTile, figures } from "@/components/finance/ui";
import { Panel, Pill } from "@/components/ui/panel";
import type { NextFourWeeks } from "@/lib/finance/cashflow";
import { wholeDollars } from "@/lib/finance/format";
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
  // With every week the same there is no lowest point worth marking.
  const flat = summary.weeks.every((w) => w.closingCents === summary.weeks[0]?.closingCents);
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
        <FigureTile compact label="Money In" value={wholeDollars(summary.inCents)} sub={summary.lateInCents > 0 ? `${wholeDollars(summary.lateInCents)} of it is late` : "Expected from clients"} />
        <FigureTile compact label="Money Out" value={wholeDollars(summary.outCents)} sub="Expected to suppliers" />
        <FigureTile compact label={`${balance} in Four Weeks`} value={wholeDollars(summary.endCents)} sub={`Net ${wholeDollars(summary.netCents)}`} tone={summary.endCents < 0 ? "warn" : undefined} />
        <FigureTile compact label="Lowest Point" value={low ? wholeDollars(low.cents) : "Not Yet"} sub={low ? low.label : "Nothing expected"} tone={short ? "warn" : undefined} />
      </dl>
      <ul aria-label="Each of the next four weeks" className="divide-y divide-border/70 border-t border-border/70">
        {summary.weeks.map((week) => (
          <li key={week.key} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-3 text-sm sm:px-6">
            <span className="flex items-center gap-2 font-medium">
              {week.label}
              {low && !flat && week.label === low.label ? <Pill tone={short ? "warn" : "neutral"}>Lowest Point</Pill> : null}
            </span>
            <span className={cn("text-muted-foreground", figures)}>
              {wholeDollars(week.inCents)} in, {wholeDollars(week.outCents)} out, <span className={cn("font-medium text-foreground", week.closingCents < 0 && "text-destructive")}>{wholeDollars(week.closingCents)}</span>
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
