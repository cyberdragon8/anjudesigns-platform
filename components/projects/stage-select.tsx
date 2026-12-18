"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setStage } from "@/app/(app)/projects/actions";
import { HelpTip } from "@/components/help-tip";
import { accentSoft, accentSolid, stageAccent } from "@/lib/ui/accents";
import { cn } from "@/lib/utils";
import { stages, type Stage } from "@/lib/validation/projects";

/**
 * The project's stage as a row of steps. Done steps carry a tick, the current one is filled, and tapping any
 * step moves the project there.
 */
export function StageSelect({ projectId, stage, dates }: { projectId: string; stage: Stage; dates?: string }) {
  const router = useRouter();
  const [value, setValue] = useState(stage);
  const [pending, startTransition] = useTransition();
  const current = stages.findIndex((s) => s.value === value);

  const choose = (next: Stage) => {
    if (next === value || pending) return;
    const previous = value;
    setValue(next);
    startTransition(async () => {
      const result = await setStage(projectId, next).catch(() => null);
      if (!result?.ok) {
        setValue(previous);
        toast.error("The stage could not be changed. Try again.");
        return;
      }
      toast.success("Stage updated");
      router.refresh();
    });
  };

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="flex items-center gap-2">
          <span className="eyebrow">Project Stage</span>
          <HelpTip tip="project.stage" />
        </p>
        {dates ? <p className="text-sm text-muted-foreground">{dates}</p> : null}
      </div>
      <div role="radiogroup" aria-label="Project stage" aria-busy={pending || undefined} className="mt-4 grid grid-cols-7 gap-1.5 max-sm:-mx-1 max-sm:flex max-sm:overflow-x-auto max-sm:px-1 max-sm:pb-1">
        {stages.map((s, i) => {
          const done = i < current;
          const on = i === current;
          return (
            <button
              key={s.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => choose(s.value)}
              className={cn(
                "group relative flex min-h-14 min-w-0 flex-col justify-between gap-2 overflow-hidden rounded-xl px-3 py-2.5 text-left text-[13px] transition-colors max-sm:min-w-28",
                on && cn(accentSolid[stageAccent[s.value]], "shadow-[var(--shadow-soft)]"),
                done && cn(accentSoft[stageAccent[s.value]], "hover:brightness-95"),
                !on && !done && "text-muted-foreground ring-1 ring-inset ring-border hover:text-foreground hover:ring-foreground/25",
              )}
            >
              {/* A coloured edge along the top shows each stage's colour, even before it is reached. */}
              {!on && !done ? <span aria-hidden className={cn("absolute inset-x-3 top-0 h-[3px] rounded-b-full opacity-60", accentSolid[stageAccent[s.value]])} /> : null}
              <span className="flex items-center justify-between gap-2">
                <span className={cn("text-[11px] font-semibold tabular-nums", on ? "opacity-75" : done ? "opacity-80" : "text-muted-foreground")}>{String(i + 1).padStart(2, "0")}</span>
                {done ? <Check aria-hidden className="size-3.5" strokeWidth={2.5} /> : null}
              </span>
              <span className={cn("truncate", on && "font-semibold")}>{s.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
