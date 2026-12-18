import { cn } from "@/lib/utils";

// A small trend line for a figure tile: twelve months in a quiet ink, with the latest month marked. Each month has
// a hover area wider than the line that names the month and its value. The figure beside it, and the report's own
// tables, carry the numbers, so the line is never the only way to read them. Missing months leave a gap.

export function Sparkline({ values, labels, format, label, decorative, className }: { values: (number | null)[]; labels: string[]; format: (value: number) => string; label: string; decorative?: boolean; className?: string }) {
  const width = 120;
  const height = 32;
  const pad = 4;
  const known = values.filter((v): v is number => v != null);
  if (known.length < 2) return null;
  const max = Math.max(...known);
  const min = Math.min(0, ...known);
  const span = max - min || 1;
  const step = (width - pad * 2) / Math.max(1, values.length - 1);
  const x = (i: number) => pad + i * step;
  const y = (v: number) => pad + ((max - v) / span) * (height - pad * 2);
  // One path, broken where a month has no value.
  let d = "";
  values.forEach((v, i) => {
    if (v == null) return;
    d += `${i > 0 && values[i - 1] != null ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
  });
  const lastIndex = values.length - 1;
  const last = values[lastIndex];
  const summary = `${label}, last ${values.length} months: ${values.map((v, i) => `${labels[i]} ${v == null ? "none" : format(v)}`).join(", ")}`;

  return (
    <svg role={decorative ? undefined : "img"} aria-label={decorative ? undefined : summary} aria-hidden={decorative || undefined} viewBox={`0 0 ${width} ${height}`} className={cn("h-8 w-[7.5rem] overflow-visible", className)}>
      <path d={d} fill="none" style={{ stroke: "var(--muted-foreground)", strokeOpacity: 0.55, strokeWidth: 2, strokeLinejoin: "round", strokeLinecap: "round" }} vectorEffect="non-scaling-stroke" />
      {last != null ? <circle cx={x(lastIndex)} cy={y(last)} r={4} style={{ fill: "var(--brand)", stroke: "var(--card)", strokeWidth: 2 }} /> : null}
      {values.map((v, i) => (
        <rect key={labels[i] ?? i} x={x(i) - step / 2} y={0} width={step} height={height} fill="transparent">
          <title>{`${labels[i]}: ${v == null ? "None" : format(v)}`}</title>
        </rect>
      ))}
    </svg>
  );
}
