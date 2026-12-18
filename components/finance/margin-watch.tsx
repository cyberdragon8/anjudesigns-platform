import Link from "next/link";
import { Panel, Pill } from "@/components/ui/panel";
import { marginHealthLabels, marginPercent, type MarginHealth } from "@/lib/pricing/guardrail";
import { formatMoney } from "@/lib/pricing/money";

// Margin Watch: projects whose selections earn less than their target, worst first. Studio only.

export type MarginWatchRow = { id: string; name: string; clientName: string | null; marginBps: number; targetBps: number; marginExGstCents: number; health: MarginHealth };

/** The planned margin on a project's selections against its target and the studio's guardrails. Null when nothing is priced yet. */
export function marginWatchRow(input: { id: string; name: string; clientName: string | null; plannedMarginBps: number | null; plannedMarginExGstCents: number; targetBps: number; warnBelowBps: number | null; blockBelowBps: number | null }): MarginWatchRow | null {
  if (input.plannedMarginBps == null || input.plannedMarginBps >= input.targetBps) return null;
  const minimum = input.blockBelowBps ?? input.warnBelowBps;
  return { id: input.id, name: input.name, clientName: input.clientName, marginBps: input.plannedMarginBps, targetBps: input.targetBps, marginExGstCents: input.plannedMarginExGstCents, health: minimum != null && input.plannedMarginBps < minimum ? "below_minimum" : "below_target" };
}

export function MarginWatch({ rows, canChangeGuardrails }: { rows: MarginWatchRow[]; canChangeGuardrails: boolean }) {
  const sorted = [...rows].sort((a, b) => a.marginBps - a.targetBps - (b.marginBps - b.targetBps) || a.name.localeCompare(b.name));
  return (
    <Panel
      as="div"
      title="Margin Watch"
      description="Projects still running whose selections earn less than their target margin, furthest below first. Planned margin, before GST."
      action={
        canChangeGuardrails ? (
          <Link href="/settings/accounting#margin-guardrails" className="underline underline-offset-4">
            Margin Guardrails
          </Link>
        ) : null
      }
      flush
    >
      {sorted.length ? (
        <ul aria-label="Projects below their target margin" className="divide-y divide-border/70">
          {sorted.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-4 sm:px-8">
              <span className="min-w-0">
                <Link href={`/projects/${row.id}/schedule`} className="font-medium underline-offset-4 hover:underline">
                  {row.name}
                </Link>
                <span className="block text-sm text-muted-foreground">
                  {row.clientName ?? "No client yet"}, planned margin {formatMoney(row.marginExGstCents)}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <Pill tone="warn">{marginHealthLabels[row.health]}</Pill>
                <span className="text-sm text-muted-foreground">
                  <span className="font-medium text-destructive">{marginPercent(row.marginBps)}</span> against {marginPercent(row.targetBps)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-6 py-6 text-muted-foreground sm:px-8">Every running project is at or above its target margin. A project appears here when its selections earn less than its target.</p>
      )}
    </Panel>
  );
}
