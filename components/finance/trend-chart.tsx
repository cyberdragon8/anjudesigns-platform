"use client";

import { useState } from "react";
import { figures } from "@/components/finance/ui";
import type { TrendMonth } from "@/lib/finance/figures";
import { wholeDollars } from "@/lib/finance/format";

// Revenue, cost of sales and gross profit for each month, as grouped bars on one axis. The cost bars carry a
// hatch so the series never rely on colour alone. Pointing at or tabbing to a month reads out all three figures,
// and the same figures are in a table underneath for screen readers and anyone who prefers numbers.

const series = [
  { key: "revenueCents", label: "Revenue", fill: "var(--slate)", ink: "var(--slate)" },
  { key: "costCents", label: "Cost of Sales", fill: "url(#cost-hatch)", ink: "var(--clay)" },
  { key: "profitCents", label: "Gross Profit", fill: "var(--sage)", ink: "var(--sage)" },
] as const;

// Short axis amounts: $12k, $1.2m.
function axisMoney(cents: number) {
  const dollars = cents / 100;
  const abs = Math.abs(dollars);
  const sign = dollars < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}$${Number((abs / 1_000_000).toFixed(1))}m`;
  if (abs >= 1000) return `${sign}$${Number((abs / 1000).toFixed(1))}k`;
  return `${sign}$${Math.round(abs)}`;
}

// A round number at or above a value, so the axis ends on something easy to read.
function niceCeil(value: number) {
  if (value <= 0) return 0;
  const power = 10 ** Math.floor(Math.log10(value));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * power >= value) return m * power;
  return 10 * power;
}

// A bar with a rounded end where the value is and a square end on the baseline.
function barPath(x: number, baseline: number, width: number, height: number, up: boolean) {
  const r = Math.min(4, width / 2, height);
  const end = up ? baseline - height : baseline + height;
  const turn = up ? r : -r;
  return `M${x},${baseline} L${x},${end + turn} Q${x},${end} ${x + r},${end} L${x + width - r},${end} Q${x + width},${end} ${x + width},${end + turn} L${x + width},${baseline} Z`;
}

/** compact: drawn for a narrower column, such as the Finance overview, so it keeps its height there. */
export function TrendChart({ months, compact }: { months: TrendMonth[]; compact?: boolean }) {
  const [active, setActive] = useState<number | null>(null);
  const width = 760;
  const height = compact ? 300 : 250;
  const left = 56;
  const right = 12;
  const top = 12;
  const bottom = 30;
  const values = months.flatMap((m) => [m.revenueCents, m.costCents, m.profitCents]);
  const max = niceCeil(Math.max(0, ...values));
  const min = -niceCeil(Math.max(0, ...values.map((v) => -v)));
  const span = max - min || 1;
  const plotHeight = height - top - bottom;
  const y = (v: number) => top + ((max - v) / span) * plotHeight;
  const zero = y(0);
  const group = (width - left - right) / months.length;
  const gap = 2;
  const bar = Math.max(4, Math.min(14, (group - 14 - gap * 2) / 3));
  const ticks = [...new Set([max, max / 2, 0, ...(min < 0 ? [min] : [])])];
  const empty = values.every((v) => v === 0);
  const shown = active != null ? months[active] : null;
  const tipLeft = active != null ? ((left + active * group + group / 2) / width) * 100 : 0;
  const flip = active != null && active >= months.length / 2;

  return (
    <div>
      <ul aria-label="Chart key" className="mb-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {series.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <svg aria-hidden viewBox="0 0 14 14" className="size-3.5">
              <rect width="14" height="14" rx="3" style={{ fill: s.fill }} />
            </svg>
            {s.label}
          </li>
        ))}
      </ul>
      {empty ? <p className="rounded-xl bg-background/60 px-4 py-6 text-sm text-muted-foreground ring-1 ring-foreground/[0.06]">No invoices or bills in the last twelve months yet. Each month gets its bars once an invoice or a bill is dated in it.</p> : null}
      <div className={empty ? "sr-only" : "overflow-x-auto"}>
        <div className={compact ? "relative min-w-[26rem]" : "relative min-w-[36rem]"} onPointerLeave={() => setActive(null)}>
          <svg role="group" aria-label="Revenue, cost of sales and gross profit by month for the last twelve months. The same figures are in the table below." viewBox={`0 0 ${width} ${height}`} className="h-auto w-full">
            <defs>
              <pattern id="cost-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="6" height="6" style={{ fill: "var(--clay)" }} />
                <line x1="0" y1="0" x2="0" y2="6" style={{ stroke: "var(--card)", strokeWidth: 1.6, opacity: 0.55 }} />
              </pattern>
            </defs>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={left} x2={width - right} y1={y(t)} y2={y(t)} style={{ stroke: "var(--border)", strokeWidth: t === 0 ? 1.2 : 1 }} />
                <text x={left - 8} y={y(t) + 4} textAnchor="end" className={`fill-muted-foreground text-[11px] ${figures}`}>
                  {axisMoney(t)}
                </text>
              </g>
            ))}
            {months.map((m, i) => {
              const start = left + i * group + (group - (bar * 3 + gap * 2)) / 2;
              return (
                <g key={m.key} style={{ opacity: active == null || active === i ? 1 : 0.55 }}>
                  {series.map((s, j) => {
                    const value = m[s.key];
                    if (value === 0) return null;
                    const h = Math.max(2, Math.abs(y(value) - zero));
                    return <path key={s.key} d={barPath(start + j * (bar + gap), zero, bar, h, value > 0)} style={{ fill: s.fill }} />;
                  })}
                  <text x={left + i * group + group / 2} y={height - 10} textAnchor="middle" className="fill-muted-foreground text-[11px]">
                    {m.short}
                  </text>
                </g>
              );
            })}
            {/* One band per month, wider than any bar, so the pointer only has to be near. */}
            {months.map((m, i) => (
              <rect
                key={`hit-${m.key}`}
                x={left + i * group}
                y={top}
                width={group}
                height={plotHeight}
                fill="transparent"
                tabIndex={0}
                role="img"
                aria-label={`${m.label}: revenue ${wholeDollars(m.revenueCents)}, cost of sales ${wholeDollars(m.costCents)}, gross profit ${wholeDollars(m.profitCents)}`}
                className="outline-none focus-visible:stroke-[var(--foreground)] focus-visible:stroke-[1.5]"
                onPointerEnter={() => setActive(i)}
                onPointerMove={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
              />
            ))}
          </svg>
          {shown ? (
            <div role="status" className="pointer-events-none absolute top-1 z-10 w-52 rounded-xl bg-card px-3.5 py-3 text-sm shadow-[var(--shadow-soft)] ring-1 ring-foreground/10" style={flip ? { right: `calc(${100 - tipLeft}% + 1rem)` } : { left: `calc(${tipLeft}% + 1rem)` }}>
              <p className="mb-1.5 text-xs text-muted-foreground">{shown.label}</p>
              <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1">
                {series.map((s) => (
                  <div key={s.key} className="contents">
                    <dt className="flex items-center gap-1.5 text-muted-foreground">
                      <span aria-hidden className="inline-block h-0.5 w-3 rounded-full" style={{ background: s.ink }} />
                      {s.label}
                    </dt>
                    <dd className={`text-right font-semibold ${figures} ${shown[s.key] < 0 ? "text-destructive" : ""}`}>{wholeDollars(shown[s.key])}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}
        </div>
      </div>
      <details className="mt-4 text-sm print:hidden">
        <summary className="cursor-pointer text-muted-foreground underline-offset-4 hover:underline pointer-coarse:py-2">Show as a Table</summary>
        <div className="mt-3 overflow-x-auto rounded-xl ring-1 ring-foreground/[0.06]">
          <table className="w-full min-w-[30rem] text-left">
            <caption className="sr-only">Revenue, cost of sales and gross profit by month, before GST</caption>
            <thead>
              <tr className="text-xs text-muted-foreground">
                <th scope="col" className="px-4 py-2 font-medium">Month</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Revenue</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Cost of Sales</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Gross Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {months.map((m) => (
                <tr key={m.key}>
                  <th scope="row" className="px-4 py-2 font-normal">{m.label}</th>
                  <td className={`px-4 py-2 text-right ${figures}`}>{wholeDollars(m.revenueCents)}</td>
                  <td className={`px-4 py-2 text-right ${figures}`}>{wholeDollars(m.costCents)}</td>
                  <td className={`px-4 py-2 text-right ${figures} ${m.profitCents < 0 ? "text-destructive" : ""}`}>{wholeDollars(m.profitCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
