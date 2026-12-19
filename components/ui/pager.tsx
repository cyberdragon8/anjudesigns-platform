"use client";

import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { pageStrip } from "@/lib/paging";
import { cn } from "@/lib/utils";

// The one paging control for long lists. A quiet summary on the left, first, previous, a short strip of page
// numbers, next and last in the middle, and how many to show per page on the right. The ellipsis, or "Page 3 of
// 283" on a phone, opens a small field to jump to any page. On a phone only previous, the page and next show,
// with the per page choice on its own row.

const square =
  "inline-flex size-9 shrink-0 items-center justify-center rounded-[3px] border border-border text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/60";
const live = "bg-card hover:border-foreground/40 hover:bg-muted";
const off = "border-border/50 text-muted-foreground/40";
const current = "border-foreground bg-foreground font-medium text-background";

export type PagerProps = {
  page: number;
  pages: number;
  total: number;
  per: number;
  /** How many items are on this page, for the summary. */
  shown: number;
  perOptions: readonly number[];
  /** The address of a page, so each page is a real link that can open in a new tab. */
  href: (page: number) => string;
  onPage: (page: number) => void;
  onPer: (per: number) => void;
  /** "Pages" above the list, "Pages, below the results" below it, so the two are told apart. */
  label: string;
  className?: string;
  /** Hidden below this many items, when even the smallest page holds them all. */
  hideBelow?: number;
};

export function Pager({ page, pages, total, per, shown, perOptions, href, onPage, onPer, label, className, hideBelow }: PagerProps) {
  const ids = { per: useId(), jump: useId() };
  // Which place the jump field opened from, so it shows where it was asked for.
  const [jump, setJump] = useState<{ at: string; text: string } | null>(null);
  if (hideBelow != null && total <= hideBelow) return null;

  const first = total ? (page - 1) * per + 1 : 0;
  const last = total ? first + Math.max(shown, 0) - 1 : 0;
  const go = (to: number) => {
    const target = Math.min(pages, Math.max(1, to));
    setJump(null);
    if (target !== page) onPage(target);
  };

  const step = (name: string, to: number, enabled: boolean, icon: ReactNode, extra?: string) =>
    enabled ? (
      <Link
        href={href(to)}
        scroll={false}
        aria-label={name}
        title={name}
        className={cn(square, live, extra)}
        onClick={(e) => {
          // A plain press pages in place. Opening in a new tab or window is left to the browser.
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          e.preventDefault();
          go(to);
        }}
      >
        {icon}
      </Link>
    ) : (
      <button type="button" disabled aria-label={name} className={cn(square, off, "cursor-default", extra)}>
        {icon}
      </button>
    );

  const jumpField = (at: string, className?: string) => (
    <form
      key={at}
      className={cn("inline-flex items-center", className)}
      onSubmit={(e) => {
        e.preventDefault();
        const to = Number(jump?.text);
        if (Number.isInteger(to) && to >= 1) go(to);
        else setJump(null);
      }}
    >
      <label htmlFor={`${ids.jump}-${at}`} className="sr-only">
        Go to Page, 1 to {pages.toLocaleString("en-AU")}
      </label>
      <input
        id={`${ids.jump}-${at}`}
        // Opened on purpose by the person, who expects to type straight away.
        autoFocus
        value={jump?.text ?? ""}
        onChange={(e) => setJump({ at, text: e.target.value.replace(/\D/g, "").slice(0, 5) })}
        onKeyDown={(e) => {
          if (e.key === "Escape") setJump(null);
        }}
        onBlur={() => setJump(null)}
        inputMode="numeric"
        autoComplete="off"
        enterKeyHint="go"
        placeholder={String(page)}
        className="h-9 w-16 rounded-[3px] border border-foreground/40 bg-card px-2 text-center text-sm"
      />
    </form>
  );

  const pageOf = (
    <>
      Page <span className="font-medium text-foreground">{page.toLocaleString("en-AU")}</span> of {pages.toLocaleString("en-AU")}
    </>
  );

  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-x-6 gap-y-3 text-sm", className)}>
      <p className="text-muted-foreground max-sm:hidden">
        {total ? (
          <>
            {first.toLocaleString("en-AU")} to {last.toLocaleString("en-AU")} of {total.toLocaleString("en-AU")}
          </>
        ) : (
          "Nothing to show"
        )}
      </p>

      {pages > 1 ? (
        <nav aria-label={label} className="flex items-center gap-1.5 max-sm:w-full max-sm:justify-between">
          {step("First page", 1, page > 1, <ChevronsLeft aria-hidden className="size-4" />, "max-sm:hidden")}
          {step("Previous page", page - 1, page > 1, <ChevronLeft aria-hidden className="size-4" />)}
          <ol className="flex items-center gap-1.5 max-sm:hidden">
            {pageStrip(page, pages).map((entry, i) =>
              entry === "gap" ? (
                <li key={`gap-${i}`}>
                  {jump?.at === `gap-${i}` ? (
                    jumpField(`gap-${i}`)
                  ) : (
                    <button type="button" aria-label="Go to a page" title="Go to a page" onClick={() => setJump({ at: `gap-${i}`, text: "" })} className={cn(square, live, "text-muted-foreground")}>
                      &hellip;
                    </button>
                  )}
                </li>
              ) : (
                <li key={entry}>
                  {entry === page ? (
                    <span aria-current="page" aria-label={`Page ${entry}`} className={cn(square, current, "min-w-9 w-auto px-2")}>
                      {entry.toLocaleString("en-AU")}
                    </span>
                  ) : (
                    <Link
                      href={href(entry)}
                      scroll={false}
                      aria-label={`Page ${entry}`}
                      className={cn(square, live, "min-w-9 w-auto px-2")}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                        e.preventDefault();
                        go(entry);
                      }}
                    >
                      {entry.toLocaleString("en-AU")}
                    </Link>
                  )}
                </li>
              ),
            )}
          </ol>
          {/* On a phone the strip gives way to "Page 3 of 283", which opens the jump field. */}
          <span className="sm:hidden">
            {jump?.at === "phone" ? (
              jumpField("phone")
            ) : (
              <button type="button" onClick={() => setJump({ at: "phone", text: "" })} className="inline-flex h-9 items-center rounded-[3px] px-3 text-muted-foreground underline-offset-4 hover:underline" aria-label={`Page ${page} of ${pages}. Go to a page`}>
                {pageOf}
              </button>
            )}
          </span>
          {step("Next page", page + 1, page < pages, <ChevronRight aria-hidden className="size-4" />)}
          {step("Last page", pages, page < pages, <ChevronsRight aria-hidden className="size-4" />, "max-sm:hidden")}
        </nav>
      ) : null}

      <div className="flex items-center gap-2 max-sm:w-full max-sm:justify-end">
        <label htmlFor={ids.per} className="text-muted-foreground">
          Per Page
        </label>
        <select id={ids.per} value={per} onChange={(e) => onPer(Number(e.target.value))} className="h-9 rounded-[3px] border border-border bg-card pl-2.5 pr-7 text-sm">
          {perOptions.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
