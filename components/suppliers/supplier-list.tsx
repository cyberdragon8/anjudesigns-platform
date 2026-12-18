"use client";

import { ChevronRight, Globe, Mail, Pencil, RefreshCw, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { startImport, updateSupplierQuick } from "@/app/(app)/suppliers/actions";
import { Autocomplete } from "@/components/ui/autocomplete";
import { EmptyState, Pill } from "@/components/ui/panel";
import { rankSuggestions } from "@/lib/search/suggest";
import { cn } from "@/lib/utils";

export type SupplierRowData = {
  id: string;
  name: string;
  website: string | null;
  orderEmail: string | null;
  discount: string; // percentage as text, for example "20" or "12.5"
  leadTimeDays: number | null;
  active: boolean;
  products: number;
  schedule: "off" | "daily" | "weekly" | "monthly";
  canImport: boolean;
  lastRun: { status: string; when: string; detail: string } | null;
};

type Filter = "all" | "active" | "paused" | "attention";

const scheduleText = { off: "Manual only", daily: "Daily", weekly: "Weekly", monthly: "Monthly" } as const;

const needsAttention = (s: SupplierRowData) => !s.orderEmail || s.lastRun?.status === "failed" || s.discount === "0";

function domain(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** A value that turns into a small field when clicked. Enter or leaving the field saves, Escape cancels. */
function InlineEdit({ label, display, value, suffix, onSave, muted }: { label: string; display: string; value: string; suffix: string; onSave: (v: string) => Promise<boolean>; muted?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  const save = () => {
    if (draft.trim() === value) return setEditing(false);
    startTransition(async () => {
      if (await onSave(draft.trim())) setEditing(false);
      else input.current?.focus();
    });
  };

  if (!editing) {
    return (
      <button
        type="button"
        aria-label={`Edit ${label}`}
        onClick={() => {
          setDraft(value);
          setEditing(true);
          requestAnimationFrame(() => input.current?.select());
        }}
        className={cn(
          "group/edit -mx-2 inline-flex min-h-9 items-center gap-2 whitespace-nowrap rounded-lg px-2 text-left transition-colors hover:bg-muted pointer-coarse:min-h-11",
          muted && "text-muted-foreground",
        )}
      >
        {display}
        <Pencil aria-hidden className="size-3.5 text-muted-foreground opacity-0 transition-opacity group-hover/edit:opacity-100 group-focus-visible/edit:opacity-100" />
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <input
        ref={input}
        aria-label={label}
        inputMode="decimal"
        value={draft}
        disabled={pending}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            save();
          }
          if (e.key === "Escape") setEditing(false);
        }}
        className="h-9 w-20 rounded-lg border border-input bg-card px-2.5 text-sm"
      />
      <span className="text-sm text-muted-foreground">{suffix}</span>
    </span>
  );
}

function ActiveSwitch({ s, onChange }: { s: SupplierRowData; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={s.active}
      aria-label={`${s.name} in use`}
      onClick={() => onChange(!s.active)}
      className="group/sw inline-flex min-h-9 items-center gap-2.5 text-sm pointer-coarse:min-h-11"
    >
      <span className={cn("relative h-6 w-10 shrink-0 rounded-full transition-colors", s.active ? "bg-foreground" : "bg-muted ring-1 ring-inset ring-border")}>
        <span className={cn("absolute top-1 size-4 rounded-full shadow-sm transition-all", s.active ? "left-5 bg-background" : "left-1 bg-card")} />
      </span>
      <span className={s.active ? "" : "text-muted-foreground"}>{s.active ? "In Use" : "Paused"}</span>
    </button>
  );
}

export function SupplierList({ rows }: { rows: SupplierRowData[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [local, setLocal] = useState<Record<string, Partial<SupplierRowData>>>({});
  const [importing, setImporting] = useState<string | null>(null);

  const merged = useMemo(() => rows.map((r) => ({ ...r, ...local[r.id] })), [rows, local]);
  const counts = {
    all: merged.length,
    active: merged.filter((s) => s.active).length,
    paused: merged.filter((s) => !s.active).length,
    attention: merged.filter(needsAttention).length,
  };
  const shown = merged.filter((s) => {
    if (filter === "active" && !s.active) return false;
    if (filter === "paused" && s.active) return false;
    if (filter === "attention" && !needsAttention(s)) return false;
    const q = query.trim().toLowerCase();
    return !q || s.name.toLowerCase().includes(q) || (s.website ?? "").toLowerCase().includes(q);
  });

  const save = async (s: SupplierRowData, patch: { defaultDiscount?: string; leadTimeDays?: string; active?: boolean }, optimistic: Partial<SupplierRowData>, ok: string) => {
    const before = local[s.id];
    setLocal((l) => ({ ...l, [s.id]: { ...l[s.id], ...optimistic } }));
    const result = await updateSupplierQuick(s.id, patch).catch(() => null);
    if (!result?.ok) {
      setLocal((l) => ({ ...l, [s.id]: before ?? {} }));
      const message = result && "fieldErrors" in result ? Object.values(result.fieldErrors ?? {}).flat()[0] : result && "formError" in result ? result.formError : null;
      toast.error(message ?? "That change could not be saved. Try again.");
      return false;
    }
    toast.success(ok);
    router.refresh();
    return true;
  };

  const runImport = async (s: SupplierRowData) => {
    setImporting(s.id);
    const result = await startImport(s.id).catch(() => null);
    setImporting(null);
    if (!result?.ok) return void toast.error(result && "formError" in result ? result.formError : "The import could not be started. Try again.");
    toast.success(`Import started for ${s.name}`);
    router.refresh();
  };

  const filters: { key: Filter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "active", label: "In Use" },
    { key: "paused", label: "Paused" },
    { key: "attention", label: "Needs Attention" },
  ];

  return (
    <section aria-label="Supplier list" className="rise">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Autocomplete
          aria-label="Find a supplier"
          type="search"
          value={query}
          onValueChange={setQuery}
          onPick={(s) => setQuery(s.label)}
          suggestions={(q) => rankSuggestions(merged, q, (s) => [s.name, s.website ?? ""], 6).map((s) => ({ id: s.id, label: s.name, meta: s.products === 1 ? "1 product" : `${s.products.toLocaleString("en-AU")} products` }))}
          listLabel="Supplier names"
          placeholder="Find a supplier"
          wrapperClassName="w-full max-w-sm"
          className="h-11 bg-card pl-10 pr-10 text-sm [&::-webkit-search-cancel-button]:hidden"
        >
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-[22px] size-4 -translate-y-1/2 text-muted-foreground" />
          {query ? (
            <button type="button" aria-label="Clear the search" onClick={() => setQuery("")} className="absolute right-1 top-[22px] flex size-10 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted">
              <X aria-hidden className="size-4" />
            </button>
          ) : null}
        </Autocomplete>
        <div role="group" aria-label="Show suppliers" className="flex flex-wrap gap-1.5 rounded-full bg-muted p-1">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm transition-colors pointer-coarse:h-11",
                filter === f.key ? "bg-card font-medium shadow-[var(--shadow-soft)]" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label}
              <span className={cn("text-xs tabular-nums", filter === f.key ? "text-muted-foreground" : "text-muted-foreground/70")}>{counts[f.key]}</span>
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <EmptyState className="mt-5" title="No suppliers match">
          Try a different name, or show all suppliers.
        </EmptyState>
      ) : (
        <div className="mt-5 overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
          <div aria-hidden className="hidden grid-cols-[minmax(0,2.1fr)_minmax(0,1.15fr)_minmax(0,0.9fr)_minmax(0,0.75fr)_minmax(0,1.5fr)_minmax(0,1fr)_auto] gap-4 border-b border-border/70 bg-muted/40 px-6 py-3 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground xl:grid">
            <span>Supplier</span>
            <span className="whitespace-nowrap">Trade Discount</span>
            <span>Lead Time</span>
            <span>Products</span>
            <span>Last Import</span>
            <span>Status</span>
            <span className="w-20" />
          </div>
          <ul className="divide-y divide-border/70">
            {shown.map((s) => (
              <li
                key={s.id}
                className={cn(
                  "grid gap-x-4 gap-y-3 px-5 py-4 transition-colors hover:bg-muted/30 sm:px-6 xl:grid-cols-[minmax(0,2.1fr)_minmax(0,1.15fr)_minmax(0,0.9fr)_minmax(0,0.75fr)_minmax(0,1.5fr)_minmax(0,1fr)_auto] xl:items-center",
                  !s.active && "opacity-75",
                )}
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-background font-heading text-xl text-foreground/70 ring-1 ring-foreground/[0.06]">
                    {s.name.slice(0, 1)}
                  </span>
                  <div className="min-w-0">
                    <Link href={`/suppliers/${s.id}`} className="block truncate font-heading text-xl leading-tight underline-offset-4 hover:underline">
                      {s.name}
                    </Link>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      {s.website ? (
                        <a href={s.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-foreground">
                          <Globe aria-hidden className="size-3" />
                          {domain(s.website)}
                        </a>
                      ) : null}
                      {s.orderEmail ? (
                        <span className="inline-flex items-center gap-1">
                          <Mail aria-hidden className="size-3" />
                          {s.orderEmail}
                        </span>
                      ) : (
                        <Pill tone="warn">No Order Email</Pill>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 text-[15px] xl:block">
                  <span className="text-xs text-muted-foreground xl:hidden">Trade Discount</span>
                  <InlineEdit
                    label={`Trade discount for ${s.name}`}
                    display={`${s.discount}% off`}
                    value={s.discount}
                    suffix="% off"
                    muted={s.discount === "0"}
                    onSave={(v) => save(s, { defaultDiscount: v }, { discount: v.replace(/\.0+$/, "") }, "Trade discount saved")}
                  />
                </div>

                <div className="flex items-center justify-between gap-3 text-[15px] xl:block">
                  <span className="text-xs text-muted-foreground xl:hidden">Lead Time</span>
                  <InlineEdit
                    label={`Lead time for ${s.name}`}
                    display={s.leadTimeDays == null ? "Not set" : `${s.leadTimeDays} days`}
                    value={s.leadTimeDays == null ? "" : String(s.leadTimeDays)}
                    suffix="days"
                    muted={s.leadTimeDays == null}
                    onSave={(v) => save(s, { leadTimeDays: v }, { leadTimeDays: v === "" ? null : Number(v) }, "Lead time saved")}
                  />
                </div>

                <div className="flex items-center justify-between gap-3 text-[15px] xl:block">
                  <span className="text-xs text-muted-foreground xl:hidden">Products</span>
                  <Link href={`/catalogue?supplier=${s.id}`} className="tabular-nums underline-offset-4 hover:underline">
                    {s.products.toLocaleString("en-AU")}
                  </Link>
                </div>

                <div className="flex items-center justify-between gap-3 text-sm xl:block">
                  <span className="text-xs text-muted-foreground xl:hidden">Last Import</span>
                  {s.lastRun ? (
                    <span className="text-right xl:text-left">
                      <span className="flex items-center justify-end gap-2 xl:justify-start">
                        {s.lastRun.status === "failed" ? <Pill tone="warn">Failed</Pill> : s.lastRun.status === "running" || s.lastRun.status === "queued" ? <Pill tone="brand">Running</Pill> : null}
                        <span>{s.lastRun.when}</span>
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {s.lastRun.detail}
                        {s.lastRun.detail ? ", " : ""}
                        {scheduleText[s.schedule]}
                      </span>
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Never, {scheduleText[s.schedule].toLowerCase()}</span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 xl:block">
                  <span className="text-xs text-muted-foreground xl:hidden">Status</span>
                  <ActiveSwitch s={s} onChange={(v) => void save(s, { active: v }, { active: v }, v ? `${s.name} is in use` : `${s.name} is paused`)} />
                </div>

                <div className="flex items-center justify-end gap-1">
                  {s.canImport ? (
                    <button
                      type="button"
                      aria-label={`Run an import for ${s.name}`}
                      title="Run Import"
                      disabled={importing === s.id || s.lastRun?.status === "running" || s.lastRun?.status === "queued"}
                      onClick={() => void runImport(s)}
                      className="flex size-10 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 pointer-coarse:size-11"
                    >
                      <RefreshCw aria-hidden className={cn("size-4", importing === s.id && "animate-spin")} />
                    </button>
                  ) : null}
                  <Link
                    href={`/suppliers/${s.id}`}
                    aria-label={`Open ${s.name}`}
                    className="flex size-10 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground pointer-coarse:size-11"
                  >
                    <ChevronRight aria-hidden className="size-5" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
