"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";
import { applyOptimise, previewOptimise } from "@/app/(app)/projects/selection-actions";
import { FormError, genericFailure } from "@/components/form/field";
import { HelpTip } from "@/components/help-tip";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { formatMoney } from "@/lib/pricing/money";
import { minFitOptions } from "@/lib/validation/selection";

type Preview = { changes: { room: string; slot: string; from: string | null; to: string | null }[]; unfilled: string[]; marginCents: number; marginBeforeCents: number; spendCents: number; hasBudget: boolean };

// Works out the highest margin selection that stays in budget, shows what would change, and applies it on confirm.
export function OptimisePanel({ projectId }: { projectId: string }) {
  const router = useRouter();
  const id = useId();
  const [minFit, setMinFit] = useState("60");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(apply: boolean) {
    setError(null);
    setBusy(true);
    const result = await (apply ? applyOptimise(projectId, minFit) : previewOptimise(projectId, minFit)).catch(() => null);
    setBusy(false);
    if (!result) return setError(genericFailure);
    if (!result.ok) return setError(result.formError);
    if ("changed" in result) {
      toast.success(result.changed === 1 ? "1 selection updated" : `${result.changed} selections updated`);
      setPreview(null);
      router.refresh();
    } else setPreview(result);
  }

  return (
    <Panel
      as="div"
      title={
        <span className="flex items-center gap-2">
          Best Margin Within Budget <HelpTip tip="schedule.optimise" />
        </span>
      }
      description="Picks one option for each item to earn the most margin without going over the project or room budgets. Locked choices are left alone."
    >
      <div className="flex flex-wrap items-end gap-4">
        <div className="grid gap-1.5">
          <div className="flex items-center gap-1.5">
            <label htmlFor={id} className="text-sm font-medium">
              Only Use Options With a Style Fit Of
            </label>
            <HelpTip tip="schedule.minFit" />
          </div>
          <select
            id={id}
            value={minFit}
            className="h-10 min-w-56 rounded-full border border-input bg-background px-4 text-sm"
            onChange={(e) => {
              setMinFit(e.target.value);
              setPreview(null);
            }}
          >
            {minFitOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <Button type="button" variant={preview ? "outline" : "default"} disabled={busy} onClick={() => run(false)}>
          {busy && !preview ? "Working It Out" : "Show Me the Best Mix"}
        </Button>
      </div>

      {preview ? (
        <div role="status" className="mt-6 rounded-xl bg-background/70 p-5 ring-1 ring-foreground/[0.06] sm:p-6">
          {preview.changes.length === 0 ? (
            <p className="font-medium">Your current selections are already the best mix for this budget and style fit.</p>
          ) : (
            <>
              <p className="font-medium">
                {preview.changes.length === 1 ? "1 change" : `${preview.changes.length} changes`} would take margin from {formatMoney(preview.marginBeforeCents)} to {formatMoney(preview.marginCents)} before GST.
              </p>
              <ul className="mt-4 grid gap-2 text-sm">
                {preview.changes.map((c) => (
                  <li key={`${c.room}-${c.slot}`} className="border-l-2 border-brand/50 pl-3 leading-relaxed">
                    <span className="font-medium">
                      {c.slot}, {c.room}:
                    </span>{" "}
                    {c.from && c.to ? `${c.from} becomes ${c.to}` : c.to ? `select ${c.to}` : `clear ${c.from}, nothing suitable fits the budget`}
                  </li>
                ))}
              </ul>
            </>
          )}
          {preview.unfilled.length ? <p className="mt-3 text-sm">Left without a selection because nothing suitable fits: {preview.unfilled.join(", ")}.</p> : null}
          {!preview.hasBudget ? <p className="mt-3 text-sm text-muted-foreground">This project has no budget set, so only room budgets limit the result.</p> : null}
          {preview.changes.length ? (
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <Button type="button" disabled={busy} onClick={() => run(true)}>
                {busy ? "Applying" : "Apply These Changes"}
              </Button>
              <button type="button" className="text-sm underline underline-offset-4" onClick={() => setPreview(null)}>
                Keep My Selections
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="mt-3">
        <FormError message={error} />
      </div>
    </Panel>
  );
}
