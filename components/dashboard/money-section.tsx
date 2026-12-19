import { Sparkline } from "@/components/reports/sparkline";
import type { Tile } from "@/lib/dashboard/insights";
import type { NextFourWeeks } from "@/lib/finance/cashflow";
import { wholeDollars } from "@/lib/finance/format";
import { percentText } from "@/lib/reports/figures";
import { wholeMoney } from "@/lib/reports/table";
import { cn } from "@/lib/utils";
import { DashCard, DashFigure, FigureRow, Quiet, QuietLink } from "./parts";

// Money: this month's money in, money out, margin and what clients owe, each against the same days last month,
// then the cash expected in and out over the next four weeks. Only for people who may see Finance.

const order = ["invoiced", "billed", "margin", "owed"];

export function MoneySection({ tiles, cash }: { tiles: Tile[]; cash: NextFourWeeks | null }) {
  const money = order.flatMap((key) => tiles.filter((t) => t.key === key));
  const low = cash?.lowest ?? null;
  const flat = cash ? cash.weeks.every((w) => w.closingCents === cash.weeks[0]?.closingCents) : true;
  const balance = cash?.hasOpening ? "Balance" : "Running Net";
  return (
    <div data-guide="dashboard.money" className="grid gap-5">
      <DashCard title="This Month" label="Key figures" guide="dashboard.figures" action={<QuietLink href="/finance">Open Finance</QuietLink>}>
        <FigureRow label="This month's money" className="lg:grid-cols-4">
          {money.map((t) => (
            <DashFigure
              key={t.key}
              label={t.label}
              value={t.value}
              sub={t.sub}
              subTone={t.tone === "warn" ? "clay" : undefined}
              delta={t.delta}
              deltaKind={t.deltaKind}
              against={t.against}
              href={t.href}
              trend={
                // A trend line only where the last twelve months say something: money in and the margin on it.
                t.trend && (t.key === "invoiced" || t.key === "margin") ? (
                  <Sparkline values={t.trend.values} labels={t.trend.labels} label={t.label} format={(v) => (t.trend?.kind === "percent" ? percentText(v) : wholeMoney(v))} className="h-7 w-[5.5rem]" />
                ) : null
              }
            />
          ))}
        </FigureRow>
        <p className="border-t border-border/60 px-5 py-3 text-xs text-muted-foreground sm:px-6">Changes compare this month so far with the same days last month. Small lines show the last twelve months.</p>
      </DashCard>

      <DashCard
        title="Next Four Weeks"
        note={low && low.cents < 0 ? "Cash runs short" : cash && cash.lateInCents > 0 ? `${wholeDollars(cash.lateInCents)} late` : null}
        action={<QuietLink href="/finance/cash-flow">Open Cash Flow</QuietLink>}
      >
        {cash ? (
          <>
            <FigureRow label="Cash expected in the next four weeks" className="lg:grid-cols-4">
              <DashFigure label="Money In" value={wholeDollars(cash.inCents)} sub={cash.lateInCents > 0 ? `${wholeDollars(cash.lateInCents)} of it is late` : "Expected from clients"} subTone={cash.lateInCents > 0 ? "clay" : undefined} />
              <DashFigure label="Money Out" value={wholeDollars(cash.outCents)} sub="Expected to suppliers" />
              <DashFigure label={`${balance} in Four Weeks`} value={wholeDollars(cash.endCents)} sub={`Net ${wholeDollars(cash.netCents)}`} subTone={cash.endCents < 0 ? "clay" : undefined} />
              <DashFigure label="Lowest Point" value={low ? wholeDollars(low.cents) : "Not Yet"} sub={low ? low.label : "Nothing expected"} subTone={low && low.cents < 0 ? "clay" : undefined} />
            </FigureRow>
            <ul aria-label="Each of the next four weeks" className="divide-y divide-border/60 border-t border-border/60">
              {cash.weeks.map((week) => (
                <li key={week.key} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 py-3 text-sm sm:px-6">
                  <span className="flex items-baseline gap-2 font-medium">
                    {week.label}
                    {low && !flat && week.label === low.label ? <span className="text-xs font-normal text-muted-foreground">Lowest point</span> : null}
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {wholeDollars(week.inCents)} in, {wholeDollars(week.outCents)} out, <span className={cn("font-medium text-foreground", week.closingCents < 0 && "text-clay")}>{wholeDollars(week.closingCents)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <Quiet>The cash forecast could not be read just now. Open Cash Flow to see it.</Quiet>
        )}
      </DashCard>
    </div>
  );
}
