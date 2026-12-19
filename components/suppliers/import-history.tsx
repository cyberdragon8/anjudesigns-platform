"use client";

import { ChevronDown } from "lucide-react";
import { Fragment, useState } from "react";
import { runResult, type RunStatus } from "@/components/suppliers/run-result";
import { RunStatusText } from "@/components/suppliers/status-text";
import { stackBody, stackCaption, stackCell, stackHead, stackRow, stackTable } from "@/components/ui/panel";
import { cn } from "@/lib/utils";

export type HistoryRun = {
  id: string;
  date: string;
  time: string;
  byHand: boolean;
  duration: string | null;
  status: RunStatus;
  found: number;
  added: number;
  changes: number;
  error: string | null;
};

const n = (v: number) => v.toLocaleString("en-AU");

/**
 * Products found by each import, oldest on the left. One series in quiet ink with the latest import in the accent.
 * The table under it holds every figure, so the chart itself is a picture with a summary for screen readers.
 */
function FoundChart({ runs }: { runs: HistoryRun[] }) {
  const ordered = [...runs].reverse();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...ordered.map((r) => r.found));
  const last = ordered.length - 1;
  const peak = ordered.reduce((best, r, i) => (r.found > ordered[best].found ? i : best), 0);
  const shown = hover == null ? null : ordered[hover];
  const summary = `Products found in each of the last ${ordered.length} imports, oldest first: ${ordered.map((r) => `${r.date}, ${n(r.found)}${r.status === "failed" ? " (failed)" : ""}`).join("; ")}.`;

  return (
    <figure className="px-6 pb-1 pt-5 sm:px-8">
      <figcaption className="text-xs text-muted-foreground">Products found in each import</figcaption>
      <div role="img" aria-label={summary} className="relative mt-2 h-28" onMouseLeave={() => setHover(null)}>
        <div className="absolute inset-x-0 bottom-0 top-5 flex items-end gap-0.5">
          {ordered.map((r, i) => {
            const height = (r.found / max) * 100;
            const labelled = i === last || (i === peak && peak !== last);
            return (
              <div key={r.id} className="relative flex h-full flex-1 items-end justify-center" onMouseEnter={() => setHover(i)}>
                {r.found > 0 ? (
                  <div
                    className={cn("w-full max-w-6 rounded-t-[4px] transition-colors", i === last ? "bg-brand" : "bg-foreground/20 dark:bg-foreground/25", hover === i && i !== last && "bg-foreground/35 dark:bg-foreground/40")}
                    style={{ height: `${height}%` }}
                  />
                ) : null}
                {labelled && hover == null ? (
                  <span aria-hidden className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-medium tabular-nums text-foreground/80" style={{ bottom: `calc(${height}% + 4px)` }}>
                    {n(r.found)}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-px bg-border" />
        {shown && hover != null ? (
          <div
            aria-hidden
            className={cn("pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-md bg-foreground px-2.5 py-1 text-xs text-background shadow-sm", hover === 0 ? "translate-x-0" : hover === last ? "-translate-x-full" : "-translate-x-1/2")}
            style={{ left: hover === 0 ? 0 : hover === last ? "100%" : `${((hover + 0.5) / ordered.length) * 100}%` }}
          >
            {shown.date}, {shown.time}: {n(shown.found)} found, {runResult[shown.status].label.toLowerCase()}
          </div>
        ) : null}
      </div>
      <div aria-hidden className="mt-1.5 flex justify-between text-[11px] text-muted-foreground">
        <span>{ordered[0].date}</span>
        <span>{ordered[last].date}</span>
      </div>
    </figure>
  );
}

const th = "bg-muted/40 px-3 py-2.5 align-bottom leading-snug";
const td = "px-3 py-2.5";

/** Every recent import for one supplier: when, how it started, how long it took, what it found and how it ended. */
export function ImportHistory({ runs }: { runs: HistoryRun[] }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <>
      {runs.length > 1 ? <FoundChart runs={runs} /> : null}
      <div className={cn("sm:overflow-x-auto", runs.length > 1 && "mt-4 border-t border-border/70")}>
        <table aria-label="Import history" className={cn(stackTable, "text-sm")}>
          <thead className={stackHead}>
            <tr>
              <th scope="col" className={cn(th, "pl-6 sm:pl-8")}>
                When
              </th>
              <th scope="col" className={th}>
                Started By
              </th>
              <th scope="col" className={th}>
                Duration
              </th>
              <th scope="col" className={cn(th, "text-right")}>
                Products Found
              </th>
              <th scope="col" className={cn(th, "text-right")}>
                New
              </th>
              <th scope="col" className={cn(th, "text-right")}>
                Price Changes
              </th>
              <th scope="col" className={cn(th, "pr-6 sm:pr-8")}>
                Result
              </th>
            </tr>
          </thead>
          <tbody className={stackBody}>
            {runs.map((run) => {
              const result = runResult[run.status];
              const expanded = open.has(run.id);
              return (
                <Fragment key={run.id}>
                  <tr className={cn(stackRow, "max-sm:grid-cols-3 hover:bg-muted/30")}>
                    <td className={cn(stackCell, td, "pl-6 max-sm:col-span-2 sm:pl-8")}>
                      <span className="block whitespace-nowrap">{run.date}</span>
                      <span className="block text-xs text-muted-foreground">{run.time}</span>
                    </td>
                    <td data-label="Started By" className={cn(stackCaption, td, "whitespace-nowrap max-sm:order-2")}>
                      {run.byHand ? "By hand" : "Schedule"}
                    </td>
                    <td data-label="Duration" className={cn(stackCaption, td, "whitespace-nowrap max-sm:order-3")}>
                      {run.duration ?? <span className="text-muted-foreground">{run.status === "queued" ? "Waiting" : "Running"}</span>}
                    </td>
                    <td data-label="Products Found" className={cn(stackCaption, td, "text-right tabular-nums max-sm:order-4 max-sm:text-left")}>
                      {n(run.found)}
                    </td>
                    <td data-label="New" className={cn(stackCaption, td, "text-right tabular-nums max-sm:order-5 max-sm:text-left")}>
                      {n(run.added)}
                    </td>
                    <td data-label="Price Changes" className={cn(stackCaption, td, "text-right tabular-nums max-sm:order-6 max-sm:text-left")}>
                      {n(run.changes)}
                    </td>
                    <td className={cn(stackCell, td, "pr-6 max-sm:order-1 max-sm:justify-self-end sm:pr-8")}>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 max-sm:justify-end">
                        <span title={result.text}>
                          <RunStatusText status={run.status} />
                        </span>
                        {run.error ? (
                          <button
                            type="button"
                            aria-expanded={expanded}
                            aria-controls={`run-error-${run.id}`}
                            onClick={() => toggle(run.id)}
                            className="inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground pointer-coarse:h-11"
                          >
                            {expanded ? "Hide Error" : "Show Error"}
                            <ChevronDown aria-hidden className={cn("size-3.5 transition-transform", expanded && "rotate-180")} />
                          </button>
                        ) : null}
                      </span>
                    </td>
                  </tr>
                  {run.error && expanded ? (
                    <tr id={`run-error-${run.id}`} className="max-sm:block">
                      <td colSpan={7} className={cn(stackCell, "bg-destructive/[0.05] px-6 py-3 text-[13px] font-medium text-destructive max-sm:block max-sm:px-6! max-sm:py-3! sm:px-8")}>
                        {run.error}
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
