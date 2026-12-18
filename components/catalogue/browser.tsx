"use client";

import { createContext, useContext, type ReactNode } from "react";
import { PendingArea, PendingNote, useFilterNavigation, type FilterNavigation } from "@/components/ui/filter-navigation";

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

/** The result count, what was searched for, and any note about what the filters leave out. */
export function ResultsBar({ count, searchedFor, understood, note }: { count: string; searchedFor: string | null; understood: string | null; note?: string | null }) {
  const { pending } = useCatalogueBrowser();
  return (
    <div className="mb-5 mt-6 min-w-0">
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
  );
}

/** Keeps the current products on screen, faded under a thin moving line, until the new ones arrive. */
export function PendingResults({ children }: { children: ReactNode }) {
  const { pending } = useCatalogueBrowser();
  return <PendingArea pending={pending}>{children}</PendingArea>;
}
