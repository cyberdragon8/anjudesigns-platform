import Link from "next/link";
import { periodChoices, type Period } from "@/lib/finance/periods";
import { cn } from "@/lib/utils";

// The period a page covers (Finance, Reports), kept in the page address so it can be bookmarked and shared. The
// presets are plain links and the custom range is a plain form, so it works before any script has loaded.
export function PeriodSwitcher({ period, extra, basePath = "/finance", className }: { period: Period; extra?: Record<string, string>; basePath?: string; className?: string }) {
  const href = (key: string) => `${basePath}?${new URLSearchParams({ ...extra, period: key }).toString()}`;
  return (
    <div className={cn("rise flex flex-wrap items-end justify-between gap-x-6 gap-y-4 rounded-2xl bg-card p-4 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-5", className)}>
      <nav aria-label="Period">
        <ul className="flex flex-wrap gap-2">
          {periodChoices.map((choice) => {
            const active = period.key === choice.key;
            return (
              <li key={choice.key}>
                <Link
                  href={href(choice.key)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex h-10 items-center rounded-full px-4 text-sm font-medium transition-colors pointer-coarse:h-11",
                    active ? "bg-foreground text-background" : "ring-1 ring-inset ring-foreground/15 hover:ring-foreground/35",
                  )}
                >
                  {choice.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <form method="get" action={basePath} aria-label="Custom period" className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="period" value="custom" />
        {extra ? Object.entries(extra).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />) : null}
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">From</span>
          <input type="date" name="from" required defaultValue={period.from} className="h-10 rounded-xl bg-background px-3 ring-1 ring-foreground/15 pointer-coarse:h-11" />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">To</span>
          <input type="date" name="to" required defaultValue={period.to} className="h-10 rounded-xl bg-background px-3 ring-1 ring-foreground/15 pointer-coarse:h-11" />
        </label>
        <button type="submit" className={cn("inline-flex h-10 items-center rounded-full px-4 text-sm font-medium pointer-coarse:h-11", period.key === "custom" ? "bg-foreground text-background" : "ring-1 ring-inset ring-foreground/15 hover:ring-foreground/35")}>
          Show Period
        </button>
      </form>
    </div>
  );
}
