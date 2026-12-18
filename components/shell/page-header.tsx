import { HelpCircle } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { routeHelp } from "@/content/help/registry";

// Page title with an optional small label above it, and a link to the help article for this screen.
export function PageHeader({ title, intro, eyebrow, route, children }: { title: string; intro?: string; eyebrow?: string; route: keyof typeof routeHelp | string; children?: ReactNode }) {
  const article = routeHelp[route];
  return (
    <header className="rise mb-12 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
      <div className="min-w-0 max-w-3xl">
        {eyebrow ? <p className="eyebrow mb-4">{eyebrow}</p> : null}
        <h1 className="text-[2.75rem] sm:text-6xl">{title}</h1>
        {intro ? <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-muted-foreground">{intro}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {children}
        {article ? (
          <Link
            href={`/help/${article}`}
            className="group inline-flex h-11 pointer-fine:h-10 items-center gap-2 rounded-full pl-1.5 pr-4 text-muted-foreground ring-1 ring-foreground/10 transition-all hover:bg-card hover:text-foreground hover:ring-foreground/20 hover:shadow-[var(--shadow-soft)]"
          >
            <span className="flex size-7 items-center justify-center rounded-full bg-muted text-foreground/70 transition-colors group-hover:bg-foreground group-hover:text-background">
              <HelpCircle aria-hidden className="size-4" strokeWidth={1.7} />
            </span>
            Help for This Page
          </Link>
        ) : null}
      </div>
    </header>
  );
}

/** The help link on its own, for pages with their own header. */
export function HelpLink({ route }: { route: keyof typeof routeHelp | string }) {
  const article = routeHelp[route];
  if (!article) return null;
  return (
    <Link
      href={`/help/${article}`}
      className="group inline-flex h-10 items-center gap-2 rounded-full pl-1.5 pr-4 text-muted-foreground ring-1 ring-foreground/10 transition-all hover:bg-card hover:text-foreground hover:ring-foreground/20 pointer-coarse:h-11"
    >
      <span className="flex size-7 items-center justify-center rounded-full bg-muted text-foreground/70 transition-colors group-hover:bg-foreground group-hover:text-background">
        <HelpCircle aria-hidden className="size-4" strokeWidth={1.7} />
      </span>
      Help for This Page
    </Link>
  );
}
