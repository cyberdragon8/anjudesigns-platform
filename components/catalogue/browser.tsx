"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createContext, useContext, useId, useState, type ReactNode } from "react";
import { PendingArea, PendingNote, useFilterNavigation, type FilterNavigation } from "@/components/ui/filter-navigation";
import { formatView, PAGE_SIZES, parseView, VIEW_COOKIE, type SortKey } from "@/lib/catalogue/search-query";
import { cn } from "@/lib/utils";

// Holds the catalogue's filters, so the toolbar can change the address while the results underneath show that they
// are updating. A change always goes back to the first page.

const BrowserContext = createContext<FilterNavigation | null>(null);
const RESET = ["page"] as const;

export function useCatalogueBrowser() {
  const ctx = useContext(BrowserContext);
  if (!ctx) throw new Error("useCatalogueBrowser must be used inside CatalogueBrowser");
  return ctx;
}

export function CatalogueBrowser({ children }: { children: ReactNode }) {
  const filters = useFilterNavigation({ reset: RESET });
  return <BrowserContext.Provider value={filters}>{children}</BrowserContext.Provider>;
}

const RESULTS_ID = "catalogue-results";

/** Remembers how this person has the catalogue set out, so it reopens the same way. Best Match is never remembered: it only means something with a search. */
export function rememberView(change: { sort?: SortKey; per?: number }) {
  const stored = document.cookie.split("; ").find((c) => c.startsWith(`${VIEW_COOKIE}=`))?.slice(VIEW_COOKIE.length + 1);
  const next = { ...parseView(stored), ...(change.sort && change.sort !== "best" ? { sort: change.sort } : {}), ...(change.per ? { per: change.per } : {}) };
  document.cookie = `${VIEW_COOKIE}=${encodeURIComponent(formatView(next))}; path=/catalogue; max-age=31536000; samesite=lax`;
}

/** The result count, what was searched for, any note about what the filters leave out, and the paging control. */
export function ResultsBar({ count, searchedFor, understood, note, children }: { count: string; searchedFor: string | null; understood: string | null; note?: string | null; children?: ReactNode }) {
  const { pending } = useCatalogueBrowser();
  return (
    <div id={RESULTS_ID} className="mb-5 mt-6 flex min-w-0 scroll-mt-24 flex-wrap items-center justify-between gap-x-8 gap-y-3">
      <div className="min-w-0">
        <p className="text-[15px]">
          <span role="status" className="font-medium">
            {count}
          </span>
          {searchedFor ? <span className="text-muted-foreground"> for &ldquo;{searchedFor}&rdquo;</span> : null}
          <PendingNote pending={pending} className="ml-3" />
        </p>
        {understood ? <p className="mt-0.5 text-sm text-muted-foreground">Searching for {understood}.</p> : null}
        {note ? <p className="mt-0.5 text-sm text-muted-foreground">{note}</p> : null}
      </div>
      {children}
    </div>
  );
}

/** Keeps the current products on screen, faded under a thin moving line, until the new ones arrive. */
export function PendingResults({ children }: { children: ReactNode }) {
  const { pending } = useCatalogueBrowser();
  return <PendingArea pending={pending}>{children}</PendingArea>;
}

const step = "inline-flex h-9 items-center rounded-full px-3 text-sm font-medium underline-offset-4 transition-colors hover:bg-muted hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/60 pointer-coarse:h-11";
const stepOff = "inline-flex h-9 items-center px-3 text-sm text-muted-foreground/70 pointer-coarse:h-11";

/**
 * Paging for the catalogue: how many cards to show, first, previous, next and last, and a field to jump to a page.
 * Shown above and below the grid. Changing page from the lower one brings the top of the results back into view.
 */
export function Pager({ page, pages, per, total, place }: { page: number; pages: number; per: number; total: number; place: "above" | "below" }) {
  const { apply } = useCatalogueBrowser();
  const params = useSearchParams();
  const ids = { per: useId(), go: useId() };
  // The field is controlled by its own text, and starts again whenever the page changes.
  const [typed, setTyped] = useState<{ for: number; text: string }>({ for: page, text: "" });
  const text = typed.for === page ? typed.text : "";

  const href = (to: number) => {
    const next = new URLSearchParams(params);
    if (to > 1) next.set("page", String(to));
    else next.delete("page");
    const query = next.toString();
    return query ? `/catalogue?${query}` : "/catalogue";
  };
  const go = (to: number) => {
    const target = Math.min(pages, Math.max(1, to));
    apply({ page: target > 1 ? String(target) : "" }, { history: "push" });
    // Only when the results have scrolled out of view, so paging from the top control does not move the page.
    const results = document.getElementById(RESULTS_ID);
    if (results && results.getBoundingClientRect().top < 0) results.scrollIntoView({ block: "start" });
  };
  const link = (label: string, to: number, enabled: boolean) =>
    enabled ? (
      <Link
        href={href(to)}
        scroll={false}
        className={step}
        onClick={(e) => {
          // A plain press pages in place. Opening in a new tab or window is left to the browser.
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          e.preventDefault();
          go(to);
        }}
      >
        {label}
      </Link>
    ) : (
      <span aria-disabled="true" className={stepOff}>
        {label}
      </span>
    );

  if (total <= PAGE_SIZES[0]) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-x-5 gap-y-2 text-sm", place === "below" && "mt-10 justify-between border-t border-border pt-5")}>
      <div className="flex items-center gap-2">
        <label htmlFor={ids.per} className="text-muted-foreground">
          Per Page
        </label>
        <select
          id={ids.per}
          value={per}
          onChange={(e) => {
            rememberView({ per: Number(e.target.value) });
            apply({ per: e.target.value });
          }}
          className="h-9 rounded-full border border-input bg-card px-3.5 text-sm pointer-coarse:h-11"
        >
          {PAGE_SIZES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
      {pages > 1 ? (
        <nav aria-label={place === "above" ? "Pages" : "Pages, below the results"} className="flex flex-wrap items-center gap-x-1 gap-y-2">
          {link("First", 1, page > 1)}
          {link("Previous", page - 1, page > 1)}
          <span className="px-2 text-muted-foreground">
            Page <span className="font-medium text-foreground">{page.toLocaleString("en-AU")}</span> of {pages.toLocaleString("en-AU")}
          </span>
          {link("Next", page + 1, page < pages)}
          {link("Last", pages, page < pages)}
          <form
            className={cn("ml-2 flex items-center gap-2", place === "above" && "max-sm:hidden")}
            onSubmit={(e) => {
              e.preventDefault();
              const to = Number(text);
              if (Number.isInteger(to) && to >= 1 && to !== page) go(to);
              setTyped({ for: page, text: "" });
            }}
          >
            <label htmlFor={ids.go} className="text-muted-foreground">
              Go to Page
            </label>
            <input
              id={ids.go}
              value={text}
              onChange={(e) => setTyped({ for: page, text: e.target.value.replace(/\D/g, "").slice(0, 5) })}
              inputMode="numeric"
              autoComplete="off"
              enterKeyHint="go"
              className="h-9 w-16 rounded-full border border-input bg-card px-3 text-center text-sm pointer-coarse:h-11"
            />
            <button type="submit" className={step}>
              Go
            </button>
          </form>
        </nav>
      ) : null}
    </div>
  );
}
