"use client";

import { Search, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney, parseMoney } from "@/lib/pricing/money";
import { cn } from "@/lib/utils";
import { useCatalogueBrowser } from "./browser";

const control = "h-11 w-full rounded-xl border border-input bg-card px-3.5 text-sm";
const TYPING_DELAY_MS = 300;

type Typed = { q: string; colour: string; material: string; min: string; max: string };
const money = (value: string) => value.replace(/[^\d.]/g, "");
const clean = (t: Typed) => ({ q: t.q.trim(), colour: t.colour.trim(), material: t.material.trim(), min: money(t.min), max: money(t.max) });

/**
 * The catalogue's toolbar. Results update as you type, a moment after you stop. Enter or the Search button
 * applies straight away. Active filters show below as chips that can each be removed.
 */
export function CatalogueFilters({ suppliers, types }: { suppliers: { id: string; name: string }[]; types: { key: string; name: string }[] }) {
  const params = useSearchParams();
  const { apply } = useCatalogueBrowser();
  const ids = { q: useId(), supplier: useId(), type: useId(), status: useId(), colour: useId(), material: useId(), min: useId(), max: useId() };
  const fromUrl = (): Typed => ({ q: params.get("q") ?? "", colour: params.get("colour") ?? "", material: params.get("material") ?? "", min: params.get("min") ?? "", max: params.get("max") ?? "" });
  const [typed, setTyped] = useState<Typed>(fromUrl);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  // Typing updates the address and the results a moment after the last key.
  const type = (field: keyof Typed, value: string) => {
    const next = { ...typed, [field]: value };
    setTyped(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const wanted = clean(next);
      const current = clean(fromUrl());
      if (JSON.stringify(wanted) !== JSON.stringify(current)) apply(wanted, "replace");
    }, TYPING_DELAY_MS);
  };

  const now = (changes: Record<string, string>) => {
    if (timer.current) clearTimeout(timer.current);
    apply(changes);
  };


  const supplier = params.get("supplier") ?? "";
  const productType = params.get("type") ?? "";
  const status = params.get("status") ?? "";
  const minCents = parseMoney(params.get("min"));
  const maxCents = parseMoney(params.get("max"));
  type Chip = { label: string; keys: (keyof Typed | "supplier" | "type" | "status")[] };
  const chips: Chip[] = [
    supplier ? { label: `Supplier: ${suppliers.find((s) => s.id === supplier)?.name ?? "Unknown"}`, keys: ["supplier"] } : null,
    productType ? { label: `Type: ${types.find((t) => t.key === productType)?.name ?? productType}`, keys: ["type"] } : null,
    params.get("colour") ? { label: `Colour: ${params.get("colour")}`, keys: ["colour"] } : null,
    params.get("material") ? { label: `Material: ${params.get("material")}`, keys: ["material"] } : null,
    minCents != null || maxCents != null
      ? { label: `Price: ${minCents != null && maxCents != null ? `${formatMoney(minCents)} to ${formatMoney(maxCents)}` : minCents != null ? `from ${formatMoney(minCents)}` : `up to ${formatMoney(maxCents)}`}`, keys: ["min", "max"] }
      : null,
    status === "discontinued" ? { label: "Discontinued", keys: ["status"] } : null,
  ].filter((c): c is Chip => c !== null);
  const clearKeys = (keys: Chip["keys"]) => {
    const cleared = Object.fromEntries(keys.map((k) => [k, ""]));
    setTyped((t) => ({ ...t, ...Object.fromEntries(keys.filter((k) => k in t).map((k) => [k, ""])) }));
    now(cleared);
  };

  return (
    <form
      role="search"
      aria-label="Filter products"
      className="panel rounded-2xl bg-card p-4 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        now(clean(typed));
      }}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="grid min-w-0 flex-1 gap-1.5">
          <label htmlFor={ids.q} className="text-sm font-medium">
            Search
          </label>
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground" />
            <Input
              id={ids.q}
              type="search"
              value={typed.q}
              onChange={(e) => type("q", e.target.value)}
              placeholder="Name, code, or describe it: oak armchair under 2k"
              maxLength={100}
              autoComplete="off"
              className="bg-background pl-10 pr-12 [&::-webkit-search-cancel-button]:hidden"
            />
            {typed.q ? (
              <button
                type="button"
                aria-label="Clear the words"
                onClick={() => clearKeys(["q"])}
                className="absolute right-1 top-1/2 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X aria-hidden className="size-4" />
              </button>
            ) : null}
          </div>
        </div>
        <Button type="submit" variant="outline" className="h-11 px-6">
          Search
        </Button>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,1.3fr)]">
        <div className="grid gap-1.5">
          <label htmlFor={ids.supplier} className="text-xs font-medium text-muted-foreground">
            Supplier
          </label>
          <select id={ids.supplier} className={control} value={supplier} onChange={(e) => now({ supplier: e.target.value })}>
            <option value="">All Suppliers</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={ids.type} className="text-xs font-medium text-muted-foreground">
            Type
          </label>
          <select id={ids.type} className={control} value={productType} onChange={(e) => now({ type: e.target.value })}>
            <option value="">All Types</option>
            {types.map((t) => (
              <option key={t.key} value={t.key}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={ids.status} className="text-xs font-medium text-muted-foreground">
            Show
          </label>
          <select id={ids.status} className={control} value={status} onChange={(e) => now({ status: e.target.value })}>
            <option value="">Current Products</option>
            <option value="discontinued">Discontinued</option>
          </select>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={ids.colour} className="text-xs font-medium text-muted-foreground">
            Colour
          </label>
          <Input id={ids.colour} value={typed.colour} onChange={(e) => type("colour", e.target.value)} placeholder="Any" maxLength={40} autoComplete="off" className="bg-card" />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={ids.material} className="text-xs font-medium text-muted-foreground">
            Material
          </label>
          <Input id={ids.material} value={typed.material} onChange={(e) => type("material", e.target.value)} placeholder="Any" maxLength={40} autoComplete="off" className="bg-card" />
        </div>
        <fieldset className="col-span-2 grid gap-1.5 sm:col-span-1">
          <legend className="mb-1.5 text-xs font-medium text-muted-foreground">Price Range (AUD)</legend>
          <div className="grid grid-cols-2 gap-2">
            <label htmlFor={ids.min} className="sr-only">
              Lowest Price
            </label>
            <Input id={ids.min} value={typed.min} onChange={(e) => type("min", e.target.value)} inputMode="decimal" placeholder="From" maxLength={12} autoComplete="off" className="bg-card" />
            <label htmlFor={ids.max} className="sr-only">
              Highest Price
            </label>
            <Input id={ids.max} value={typed.max} onChange={(e) => type("max", e.target.value)} inputMode="decimal" placeholder="To" maxLength={12} autoComplete="off" className="bg-card" />
          </div>
        </fieldset>
      </div>

      {chips.length ? (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/70 pt-4">
          <span className="sr-only">Active filters</span>
          {chips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => clearKeys(chip.keys)}
              aria-label={`Remove ${chip.label}`}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-muted pl-3.5 pr-2.5 text-sm transition-colors hover:bg-foreground hover:text-background pointer-coarse:h-11"
            >
              {chip.label}
              <X aria-hidden className="size-3.5" />
            </button>
          ))}
          <button
            type="button"
            onClick={() => clearKeys(["supplier", "type", "status", "colour", "material", "min", "max"])}
            className={cn("inline-flex h-10 items-center px-2 text-sm font-medium underline underline-offset-4 pointer-coarse:h-11")}
          >
            Clear All
          </button>
        </div>
      ) : null}
    </form>
  );
}
