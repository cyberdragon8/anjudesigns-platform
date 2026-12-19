"use client";

import { HelpCircle } from "lucide-react";
import type { MouseEvent } from "react";
import { cn } from "@/lib/utils";
import { openStuck } from "./events";

/**
 * The "Help for This Page" button. For the studio it opens the help panel (Show Me How, lessons, the article and
 * support). It is still a link to the help article, so it works before scripts load and for clients, who have no panel.
 */
export function StuckButton({ article, variant = "full", className }: { article: string; variant?: "full" | "icon"; className?: string }) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (openStuck(article)) e.preventDefault();
  };
  if (variant === "icon") {
    return (
      <a
        href={`/help/${article}`}
        onClick={onClick}
        data-guide="page.help"
        title="Help for This Page"
        aria-keyshortcuts="?"
        className={cn(
          "inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground ring-1 ring-foreground/10 transition-colors hover:bg-card hover:text-foreground hover:ring-foreground/25 pointer-coarse:size-11",
          className,
        )}
      >
        <HelpCircle aria-hidden className="size-4" strokeWidth={1.7} />
        <span className="sr-only">Help for This Page</span>
      </a>
    );
  }
  return (
    <a
      href={`/help/${article}`}
      onClick={onClick}
      data-guide="page.help"
      aria-keyshortcuts="?"
      className={cn(
        "group inline-flex h-11 pointer-fine:h-10 items-center gap-2 rounded-md pl-1.5 pr-4 text-muted-foreground ring-1 ring-foreground/10 transition-all hover:bg-card hover:text-foreground hover:ring-foreground/20 hover:shadow-[var(--shadow-soft)]",
        className,
      )}
    >
      <span className="flex size-7 items-center justify-center rounded-sm bg-muted text-foreground/70 transition-colors group-hover:bg-foreground group-hover:text-background">
        <HelpCircle aria-hidden className="size-4" strokeWidth={1.7} />
      </span>
      Help for This Page
    </a>
  );
}
