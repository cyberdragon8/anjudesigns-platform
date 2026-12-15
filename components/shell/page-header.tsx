import Link from "next/link";
import type { ReactNode } from "react";
import { routeHelp } from "@/content/help/registry";

// Page title with a link to the help article for this screen.
export function PageHeader({ title, intro, route, children }: { title: string; intro?: string; route: keyof typeof routeHelp | string; children?: ReactNode }) {
  const article = routeHelp[route];
  return (
    <header className="rise mb-10 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
      <div>
        <h1 className="text-4xl sm:text-5xl">{title}</h1>
        {intro ? <p className="mt-3 max-w-2xl text-muted-foreground">{intro}</p> : null}
      </div>
      <div className="flex items-center gap-4 text-sm">
        {children}
        {article ? (
          <Link href={`/help/${article}`} className="underline underline-offset-4">
            Help for This Page
          </Link>
        ) : null}
      </div>
    </header>
  );
}
