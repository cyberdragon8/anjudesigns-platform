"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { dismissSetupChecklist } from "@/app/(app)/projects/setup-actions";
import { HelpTip } from "@/components/help-tip";
import { Button } from "@/components/ui/button";
import type { ChecklistItem } from "@/lib/setup/wizard";
import { cn } from "@/lib/utils";

// The Setup Checklist on a project's overview. It ticks itself from the project's own records, hides once every
// item is done, and can be dismissed for this project.
export function SetupChecklist({ projectId, items, done }: { projectId: string; items: ChecklistItem[]; done: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;

  const dismiss = async () => {
    setBusy(true);
    const result = await dismissSetupChecklist(projectId).catch(() => null);
    setBusy(false);
    if (!result?.ok) return toast.error("The checklist could not be hidden. Try again.");
    setHidden(true);
    router.refresh();
  };

  return (
    <section aria-labelledby="setup-checklist" data-guide="wizard.checklist.card" className="rise mt-6 rounded-2xl bg-card p-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="setup-checklist" className="flex items-center gap-1 text-[1.35rem] leading-tight">
            Setup Checklist <HelpTip tip="wizard.checklist" />
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {done} of {items.length} done. Each item ticks itself as the work is added.
          </p>
        </div>
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={dismiss}>
          {busy ? "Hiding" : "Dismiss"}
        </Button>
      </div>
      <ul aria-label="Setup checklist" className="mt-4 grid gap-x-6 gap-y-1 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.key} className="flex items-start gap-3 py-2">
            <span aria-hidden className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full ring-1", item.done ? "bg-foreground text-background ring-foreground" : "ring-foreground/30")}>
              {item.done ? <Check className="size-3" strokeWidth={2.6} /> : null}
            </span>
            <span className="min-w-0">
              <span className={cn("block font-medium", item.done && "text-muted-foreground")}>
                {item.label}
                <span className="sr-only">{item.done ? ", done" : ", not done yet"}</span>
              </span>
              {item.done ? (
                <span className="block text-[13px] text-muted-foreground">{item.detail}</span>
              ) : (
                <Link href={item.href} className="text-[13px] underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground">
                  {item.action}
                </Link>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
