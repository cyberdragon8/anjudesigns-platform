"use client";

import { useState } from "react";
import { toast } from "sonner";
import { setWeeklySummaryEmail } from "@/app/(app)/settings/notifications/actions";
import { genericFailure } from "@/components/form/field";
import { cn } from "@/lib/utils";

/** Turns the Monday summary email on or off for the signed-in person. */
export function WeeklyEmailSwitch({ enabled }: { enabled: boolean }) {
  const [on, setOn] = useState(enabled);
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Email me the weekly project summary"
      disabled={busy}
      onClick={async () => {
        const next = !on;
        setOn(next);
        setBusy(true);
        const result = await setWeeklySummaryEmail(next).catch(() => null);
        setBusy(false);
        if (!result || !result.ok) {
          setOn(!next);
          return void toast.error(result?.formError ?? genericFailure);
        }
        toast.success(next ? "Weekly summary email turned on" : "Weekly summary email turned off");
      }}
      className="inline-flex min-h-11 items-center gap-3 text-[15px]"
    >
      <span className={cn("relative h-6 w-10 shrink-0 rounded-full transition-colors", on ? "bg-foreground" : "bg-muted ring-1 ring-inset ring-border")}>
        <span className={cn("absolute top-1 size-4 rounded-full shadow-sm transition-all", on ? "left-5 bg-background" : "left-1 bg-card")} />
      </span>
      <span className={on ? "font-medium" : "text-muted-foreground"}>{on ? "On" : "Off"}</span>
    </button>
  );
}
