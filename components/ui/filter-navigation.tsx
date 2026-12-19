"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useOptimistic, useRef, useTransition, type ReactNode } from "react";
import { cn } from "@/lib/utils";

// Filter bars keep their choices in the page address. This is the one place that decides how a change is applied,
// so every filter bar feels the same: the control shows the new choice straight away, the results follow.

export type FilterChanges = Record<string, string | null | undefined>;
type ApplyOptions = { history?: "replace" | "push" };

export type FilterNavigation = {
  /** True from the moment a filter changes until the new results are on screen. */
  pending: boolean;
  /** What a filter is set to. The new choice shows at once, before the address has caught up. */
  value: (key: string) => string;
  /** Applies changes now. An empty value removes the filter. Does nothing when nothing would change. */
  apply: (changes: FilterChanges, options?: ApplyOptions) => void;
  /** Applies changes a moment after the last call, for fields that are typed in. */
  applySoon: (changes: FilterChanges, delayMs?: number) => void;
  /** Drops anything still waiting on the typing delay, for when the person is leaving the page instead. */
  cancel: () => void;
};

const TYPING_DELAY_MS = 300;

/**
 * Reads and changes the filters in the page address.
 * `reset` names the parts of the address that any change clears, such as the page number.
 */
export function useFilterNavigation({ reset }: { reset?: readonly string[] } = {}): FilterNavigation {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  // Choices made since the address last changed. React drops them once the new page has arrived.
  const [chosen, choose] = useOptimistic<Record<string, string>, Record<string, string>>({}, (state, changes) => ({ ...state, ...changes }));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queued = useRef<FilterChanges | null>(null);
  const resetKeys = (reset ?? []).join(",");

  const value = useCallback((key: string) => (key in chosen ? chosen[key] : (params.get(key) ?? "")), [chosen, params]);

  const apply = useCallback(
    (changes: FilterChanges, { history = "replace" }: ApplyOptions = {}) => {
      // Anything still waiting on the typing delay goes with this change, so it is not lost.
      const all = { ...queued.current, ...changes };
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      queued.current = null;

      // Start from where the filters are heading, which may be ahead of the address.
      const next = new URLSearchParams(params);
      for (const [key, v] of Object.entries(chosen)) {
        if (v) next.set(key, v);
        else next.delete(key);
      }
      const differs = Object.entries(all).some(([key, v]) => (next.get(key) ?? "") !== (v ?? ""));
      if (!differs) return;

      const shown: Record<string, string> = {};
      for (const key of resetKeys ? resetKeys.split(",") : []) {
        next.delete(key);
        shown[key] = "";
      }
      for (const [key, v] of Object.entries(all)) {
        if (v) next.set(key, v);
        else next.delete(key);
        shown[key] = v ?? "";
      }
      const query = next.toString();
      const url = query ? `${pathname}?${query}` : pathname;
      startTransition(() => {
        choose(shown);
        if (history === "push") router.push(url, { scroll: false });
        else router.replace(url, { scroll: false });
      });
    },
    [params, chosen, resetKeys, pathname, router, choose],
  );

  // The typing delay calls whichever apply is current when it fires, not the one from when the key was pressed.
  const latest = useRef(apply);
  useEffect(() => {
    latest.current = apply;
  }, [apply]);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const applySoon = useCallback((changes: FilterChanges, delayMs = TYPING_DELAY_MS) => {
    queued.current = { ...queued.current, ...changes };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => latest.current({}), delayMs);
  }, []);

  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    queued.current = null;
  }, []);

  return { pending, value, apply, applySoon, cancel };
}

/** A thin moving line that shows new results are on their way. It takes no space when nothing is loading. */
export function PendingLine({ pending, className }: { pending: boolean; className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none h-0.5 overflow-hidden rounded-full transition-opacity delay-100 duration-150", pending ? "opacity-100" : "opacity-0 delay-0", className)}>
      {pending ? <div className="progress-slide h-full w-2/5 rounded-full bg-foreground/45" /> : null}
    </div>
  );
}

/** Says "Updating" (or another short label) to people who can see it and to screen readers, without moving anything else on the page. */
export function PendingNote({ pending, label = "Updating", className }: { pending: boolean; label?: string; className?: string }) {
  return (
    <span aria-live="polite" className={cn("text-sm text-muted-foreground transition-opacity delay-150 duration-150", pending ? "opacity-100" : "opacity-0 delay-0", className)}>
      {pending ? label : ""}
    </span>
  );
}

/**
 * Results that stay on screen, slightly faded under a thin moving line, while their replacement loads.
 * `working` shows the line without fading, for results that are usable now and will be refined in place.
 */
export function PendingArea({ pending, working = false, children, className }: { pending: boolean; working?: boolean; children: ReactNode; className?: string }) {
  return (
    <div aria-busy={pending || working || undefined} className={cn("relative", className)}>
      <PendingLine pending={pending || working} className="absolute inset-x-0 -top-3" />
      <div className={cn("transition-opacity duration-150", pending ? "opacity-55 delay-100" : "opacity-100")}>{children}</div>
    </div>
  );
}
