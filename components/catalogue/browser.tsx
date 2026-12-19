"use client";

import { useSearchParams } from "next/navigation";
import { createContext, useContext, type ReactNode } from "react";
import { PendingArea, PendingNote, useFilterNavigation, type FilterNavigation } from "@/components/ui/filter-navigation";
import { Pager as SharedPager } from "@/components/ui/pager";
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

/** The result count, what was searched for, any note about what the filters leave out, and the paging control below. */
export function ResultsBar({ count, searchedFor, understood, note, refining = false, children }: { count: string; searchedFor: string | null; understood: string | null; note?: ReactNode; refining?: boolean; children?: ReactNode }) {
  const { pending } = useCatalogueBrowser();
  return (
    <div id={RESULTS_ID} className="mb-5 mt-6 min-w-0 scroll-mt-24">
      <div className="min-w-0">
        <p className="text-[15px]">
          <span role="status" className="font-medium">
            {count}
          </span>
          {searchedFor ? <span className="text-muted-foreground"> for &ldquo;{searchedFor}&rdquo;</span> : null}
          <PendingNote pending={pending || refining} label={pending ? "Updating" : "Adding Look-Alike Matches"} className="ml-3" />
        </p>
        {understood ? <p className="mt-0.5 text-sm text-muted-foreground">Searching for {understood}.</p> : null}
        {note ? <p className="mt-0.5 text-sm text-muted-foreground">{note}</p> : null}
      </div>
      {children ? <div className="mt-4">{children}</div> : null}
    </div>
  );
}

/**
 * Keeps the current products on screen, faded under a thin moving line, until the new ones arrive. While look-alike
 * matches are still being blended in, the line runs over the text matches without fading them.
 */
export function PendingResults({ refining = false, children }: { refining?: boolean; children: ReactNode }) {
  const { pending } = useCatalogueBrowser();
  return (
    <PendingArea pending={pending} working={refining}>
      {children}
    </PendingArea>
  );
}

/** Paging for the catalogue, above and below the grid. Changing page brings the top of the results back into view. */
export function Pager({ page, pages, per, total, shown, place }: { page: number; pages: number; per: number; total: number; shown: number; place: "above" | "below" }) {
  const { apply } = useCatalogueBrowser();
  const params = useSearchParams();
  const href = (to: number) => {
    const next = new URLSearchParams(params);
    if (to > 1) next.set("page", String(to));
    else next.delete("page");
    const query = next.toString();
    return query ? `/catalogue?${query}` : "/catalogue";
  };
  return (
    <SharedPager
      page={page}
      pages={pages}
      total={total}
      per={per}
      shown={shown}
      perOptions={PAGE_SIZES}
      hideBelow={PAGE_SIZES[0]}
      href={href}
      label={place === "above" ? "Pages" : "Pages, below the results"}
      className={cn(place === "below" && "mt-10 border-t border-border pt-5")}
      onPage={(to) => {
        // Each page is its own entry in the history, so Back returns to the page before.
        apply({ page: to > 1 ? String(to) : "" }, { history: "push" });
        const results = document.getElementById(RESULTS_ID);
        if (results && results.getBoundingClientRect().top < 0) results.scrollIntoView({ block: "start" });
      }}
      onPer={(n) => {
        rememberView({ per: n });
        apply({ per: String(n) });
      }}
    />
  );
}
