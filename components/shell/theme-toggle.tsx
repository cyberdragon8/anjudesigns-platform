"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

const options = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

/** Light, dark or follow the device. Full width shows all three; compact shows one button that cycles. */
export function ThemeToggle({ compact, labels = false, surface = "sidebar", className }: { compact?: boolean; labels?: boolean; surface?: "sidebar" | "card"; className?: string }) {
  const { theme, setTheme } = useTheme();
  // The chosen theme is only known in the browser, so the control waits a tick before showing a choice.
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const current = ready ? (theme ?? "system") : "system";

  if (compact) {
    const index = options.findIndex((o) => o.value === current);
    const next = options[(index + 1) % options.length];
    const Icon = options[index]?.icon ?? Monitor;
    return (
      <button
        type="button"
        title={`Theme: ${options[index]?.label ?? "System"}. Switch to ${next.label}`}
        aria-label={`Theme: ${options[index]?.label ?? "System"}. Switch to ${next.label}`}
        onClick={() => setTheme(next.value)}
        className={cn("flex size-10 items-center justify-center rounded-xl text-sidebar-foreground/60 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground", className)}
      >
        <Icon aria-hidden className="size-[18px]" strokeWidth={1.6} />
      </button>
    );
  }

  return (
    <div role="radiogroup" aria-label="Theme" className={cn("grid grid-cols-3 gap-1 rounded-full p-1", surface === "card" ? "bg-muted" : "bg-sidebar-accent", className)}>
      {options.map(({ value, label, icon: Icon }) => {
        const on = current === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            title={label}
            onClick={() => setTheme(value)}
            className={cn(
              "flex h-8 items-center justify-center gap-1.5 rounded-full text-xs font-medium transition-colors pointer-coarse:h-11",
              surface === "card"
                ? on
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
                : on
                  ? "bg-sidebar-foreground text-sidebar"
                  : "text-sidebar-foreground/60 hover:text-sidebar-foreground",
            )}
          >
            <Icon aria-hidden className={labels ? "size-3.5" : "size-4"} strokeWidth={1.8} />
            <span className={labels ? undefined : "sr-only"}>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
