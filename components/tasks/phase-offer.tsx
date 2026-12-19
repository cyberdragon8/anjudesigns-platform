"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { movePhaseTasks } from "@/app/(app)/projects/task-actions";
import { failureText, smallButton, solidButton } from "./task-bits";

export type PhaseOffer = { phaseId: string; name: string; days: number; count: number };

/** After a phase's dates move, asks whether the dated tasks inside it should move by the same number of days. */
export function PhaseMoveOffer({ offer, onDone }: { offer: PhaseOffer; onDone: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const far = `${Math.abs(offer.days)} ${Math.abs(offer.days) === 1 ? "day" : "days"} ${offer.days > 0 ? "later" : "earlier"}`;
  return (
    <div role="group" aria-label="Move the tasks in this phase" className="mb-5 rounded-2xl border-l-4 border-brand bg-card px-5 py-4 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
      <p role="status" className="text-[15px]">
        <span className="font-semibold">
          The {offer.name} phase now starts {far}.
        </span>{" "}
        {offer.count === 1 ? "It holds 1 open task with dates." : `It holds ${offer.count} open tasks with dates.`} Move {offer.count === 1 ? "it" : "them"} {far} too?
      </p>
      {error ? (
        <p role="alert" className="mt-2 text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          className={solidButton}
          onClick={async () => {
            setBusy(true);
            const result = await movePhaseTasks(offer.phaseId, offer.days).catch(() => null);
            setBusy(false);
            if (!result || !result.ok) return setError(failureText(result));
            toast.success(`${result.moved} ${result.moved === 1 ? "task" : "tasks"} moved`);
            onDone();
            router.refresh();
          }}
        >
          {busy ? "Moving" : "Move the Tasks"}
        </button>
        <button type="button" className={smallButton} onClick={onDone}>
          Leave the Tasks
        </button>
      </div>
    </div>
  );
}
