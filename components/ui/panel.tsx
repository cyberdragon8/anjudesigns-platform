import Link from "next/link";
import type { ComponentType, ReactNode } from "react";
import { cn } from "@/lib/utils";

type Icon = ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: boolean }>;

/**
 * The standard surface for a block of a page: white, rounded, softly lifted, with an optional serif
 * heading, a short line under it and an action on the right.
 */
export function Panel({
  title,
  description,
  action,
  eyebrow,
  children,
  className,
  bodyClassName,
  flush,
  id,
  as: Tag = "section",
}: {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  eyebrow?: string;
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** Let lists and tables run to the panel's edges. */
  flush?: boolean;
  id?: string;
  as?: "section" | "div";
}) {
  const hasHead = title || description || action || eyebrow;
  return (
    <Tag id={id} className={cn("panel rounded-2xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]", className)}>
      {hasHead ? (
        <header className={cn("flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-6 pt-6 sm:px-8 sm:pt-7", flush ? "pb-5" : "pb-0")}>
          <div className="min-w-0 max-w-2xl">
            {eyebrow ? <p className="eyebrow mb-2">{eyebrow}</p> : null}
            {title ? <h2 className="text-[1.75rem] leading-tight">{title}</h2> : null}
            {description ? <div className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{description}</div> : null}
          </div>
          {action ? <div className="flex flex-wrap items-center gap-3 text-sm">{action}</div> : null}
        </header>
      ) : null}
      {children != null ? <div className={cn(flush ? "border-t border-border/70" : "px-6 pb-6 pt-5 sm:px-8 sm:pb-8", !hasHead && !flush && "pt-6 sm:pt-7", bodyClassName)}>{children}</div> : null}
    </Tag>
  );
}

/** Rows inside a flush panel, divided by hairlines. */
export function PanelList({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <ul aria-label={label} className={cn("divide-y divide-border/70", className)}>
      {children}
    </ul>
  );
}

export function PanelRow({ children, className }: { children: ReactNode; className?: string }) {
  return <li className={cn("flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-4 sm:px-8", className)}>{children}</li>;
}

/** What a block shows when it has nothing in it yet, with the next step. */
export function EmptyState({ icon: IconC, title, children, action, className }: { icon?: Icon; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-start gap-3 rounded-2xl border border-dashed border-foreground/15 bg-background/60 px-6 py-8 sm:px-8", className)}>
      {IconC ? (
        <span className="flex size-11 items-center justify-center rounded-full bg-card text-brand shadow-[var(--shadow-soft)]">
          <IconC aria-hidden className="size-5" strokeWidth={1.6} />
        </span>
      ) : null}
      <div>
        <p className="font-heading text-2xl leading-tight">{title}</p>
        {children ? <div className="mt-1.5 max-w-xl text-[15px] leading-relaxed text-muted-foreground">{children}</div> : null}
      </div>
      {action ? <div className="mt-1 flex flex-wrap items-center gap-3">{action}</div> : null}
    </div>
  );
}

/** A large tappable card that opens part of a project or the studio. */
export function ToolCard({ href, icon: IconC, title, description, meta }: { href: string; icon: Icon; title: string; description: string; meta?: ReactNode }) {
  return (
    <Link href={href} className="card-link group flex h-full flex-col rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
      <span className="flex size-11 items-center justify-center rounded-full bg-background text-brand transition-colors group-hover:bg-foreground group-hover:text-background">
        <IconC aria-hidden className="size-5" strokeWidth={1.6} />
      </span>
      <span className="mt-5 font-heading text-[1.6rem] leading-tight">{title}</span>
      <span className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{description}</span>
      {meta ? <span className="mt-auto pt-5 text-sm font-medium text-foreground">{meta}</span> : null}
    </Link>
  );
}

/** One figure with its label, for rows of key numbers. */
export function Stat({ label, value, sub, tone, help }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: "warn" | "good"; help?: ReactNode }) {
  return (
    <div className="bg-card p-5 sm:p-6">
      <dt className="flex items-center gap-1.5 text-sm text-muted-foreground">
        {label} {help}
      </dt>
      <dd className={cn("mt-1.5 font-heading text-[2rem] leading-none", tone === "warn" && "text-destructive", tone === "good" && "text-[var(--success)]")}>{value}</dd>
      {sub ? <p className="mt-2 text-xs text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

/** Rows of Stat tiles joined into one rounded panel. */
export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cn("grid gap-px overflow-hidden rounded-2xl bg-border shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:grid-cols-2 lg:grid-cols-3", className)}>{children}</dl>;
}

/** A plain word label for a state. Text only, never a coloured dot. */
export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "brand" | "ink" | "warn" | "good" }) {
  const tones = {
    neutral: "bg-muted text-foreground/75",
    brand: "bg-brand/10 text-brand",
    ink: "bg-foreground text-background",
    warn: "bg-destructive/10 text-destructive",
    good: "bg-[var(--success)]/12 text-[var(--success)]",
  };
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", tones[tone])}>{children}</span>;
}
