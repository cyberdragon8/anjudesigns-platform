import { Info, Lightbulb, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const kinds = {
  tip: { Icon: Lightbulb, label: "Tip", box: "bg-brand/[0.06] ring-brand/20", chip: "bg-brand/12 text-brand" },
  note: { Icon: Info, label: "Good to Know", box: "bg-muted/70 ring-foreground/[0.07]", chip: "bg-card text-foreground/70" },
  warning: {
    Icon: TriangleAlert,
    label: "Check This",
    box: "bg-amber-500/[0.08] ring-amber-600/25 dark:bg-amber-400/[0.07] dark:ring-amber-300/20",
    chip: "bg-amber-500/15 text-amber-800 dark:bg-amber-300/15 dark:text-amber-200",
  },
} as const;

/** A soft box that sets a tip, a note or a gotcha apart from the text around it. */
export function Callout({ type = "note", title, children }: { type?: keyof typeof kinds; title?: string; children?: ReactNode }) {
  const kind = kinds[type] ?? kinds.note;
  const heading = title ?? kind.label;
  return (
    <aside aria-label={heading} className={cn("my-6 flex gap-3.5 rounded-2xl p-4 ring-1 sm:gap-4 sm:p-5", kind.box)}>
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", kind.chip)}>
        <kind.Icon aria-hidden className="size-[18px]" strokeWidth={1.7} />
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <div className="font-semibold leading-snug text-foreground">{heading}</div>
        {children ? <div className="mt-1 text-[15px] leading-relaxed text-foreground/80 [&_p]:!mb-2 [&>*:last-child]:!mb-0 [&_ul]:!mb-2">{children}</div> : null}
      </div>
    </aside>
  );
}
