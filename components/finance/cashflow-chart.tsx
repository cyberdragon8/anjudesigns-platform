"use client";

import { useState } from "react";
import { figures } from "@/components/finance/ui";
import { wholeDollars as formatMoney } from "@/lib/finance/format";

// The forecast as two plots that share their weeks: the running balance as a line, and money in and out as bars
// either side of zero. Two plots, because a balance and a week's movement are different sizes and each needs its
// own scale. Money out carries a hatch and sits below the line, so the two never rely on colour alone. Pointing at
// or tabbing to a week reads out all of its figures, and the same figures are in a table underneath.

export type ChartBucket = { key: string; label: string; short: string; inCents: number; outCents: number; netCents: number; closingCents: number; lowest: boolean };

// Short axis amounts: $12k, $1.2m.
function axisMoney(cents: number) {
  const dollars = cents / 100;
  const abs = Math.abs(dollars);
  const sign = dollars < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}$${Number((abs / 1_000_000).toFixed(1))}m`;
  if (abs >= 1000) return `${sign}$${Number((abs / 1000).toFixed(1))}k`;
  return `${sign}$${Math.round(abs)}`;
}

// A round number at or above a value, so the axis ends on something easy to read: 1, 2, 2.5 or 5 times a power of ten.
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

const width = 760;
const left = 56;
const right = 16;

export function CashflowChart({ buckets, hasOpening, unit }: { buckets: ChartBucket[]; hasOpening: boolean; unit: "Week" | "Month" }) {
  const [active, setActive] = useState<number | null>(null);
  const balanceName = hasOpening ? "Balance" : "Running Net";
  const slot = (width - left - right) / buckets.length;
  const centre = (i: number) => left + slot * i + slot / 2;
  const empty = buckets.every((b) => b.inCents === 0 && b.outCents === 0);

  // ----- The balance plot -----
  const balanceTop = 26;
  const balanceHeight = 150;
  const closings = buckets.map((b) => b.closingCents);
  const high = niceCeil(Math.max(0, ...closings));
  const low = -niceCeil(Math.max(0, ...closings.map((c) => -c)));
  const span = high - low || 1;
  const by = (v: number) => balanceTop + ((high - v) / span) * balanceHeight;
  const balanceTicks = [...new Set([high, 0, low])];
  const line = buckets.map((b, i) => `${i === 0 ? "M" : "L"}${centre(i).toFixed(1)},${by(b.closingCents).toFixed(1)}`).join(" ");
  const lowestIndex = buckets.findIndex((b) => b.lowest);

  // ----- The money in and out plot -----
  const flowTop = balanceTop + balanceHeight + 54;
  const flowHalf = 62;
  const flowZero = flowTop + flowHalf;
  const flowMax = niceCeil(Math.max(1, ...buckets.map((b) => Math.max(b.inCents, b.outCents))));
  const bar = Math.min(24, slot - 14);
  const flowHeight = (v: number) => (v <= 0 ? 0 : Math.max(2, (v / flowMax) * flowHalf));
  const height = flowZero + flowHalf + 34;

  const shown = active != null ? buckets[active] : null;
  // The readout sits beside the week it describes, and flips to the other side past the middle so it stays in view.
  const tipLeft = active != null ? (centre(active) / width) * 100 : 0;
  const flip = active != null && active >= buckets.length / 2;

  return (
    <div>
      <ul aria-label="Chart key" className="mb-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <li className="flex items-center gap-2">
          <svg aria-hidden viewBox="0 0 18 14" className="h-3.5 w-[18px]">
            <line x1="1" y1="7" x2="17" y2="7" style={{ stroke: "var(--slate)", strokeWidth: 2, strokeLinecap: "round" }} />
          </svg>
          {balanceName}
        </li>
        <li className="flex items-center gap-2">
          <svg aria-hidden viewBox="0 0 14 14" className="size-3.5">
            <rect width="14" height="14" rx="3" style={{ fill: "var(--sage)" }} />
          </svg>
          Money In
        </li>
        <li className="flex items-center gap-2">
          <svg aria-hidden viewBox="0 0 14 14" className="size-3.5">
            <rect width="14" height="14" rx="3" style={{ fill: "url(#cashflow-out-hatch)" }} />
          </svg>
          Money Out
        </li>
      </ul>

      {empty ? (
        <p className="rounded-xl bg-background/60 px-4 py-6 text-muted-foreground ring-1 ring-foreground/[0.06]">Nothing is expected in or out in this time. Unpaid invoices, supplier bills and order payments appear here as they are recorded.</p>
      ) : null}

      <div className={empty ? "sr-only" : "overflow-x-auto"}>
        <div className="relative min-w-[40rem]" onPointerLeave={() => setActive(null)}>
          <svg role="group" aria-label={`${balanceName}, money in and money out by ${unit.toLowerCase()}. The same figures are in the table below.`} viewBox={`0 0 ${width} ${height}`} className="h-auto w-full">
            <defs>
              <pattern id="cashflow-out-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="6" height="6" style={{ fill: "var(--clay)" }} />
                <line x1="0" y1="0" x2="0" y2="6" style={{ stroke: "var(--card)", strokeWidth: 1.6, opacity: 0.55 }} />
              </pattern>
            </defs>

            <text x={left} y={12} className="fill-muted-foreground text-[11px] font-medium">
              {balanceName} at the End of Each {unit}
            </text>
            {balanceTicks.map((t) => (
              <g key={`b${t}`}>
                <line x1={left} x2={width - right} y1={by(t)} y2={by(t)} style={{ stroke: "var(--border)", strokeWidth: t === 0 ? 1.2 : 1 }} />
                <text x={left - 8} y={by(t) + 4} textAnchor="end" className={`fill-muted-foreground text-[11px] ${figures}`}>
                  {axisMoney(t)}
                </text>
              </g>
            ))}
            <path d={line} fill="none" style={{ stroke: "var(--slate)", strokeWidth: 2, strokeLinejoin: "round", strokeLinecap: "round" }} />
            {lowestIndex >= 0 ? (
              <g>
                <circle cx={centre(lowestIndex)} cy={by(buckets[lowestIndex].closingCents)} r={5} style={{ fill: "var(--slate)", stroke: "var(--card)", strokeWidth: 2 }} />
                <text
                  x={Math.min(width - right - 4, Math.max(left + 4, centre(lowestIndex)))}
                  y={by(buckets[lowestIndex].closingCents) + (by(buckets[lowestIndex].closingCents) > balanceTop + balanceHeight - 20 ? -12 : 20)}
                  textAnchor={lowestIndex === 0 ? "start" : lowestIndex === buckets.length - 1 ? "end" : "middle"}
                  className={`fill-foreground text-[11px] font-medium ${figures}`}
                >
                  Lowest {formatMoney(buckets[lowestIndex].closingCents)}
                </text>
              </g>
            ) : null}

            <text x={left} y={flowTop - 14} className="fill-muted-foreground text-[11px] font-medium">
              Money In and Money Out Each {unit}
            </text>
            {[flowMax, 0, -flowMax].map((t) => {
              const y = flowZero - (t / flowMax) * flowHalf;
              return (
                <g key={`f${t}`}>
                  <line x1={left} x2={width - right} y1={y} y2={y} style={{ stroke: "var(--border)", strokeWidth: t === 0 ? 1.2 : 1 }} />
                  <text x={left - 8} y={y + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">
                    {axisMoney(Math.abs(t))}
                  </text>
                </g>
              );
            })}
            {buckets.map((b, i) => (
              <g key={b.key} style={{ opacity: active == null || active === i ? 1 : 0.55 }}>
                {b.inCents > 0 ? <path d={barPath(centre(i) - bar / 2, flowZero - 1, bar, flowHeight(b.inCents), true)} style={{ fill: "var(--sage)" }} /> : null}
                {b.outCents > 0 ? <path d={barPath(centre(i) - bar / 2, flowZero + 1, bar, flowHeight(b.outCents), false)} style={{ fill: "url(#cashflow-out-hatch)" }} /> : null}
                <text x={centre(i)} y={height - 10} textAnchor="middle" className="fill-muted-foreground text-[11px]">
                  {b.short}
                </text>
              </g>
            ))}

            {active != null ? <line x1={centre(active)} x2={centre(active)} y1={balanceTop} y2={flowZero + flowHalf} style={{ stroke: "var(--muted-foreground)", strokeWidth: 1 }} /> : null}
            {active != null ? <circle cx={centre(active)} cy={by(buckets[active].closingCents)} r={4} style={{ fill: "var(--slate)", stroke: "var(--card)", strokeWidth: 2 }} /> : null}

            {/* One band per week across both plots, wider than any mark, so the pointer only has to be near. */}
            {buckets.map((b, i) => (
              <rect
                key={`hit-${b.key}`}
                x={left + slot * i}
                y={balanceTop - 6}
                width={slot}
                height={flowZero + flowHalf - balanceTop + 12}
                fill="transparent"
                tabIndex={0}
                role="img"
                aria-label={`${b.label}: ${formatMoney(b.inCents)} in, ${formatMoney(b.outCents)} out, net ${formatMoney(b.netCents)}, ${balanceName.toLowerCase()} ${formatMoney(b.closingCents)}${b.lowest ? ", the lowest point" : ""}`}
                className="outline-none focus-visible:stroke-[var(--foreground)] focus-visible:stroke-[1.5]"
                onPointerEnter={() => setActive(i)}
                onPointerMove={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
              />
            ))}
          </svg>

          {shown && active != null ? (
            <div
              role="status"
              className="pointer-events-none absolute top-2 z-10 w-52 rounded-xl bg-card px-3.5 py-3 text-sm shadow-[var(--shadow-soft)] ring-1 ring-foreground/10"
              style={flip ? { right: `calc(${100 - tipLeft}% + 0.75rem)` } : { left: `calc(${tipLeft}% + 0.75rem)` }}
            >
              <p className="mb-1.5 text-xs text-muted-foreground">
                {shown.label}
                {shown.lowest ? ", Lowest Point" : ""}
              </p>
              <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1">
                <dt className="flex items-center gap-1.5 text-muted-foreground">
                  <span aria-hidden className="inline-block h-0.5 w-3 rounded-full" style={{ background: "var(--slate)" }} />
                  {balanceName}
                </dt>
                <dd className={`text-right font-semibold ${figures}`}>{formatMoney(shown.closingCents)}</dd>
                <dt className="flex items-center gap-1.5 text-muted-foreground">
                  <span aria-hidden className="inline-block h-0.5 w-3 rounded-full" style={{ background: "var(--sage)" }} />
                  Money In
                </dt>
                <dd className={`text-right font-semibold ${figures}`}>{formatMoney(shown.inCents)}</dd>
                <dt className="flex items-center gap-1.5 text-muted-foreground">
                  <span aria-hidden className="inline-block h-0.5 w-3 rounded-full" style={{ background: "var(--clay)" }} />
                  Money Out
                </dt>
                <dd className={`text-right font-semibold ${figures}`}>{formatMoney(shown.outCents)}</dd>
                <dt className="text-muted-foreground">Net</dt>
                <dd className={`text-right font-semibold ${figures}`}>{formatMoney(shown.netCents)}</dd>
              </dl>
            </div>
          ) : null}
        </div>
      </div>

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-muted-foreground underline-offset-4 hover:underline pointer-coarse:py-2">Show as a Table</summary>
        <div className="mt-3 overflow-x-auto rounded-xl ring-1 ring-foreground/[0.06]">
          <table className="w-full min-w-[34rem] text-left">
            <caption className="sr-only">
              Money in, money out, net and {balanceName.toLowerCase()} by {unit.toLowerCase()}
            </caption>
            <thead>
              <tr className="text-xs text-muted-foreground">
                <th scope="col" className="px-4 py-2 font-medium">{unit}</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Money In</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Money Out</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Net</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">{balanceName}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {buckets.map((b) => (
                <tr key={b.key}>
                  <th scope="row" className="px-4 py-2 font-normal">
                    {b.label}
                    {b.lowest ? <span className="ml-2 text-xs text-muted-foreground">Lowest Point</span> : null}
                  </th>
                  <td className={`px-4 py-2 text-right ${figures}`}>{formatMoney(b.inCents)}</td>
                  <td className={`px-4 py-2 text-right ${figures}`}>{formatMoney(b.outCents)}</td>
                  <td className={`px-4 py-2 text-right ${figures} ${b.netCents < 0 ? "text-destructive" : ""}`}>{formatMoney(b.netCents)}</td>
                  <td className={`px-4 py-2 text-right ${figures} ${b.closingCents < 0 ? "text-destructive" : ""}`}>{formatMoney(b.closingCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
