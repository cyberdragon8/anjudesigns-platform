import { ArrowLeft, HelpCircle } from "lucide-react";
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

/**
 * The title of one part of a project, under the project's own header and tabs. Smaller than a page header, since
 * the project name is already above it. An optional link goes back to the list this page belongs to.
 */
export function SectionHeader({
  title,
  intro,
  eyebrow,
  route,
  back,
  children,
}: {
  title: string;
  intro?: ReactNode;
  eyebrow?: string;
  route: keyof typeof routeHelp | string;
  back?: { href: string; label: string };
  children?: ReactNode;
}) {
  return (
    <header className="rise mb-5 flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
      <div className="min-w-0 max-w-3xl flex-1 basis-64">
        {back ? (
          <Link href={back.href} className="group -ml-1 mb-1 inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground pointer-fine:min-h-0 pointer-fine:py-0.5">
            <ArrowLeft aria-hidden className="size-3.5 transition-transform group-hover:-translate-x-0.5" strokeWidth={1.8} />
            {back.label}
          </Link>
        ) : null}
        {eyebrow ? <p className="eyebrow mb-1.5">{eyebrow}</p> : null}
        <h1 className="text-[1.5rem] leading-tight break-words sm:text-[1.625rem]">{title}</h1>
        {intro ? <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">{intro}</p> : null}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 text-sm">
        {children}
        <HelpIconLink route={route} />
      </div>
    </header>
  );
}

/** The help link as a small round button beside a page's main action. It keeps its full name for screen readers. */
export function HelpIconLink({ route }: { route: keyof typeof routeHelp | string }) {
  const article = routeHelp[route];
  if (!article) return null;
  return (
    <Link
      href={`/help/${article}`}
      title="Help for This Page"
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground ring-1 ring-foreground/10 transition-colors hover:bg-card hover:text-foreground hover:ring-foreground/25 pointer-coarse:size-11"
    >
      <HelpCircle aria-hidden className="size-4" strokeWidth={1.7} />
      <span className="sr-only">Help for This Page</span>
    </Link>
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
