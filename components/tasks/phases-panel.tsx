"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";
import { deletePhase, savePhase } from "@/app/(app)/projects/task-actions";
import { ConfirmInline } from "@/components/ui/confirm-inline";
import type { PhaseView } from "@/lib/tasks/model";
import { phaseSchema } from "@/lib/validation/tasks";
import { PhaseMoveOffer, type PhaseOffer } from "./phase-offer";
import { control, failureText, fieldError, smallButton } from "./task-bits";

type Errors = Partial<Record<"name" | "plannedStart" | "plannedEnd" | "form", string>>;

function check(values: { name: string; plannedStart: string; plannedEnd: string }) {
  const parsed = phaseSchema.safeParse(values);
  if (parsed.success) return { data: parsed.data, errors: {} as Errors };
  const errors: Errors = {};
  for (const issue of parsed.error.issues) errors[String(issue.path[0] ?? "form") as keyof Errors] ??= issue.message;
  return { data: null, errors };
}

/** One phase: its name (fixed for a stage's phase), planned start and end, saved together. */
function PhaseRow({ projectId, phase, taskCount, onOffer }: { projectId: string; phase: PhaseView | null; taskCount: number; onOffer: (offer: PhaseOffer) => void }) {
  const router = useRouter();
  const id = useId();
  const [name, setName] = useState(phase?.name ?? "");
  const [plannedStart, setStart] = useState(phase?.plannedStart ?? "");
  const [plannedEnd, setEnd] = useState(phase?.plannedEnd ?? "");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const custom = !phase || !phase.stage;
  const label = phase ? phase.name : "new phase";
  // A message that is showing clears as soon as the field is put right.
  const recheck = (next: { name: string; plannedStart: string; plannedEnd: string }) => {
    if (Object.keys(errors).length) setErrors(check(next).errors);
  };

  return (
    <form
      aria-label={phase ? `${phase.name} phase` : "Add a phase"}
      noValidate
      className="grid gap-2 px-6 py-4 sm:px-8"
      onSubmit={async (e) => {
        e.preventDefault();
        const checked = check({ name, plannedStart, plannedEnd });
        setErrors(checked.errors);
        if (!checked.data) return;
        setBusy(true);
        const result = await savePhase(projectId, phase?.id ?? null, checked.data).catch(() => null);
        setBusy(false);
        if (!result || !result.ok) return setErrors({ form: failureText(result) });
        toast.success(phase ? "Phase saved" : "Phase added");
        if (!phase) {
          setName("");
          setStart("");
          setEnd("");
        } else if (result.tasksToMove) onOffer({ phaseId: phase.id, name: phase.name, days: result.movedDays, count: result.tasksToMove });
        router.refresh();
      }}
    >
      <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
        <div className="grid gap-1">
          {custom ? (
            <>
              <label htmlFor={`${id}-name`} className="text-sm font-medium">
                {phase ? "Phase Name" : "New Phase Name"}
              </label>
              <input id={`${id}-name`} value={name} maxLength={60} placeholder={phase ? undefined : "For example, Defects or Styling Day"} autoComplete="off" className={control} aria-invalid={errors.name ? true : undefined} aria-describedby={errors.name ? `${id}-name-error` : undefined} onChange={(e) => { setName(e.target.value); recheck({ name: e.target.value, plannedStart, plannedEnd }); }} onBlur={() => name.trim() && setErrors((prev) => ({ ...prev, name: check({ name, plannedStart, plannedEnd }).errors.name }))} />
            </>
          ) : (
            <p className="flex min-h-11 flex-wrap items-center gap-2 text-[15px] font-semibold pointer-fine:min-h-10">
              {phase.name}
              {phase.current ? <span className="text-sm font-medium text-brand">Current Stage</span> : null}
            </p>
          )}
        </div>
        <div className="grid gap-1">
          <label htmlFor={`${id}-start`} className="text-sm font-medium">
            Planned Start<span className="sr-only"> of {label}</span>
          </label>
          <input id={`${id}-start`} type="date" value={plannedStart} className={control} aria-invalid={errors.plannedStart ? true : undefined} aria-describedby={errors.plannedStart ? `${id}-start-error` : undefined} onChange={(e) => { setStart(e.target.value); recheck({ name, plannedStart: e.target.value, plannedEnd }); }} />
        </div>
        <div className="grid gap-1">
          <label htmlFor={`${id}-end`} className="text-sm font-medium">
            Planned End<span className="sr-only"> of {label}</span>
          </label>
          <input id={`${id}-end`} type="date" value={plannedEnd} className={control} aria-invalid={errors.plannedEnd ? true : undefined} onChange={(e) => { setEnd(e.target.value); recheck({ name, plannedStart, plannedEnd: e.target.value }); }} />
        </div>
        <button type="submit" disabled={busy} className={smallButton}>
          {busy ? "Saving" : phase ? "Save Dates" : "Add Phase"}
          {phase ? <span className="sr-only"> for {phase.name}</span> : null}
        </button>
      </div>
      {errors.name ? (
        <p id={`${id}-name-error`} role="alert" className={fieldError}>
          {errors.name}
        </p>
      ) : null}
      {errors.plannedStart ? (
        <p id={`${id}-start-error`} role="alert" className={fieldError}>
          {errors.plannedStart}
        </p>
      ) : null}
      {errors.plannedEnd || errors.form ? (
        <p role="alert" className={fieldError}>
          {errors.plannedEnd ?? errors.form}
        </p>
      ) : null}
      {phase ? (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
          <span>
            {taskCount} {taskCount === 1 ? "task" : "tasks"}
          </span>
          {custom ? (
            <ConfirmInline
              label="Remove Phase"
              ariaLabel={`Remove the ${phase.name} phase`}
              confirmLabel="Remove the Phase"
              keepLabel="Keep the Phase"
              message={taskCount ? "Its tasks stay on the project with no phase." : undefined}
              onConfirm={async () => {
                const result = await deletePhase(phase.id).catch(() => null);
                if (!result || !result.ok) return setErrors({ form: failureText(result) });
                toast.success("Phase removed");
                router.refresh();
              }}
            />
          ) : null}
        </div>
      ) : null}
    </form>
  );
}

/**
 * A project's phases: one for each stage, plus any of the studio's own. Dates are optional. When a phase with
 * dated tasks moves, the screen offers to move those tasks by the same number of days.
 */
export function PhasesPanel({ projectId, phases, taskCounts }: { projectId: string; phases: PhaseView[]; taskCounts: Record<string, number> }) {
  const [offer, setOffer] = useState<PhaseOffer | null>(null);
  return (
    <div>
      {offer ? (
        <div className="px-6 pt-5 sm:px-8">
          <PhaseMoveOffer offer={offer} onDone={() => setOffer(null)} />
        </div>
      ) : null}
      <ul aria-label="Phases" className="divide-y divide-border/70">
        {phases.map((phase) => (
          // The row starts again when the saved dates change, for example after dragging the phase on the timeline.
          <li key={`${phase.id}:${phase.name}:${phase.plannedStart}:${phase.plannedEnd}`} className={phase.current ? "bg-brand/[0.04]" : undefined}>
            <PhaseRow projectId={projectId} phase={phase} taskCount={taskCounts[phase.id] ?? 0} onOffer={setOffer} />
          </li>
        ))}
        <li>
          <PhaseRow projectId={projectId} phase={null} taskCount={0} onOffer={setOffer} />
        </li>
      </ul>
    </div>
  );
}
