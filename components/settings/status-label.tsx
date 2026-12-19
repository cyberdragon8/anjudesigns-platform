import { CircleAlert, CircleCheck, Clock, Minus } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// A setting's state as small coloured text with an icon, the same everywhere in Settings: green for ready, clay for
// something to set up, muted for waiting on something else or using the defaults. Never a pill or a dot.

export type StatusTone = "good" | "attention" | "waiting" | "neutral";

const icons = { good: CircleCheck, attention: CircleAlert, waiting: Clock, neutral: Minus };
const tones = { good: "text-[var(--success)]", attention: "text-clay", waiting: "text-muted-foreground", neutral: "text-muted-foreground" };

export function StatusLabel({ tone, children, className }: { tone: StatusTone; children: ReactNode; className?: string }) {
  const Icon = icons[tone];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap", tones[tone], className)}>
      <Icon aria-hidden className="size-3.5 shrink-0" strokeWidth={1.9} />
      {children}
    </span>
  );
}
