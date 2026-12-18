"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useCallback, useContext, useId, useTransition, type ReactNode } from "react";
import { SORTS } from "@/lib/catalogue/search-query";

// Holds the catalogue's pending state, so the filters can change the address while the results show placeholders.

type Ctx = { pending: boolean; apply: (changes: Record<string, string>, mode?: "push" | "replace") => void };
const BrowserContext = createContext<Ctx | null>(null);

export function useCatalogueBrowser() {
  const ctx = useContext(BrowserContext);
  if (!ctx) throw new Error("useCatalogueBrowser must be used inside CatalogueBrowser");
  return ctx;
}

export function CatalogueBrowser({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const apply = useCallback(
    (changes: Record<string, string>, mode: "push" | "replace" = "push") => {
      const next = new URLSearchParams(params);
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      next.delete("page");
      const url = `${pathname}${next.size ? `?${next.toString()}` : ""}`;
      startTransition(() => (mode === "replace" ? router.replace(url, { scroll: false }) : router.push(url, { scroll: false })));
    },
    [params, pathname, router],
  );
  return <BrowserContext.Provider value={{ pending, apply }}>{children}</BrowserContext.Provider>;
}

/** The result count, what was searched for, and the sort order. */
export function ResultsBar({ count, searchedFor, understood }: { count: string; searchedFor: string | null; understood: string | null }) {
  const { apply } = useCatalogueBrowser();
  const params = useSearchParams();
  const id = useId();
  return (
    <div className="mb-5 mt-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <p className="text-[15px]">
          <span role="status" className="font-medium">
            {count}
          </span>
          {searchedFor ? <span className="text-muted-foreground"> for &ldquo;{searchedFor}&rdquo;</span> : null}
        </p>
        {understood ? <p className="mt-0.5 text-sm text-muted-foreground">Searching for {understood}.</p> : null}
      </div>
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="text-sm text-muted-foreground">
          Sort By
        </label>
        <select id={id} className="h-11 rounded-xl border border-input bg-card px-3.5 text-sm" value={params.get("sort") ?? "best"} onChange={(e) => apply({ sort: e.target.value === "best" ? "" : e.target.value })}>
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

/** Shows placeholder cards while new results load. */
export function PendingResults({ children }: { children: ReactNode }) {
  const { pending } = useCatalogueBrowser();
  if (!pending) return <>{children}</>;
  return (
    <ul aria-busy="true" aria-label="Loading products" className="grid grid-cols-2 gap-x-5 gap-y-9 md:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 8 }, (_, i) => (
        <li key={i} className="animate-pulse">
          <div className="aspect-square rounded-2xl bg-muted" />
          <div className="mt-3 h-4 w-4/5 rounded-full bg-muted" />
          <div className="mt-2 h-3 w-1/2 rounded-full bg-muted" />
          <div className="mt-4 h-5 w-1/3 rounded-full bg-muted" />
        </li>
      ))}
    </ul>
  );
}
