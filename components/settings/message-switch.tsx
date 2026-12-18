"use client";

import { useState } from "react";
import { toast } from "sonner";
import { setMessagePreference } from "@/app/(app)/settings/notifications/actions";
import { genericFailure } from "@/components/form/field";
import { cn } from "@/lib/utils";

/** Turns one kind of optional message on or off for the signed-in person. */
export function MessageSwitch({ kind, name, enabled, label, toastName }: { kind: string; name: string; enabled: boolean; label?: string; toastName?: string }) {
  const [on, setOn] = useState(enabled);
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label ?? `Send me ${name}`}
      disabled={busy}
      onClick={async () => {
        const next = !on;
        setOn(next);
        setBusy(true);
        const result = await setMessagePreference(kind, next).catch(() => null);
        setBusy(false);
        if (!result || !result.ok) {
          setOn(!next);
          return void toast.error(result?.formError ?? genericFailure);
        }
        toast.success(`${toastName ?? name} turned ${next ? "on" : "off"}`);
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
