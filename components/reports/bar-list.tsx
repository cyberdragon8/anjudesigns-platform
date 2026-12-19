import Link from "next/link";
import type { Accent } from "@/lib/ui/accents";
import { cn } from "@/lib/utils";

// Whole class names so Tailwind finds them.
export const accentFill: Record<Accent, string> = { clay: "bg-clay", sage: "bg-sage", ochre: "bg-ochre", slate: "bg-slate", plum: "bg-plum", olive: "bg-olive" };

export type Bar = { key: string; label: string; value: number; display: string; accent?: Accent; href?: string; sub?: string };

/**
 * Named bars on one baseline, largest compared with the rest: a name, a thin bar and its figure on each row. The
 * name and the figure are always printed, so the bar's colour only repeats what the words say. On a narrow screen
 * the bar drops under the name. A row with a link is a full tap target.
 */
export function BarList({ bars, label, accent = "slate", max, className }: { bars: Bar[]; label: string; accent?: Accent; max?: number; className?: string }) {
  const top = max ?? Math.max(0, ...bars.map((b) => b.value));
  return (
    <ul aria-label={label} className={cn("flex flex-col", className)}>
      {bars.map((b) => {
        const width = top > 0 ? Math.max(b.value > 0 ? 1.5 : 0, (b.value / top) * 100) : 0;
        const inner = (
          <>
            <span className="col-start-1 row-start-1 min-w-0 text-sm">
              <span className="block truncate font-medium">{b.label}</span>
              {b.sub ? <span className="block truncate text-xs text-muted-foreground">{b.sub}</span> : null}
            </span>
            <span aria-hidden className="col-span-2 col-start-1 row-start-2 h-2.5 overflow-hidden rounded-r-[4px] bg-muted/70 sm:col-span-1 sm:col-start-2 sm:row-start-1">
              <span className={cn("block h-full rounded-r-[4px]", accentFill[b.accent ?? accent])} style={{ width: `${width}%` }} />
            </span>
            <span className="col-start-2 row-start-1 text-right text-sm font-medium whitespace-nowrap tabular-nums sm:col-start-3">{b.display}</span>
          </>
        );
        const grid = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 py-2.5 sm:grid-cols-[minmax(7rem,11rem)_minmax(0,1fr)_auto]";
        return (
          <li key={b.key} title={`${b.label}: ${b.display}`}>
            {b.href ? (
              <Link href={b.href} className={cn(grid, "-mx-2 min-h-11 rounded-md px-2 transition-colors hover:bg-muted/60")}>
                {inner}
              </Link>
            ) : (
              <div className={grid}>{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
