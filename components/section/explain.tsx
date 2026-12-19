import { ChevronRight, CircleCheck, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The detail behind a section's one line intro, closed until asked for. Every section says what it shows in one
 * line, and how it is worked out sits in here.
 */
export function Explain({ children, summary = "How This Is Worked Out", className }: { children: ReactNode; summary?: string; className?: string }) {
  return (
    <details className={cn("group mt-1 text-sm print:hidden", className)}>
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-muted-foreground transition-colors hover:text-foreground pointer-fine:min-h-0 [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden className="size-3.5 transition-transform group-open:rotate-90" strokeWidth={2} />
        {summary}
      </summary>
      <div className="mt-2 grid max-w-2xl gap-2 text-[14px] leading-relaxed text-muted-foreground">{children}</div>
    </details>
  );
}

/** What a section shows when it has nothing in it: one calm line with an icon, and the next step where it helps. */
export function EmptyNote({ children, icon: Icon = CircleCheck, action, className }: { children: ReactNode; icon?: LucideIcon; action?: ReactNode; className?: string }) {
  return (
    <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 px-6 py-5 text-sm text-muted-foreground sm:px-8", className)}>
      <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground/80" strokeWidth={1.7} />
      <span>{children}</span>
      {action ? <span className="font-medium text-foreground underline-offset-4 [&_a]:underline">{action}</span> : null}
    </p>
  );
}
