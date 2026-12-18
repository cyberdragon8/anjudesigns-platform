import { wholeMoney } from "@/lib/reports/table";
import { cn } from "@/lib/utils";

export type Split = { key: string; label: string; costCents: number; marginCents: number };

// Trade cost is hatched clay and margin is plain sage, the same as on the Finance chart, so the two parts read
// apart without relying on colour alone.
const costFill = { background: "repeating-linear-gradient(45deg, var(--clay) 0 3.5px, color-mix(in oklch, var(--clay), var(--card) 50%) 3.5px 5.5px)" };
const marginFill = { background: "var(--sage)" };

/**
 * Each group's client price, before GST, split into what the studio pays the supplier and what it keeps. Bars share
 * one scale, with a 2px gap between the parts. The client price is printed at the end of each bar, the split is in
 * each part's tooltip and the bar's name for screen readers, and the table under the chart has every figure.
 */
export function SplitBars({ rows, label }: { rows: Split[]; label: string }) {
  const max = Math.max(1, ...rows.map((r) => Math.max(0, r.costCents) + Math.max(0, r.marginCents)));
  return (
    <div>
      <ul aria-label="Chart key" className="mb-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <li className="flex items-center gap-2">
          <span aria-hidden className="size-3.5 rounded-[3px]" style={costFill} />
          Trade Cost
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden className="size-3.5 rounded-[3px]" style={marginFill} />
          Margin
        </li>
      </ul>
      <ul aria-label={label} className="flex flex-col gap-3">
        {rows.map((r) => {
          const cost = Math.max(0, r.costCents);
          const margin = Math.max(0, r.marginCents);
          const total = cost + margin;
          return (
            <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(7rem,11rem)_minmax(0,1fr)_auto]">
              <span className="col-start-1 row-start-1 truncate text-sm font-medium">{r.label}</span>
              <span role="img" aria-label={`${r.label}: client price ${wholeMoney(total)}, trade cost ${wholeMoney(cost)}, margin ${wholeMoney(margin)}`} className="col-span-2 col-start-1 row-start-2 flex h-4 gap-[2px] sm:col-span-1 sm:col-start-2 sm:row-start-1">
                <span className="flex h-full" style={{ width: `${(total / max) * 100}%` }}>
                  {cost > 0 ? <span title={`${r.label}, trade cost: ${wholeMoney(cost)}`} className={cn("h-full", margin <= 0 && "rounded-r-[4px]")} style={{ ...costFill, width: `${(cost / total) * 100}%` }} /> : null}
                  {cost > 0 && margin > 0 ? <span aria-hidden className="w-[2px] shrink-0" /> : null}
                  {margin > 0 ? <span title={`${r.label}, margin: ${wholeMoney(margin)}`} className="h-full rounded-r-[4px]" style={{ ...marginFill, width: `${(margin / total) * 100}%` }} /> : null}
                </span>
              </span>
              <span className="col-start-2 row-start-1 text-right text-sm font-medium whitespace-nowrap tabular-nums sm:col-start-3">{wholeMoney(total)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
