"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setMonthlySummary } from "@/app/(app)/reports/actions";
import { cn } from "@/lib/utils";

/** The studio admin's own switch for the monthly summary email. */
export function SummaryEmailSwitch({ initialOn }: { initialOn: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(initialOn);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Monthly Summary Email"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const next = !on;
          const result = await setMonthlySummary(next);
          if (!result.ok) {
            toast.error(result.formError);
            return;
          }
          setOn(result.on);
          toast.success(result.on ? "Monthly summary turned on" : "Monthly summary turned off");
          router.refresh();
        })
      }
      className="inline-flex min-h-11 items-center gap-3 rounded-full py-1 pl-1 pr-4 text-sm font-medium ring-1 ring-inset ring-foreground/15 transition-colors hover:ring-foreground/35 disabled:opacity-60"
    >
      <span aria-hidden className={cn("relative h-6 w-10 rounded-full transition-colors", on ? "bg-foreground" : "bg-foreground/20")}>
        <span className={cn("absolute top-1 size-4 rounded-full bg-card shadow-sm transition-[left]", on ? "left-5" : "left-1")} />
      </span>
      {on ? "On" : "Off"}
    </button>
  );
}
