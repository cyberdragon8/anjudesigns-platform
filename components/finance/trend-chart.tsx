import type { TrendMonth } from "@/lib/finance/figures";
import { formatMoney } from "@/lib/pricing/money";

// Revenue, cost of sales and gross profit for each month, as grouped bars on one axis. Each bar has its own
// tooltip, the cost bars carry a hatch so the series never rely on colour alone, and the same figures are in
// a table underneath for screen readers and anyone who prefers numbers.

const series = [
  { key: "revenueCents", label: "Revenue", fill: "var(--slate)" },
  { key: "costCents", label: "Cost of Sales", fill: "url(#cost-hatch)" },
  { key: "profitCents", label: "Gross Profit", fill: "var(--sage)" },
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

export function TrendChart({ months }: { months: TrendMonth[] }) {
  const width = 760;
  const height = 260;
  const left = 56;
  const right = 8;
  const top = 12;
  const bottom = 30;
  const values = months.flatMap((m) => [m.revenueCents, m.costCents, m.profitCents]);
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  const plotHeight = height - top - bottom;
  const y = (v: number) => top + ((max - v) / span) * plotHeight;
  const zero = y(0);
  const group = (width - left - right) / months.length;
  const bar = Math.min(14, (group - 12) / 3);
  const ticks = [...new Set([max, Math.round(max / 2), 0, ...(min < 0 ? [min] : [])])];
  const empty = values.every((v) => v === 0);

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
      {empty ? (
        <p className="rounded-xl bg-background/60 px-4 py-6 text-muted-foreground ring-1 ring-foreground/[0.06]">No invoices or bills in the last twelve months yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <svg role="img" aria-label="Revenue, cost of sales and gross profit by month for the last twelve months. The same figures are in the table below." viewBox={`0 0 ${width} ${height}`} className="h-auto w-full min-w-[36rem]">
            <defs>
              <pattern id="cost-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="6" height="6" style={{ fill: "var(--clay)" }} />
                <line x1="0" y1="0" x2="0" y2="6" style={{ stroke: "var(--card)", strokeWidth: 1.6, opacity: 0.55 }} />
              </pattern>
            </defs>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={left} x2={width - right} y1={y(t)} y2={y(t)} style={{ stroke: "var(--border)", strokeWidth: t === 0 ? 1.2 : 0.8 }} />
                <text x={left - 8} y={y(t) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">
                  {axisMoney(t)}
                </text>
              </g>
            ))}
            {months.map((m, i) => {
              const start = left + i * group + (group - (bar * 3 + 4)) / 2;
              return (
                <g key={m.key}>
                  {series.map((s, j) => {
                    const value = m[s.key];
                    if (value === 0) return null;
                    const yTop = value > 0 ? y(value) : zero;
                    const h = Math.max(1, Math.abs(y(value) - zero));
                    return (
                      <rect key={s.key} x={start + j * (bar + 2)} y={yTop} width={bar} height={h} rx={Math.min(3, bar / 3)} style={{ fill: s.fill }}>
                        <title>{`${m.label}, ${s.label}: ${formatMoney(value)}`}</title>
                      </rect>
                    );
                  })}
                  <text x={left + i * group + group / 2} y={height - 10} textAnchor="middle" className="fill-muted-foreground text-[11px]">
                    {m.short}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
      <details className="mt-4 text-sm">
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
                  <td className="px-4 py-2 text-right">{formatMoney(m.revenueCents)}</td>
                  <td className="px-4 py-2 text-right">{formatMoney(m.costCents)}</td>
                  <td className={`px-4 py-2 text-right ${m.profitCents < 0 ? "text-destructive" : ""}`}>{formatMoney(m.profitCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
