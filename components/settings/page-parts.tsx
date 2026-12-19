import { HelpCircle } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { routeHelp } from "@/content/help/registry";
import { cn } from "@/lib/utils";

// The frame every settings page shares, so the section reads as one: the same header, the same width, the same
// 24px gaps, and either two columns (status and connection cards on the left, the form on the right) or one.

/** A quiet header link, the same 40px height as the Help button beside it. */
export const settingsHeaderLink = "inline-flex h-10 items-center gap-2 rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-card hover:text-foreground pointer-coarse:h-11";

/** Help for This Page as an icon button, 40px like the other header actions. */
export function SettingsHelp({ route }: { route: string }) {
  const article = routeHelp[route];
  if (!article) return null;
  return (
    <Link href={`/help/${article}`} title="Help for This Page" className="inline-flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground ring-1 ring-foreground/10 transition-colors hover:bg-card hover:text-foreground hover:ring-foreground/25 pointer-coarse:size-11">
      <HelpCircle aria-hidden className="size-4" strokeWidth={1.7} />
      <span className="sr-only">Help for This Page</span>
    </Link>
  );
}

/**
 * A settings page's header: the title with its actions on the same line, right aligned, and one line under it.
 * back is a small link above the title, for pages inside a section such as the Email Log.
 */
export function SettingsHeader({ title, intro, route, actions, back }: { title: string; intro?: ReactNode; route: string; actions?: ReactNode; back?: ReactNode }) {
  return (
    <header className="rise mb-6">
      {back ? <div className="mb-1">{back}</div> : null}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1 className="min-w-0 text-[1.75rem] leading-tight sm:text-[2rem]">{title}</h1>
        <div className="flex shrink-0 items-center gap-2 text-sm">
          {actions}
          <SettingsHelp route={route} />
        </div>
      </div>
      {intro ? <p className="mt-1 max-w-3xl text-[15px] leading-relaxed text-muted-foreground">{intro}</p> : null}
    </header>
  );
}

/** The width every settings page shares. */
export function SettingsPage({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("max-w-6xl", className)}>{children}</div>;
}

/**
 * The body of a settings page. With aside: two columns, the narrower left one for status and connection cards and
 * the right one for the form, each a stack with 24px gaps, so card tops line up and no card is stretched. Without:
 * one column for a page that is only a form.
 */
export function SettingsGrid({ aside, children, className }: { aside?: ReactNode; children: ReactNode; className?: string }) {
  if (!aside) return <div className={cn("grid max-w-3xl gap-6", className)}>{children}</div>;
  return (
    <div className={cn("grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]", className)}>
      <div className="grid min-w-0 gap-6">{aside}</div>
      <div className="grid min-w-0 gap-6">{children}</div>
    </div>
  );
}
