"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { setStage } from "@/app/(app)/projects/actions";
import { HelpTip } from "@/components/help-tip";
import { stages, type Stage } from "@/lib/validation/projects";

export function StageSelect({ projectId, stage }: { projectId: string; stage: Stage }) {
  const router = useRouter();
  const id = useId();
  const [value, setValue] = useState(stage);
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm text-muted-foreground">
        Stage
      </label>
      <HelpTip tip="project.stage" />
      <select
        id={id}
        value={value}
        disabled={pending}
        className="h-10 rounded-xl border border-input bg-card px-3 text-sm font-medium"
        onChange={(e) => {
          const next = e.target.value as Stage;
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
        }}
      >
        {stages.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
    </div>
  );
}
