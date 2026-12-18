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
          <Link href={`/help/${article}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-input bg-card px-4 text-muted-foreground transition-colors hover:text-foreground">
            <HelpCircle aria-hidden className="size-4" strokeWidth={1.6} />
            Help for This Page
          </Link>
        ) : null}
      </div>
    </header>
  );
}
