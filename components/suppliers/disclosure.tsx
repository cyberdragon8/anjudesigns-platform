import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A section that folds away: a title, one line saying where it stands, and a chevron. Built on details and
 * summary, so it opens with a click, a tap or the keyboard and needs no script.
 */
export function Disclosure({ title, summary, tone, open, children, className }: { title: string; summary?: ReactNode; tone?: "warn"; open?: boolean; children: ReactNode; className?: string }) {
  return (
    <details open={open} className={cn("group/disclosure border-t border-border/70", className)}>
      <summary className="-mx-2 flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium leading-snug">{title}</span>
          {summary ? <span className={cn("mt-0.5 block truncate text-[13px] leading-snug", tone === "warn" ? "text-destructive" : "text-muted-foreground")}>{summary}</span> : null}
        </span>
        <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors group-hover/disclosure:bg-muted group-hover/disclosure:text-foreground">
          <ChevronDown className="size-4 transition-transform duration-200 group-open/disclosure:rotate-180" />
        </span>
      </summary>
      <div className="pb-5 pt-2">{children}</div>
    </details>
  );
}
