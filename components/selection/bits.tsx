"use client";

import type { ComponentProps, ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** A small square button that shows only an icon, with its name as a tooltip and for screen readers. */
export function IconButton({ label, children, className, ...props }: { label: string; children?: ReactNode } & Omit<ComponentProps<"button">, "children">) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            className={cn(
              "inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40 aria-expanded:bg-muted aria-expanded:text-foreground pointer-coarse:size-11 [&_svg]:size-4",
              className,
            )}
            {...props}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** A plain text action: weight and an underline on hover, never a pill. */
export const textAction =
  "inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-foreground underline-offset-4 outline-none transition-colors hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 disabled:text-muted-foreground disabled:no-underline pointer-coarse:min-h-11";

export const quietLink = "text-sm underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:text-muted-foreground disabled:no-underline pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center";

/** A product picture, or a small neutral tile when there is none. */
export function Thumb({ src, className }: { src: string | null; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- supplier's own product image
    <img src={src} alt="" referrerPolicy="no-referrer" loading="lazy" className={cn("size-11 shrink-0 rounded-lg bg-muted object-cover", className)} />
  ) : (
    <span aria-hidden className={cn("block size-11 shrink-0 rounded-lg bg-muted/70", className)} />
  );
}
