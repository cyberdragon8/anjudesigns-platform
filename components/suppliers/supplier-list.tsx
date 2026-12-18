"use client";

import { Menu } from "@base-ui/react/menu";
import { ArrowUpRight, Ellipsis, Package, Pause, Pencil, Play, RefreshCw, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { saveOrderEmails, startImport, updateSupplierQuick } from "@/app/(app)/suppliers/actions";
import { FormError, genericFailure } from "@/components/form/field";
import { isActiveRun, runResult, type RunStatus } from "@/components/suppliers/run-result";
import { Autocomplete } from "@/components/ui/autocomplete";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { EmptyState, Pill } from "@/components/ui/panel";
import { rankSuggestions } from "@/lib/search/suggest";
import { supplierSchema } from "@/lib/validation/catalogue";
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
  loginNeeded: boolean;
  lastRun: { status: RunStatus; when: string; at: string; byHand: boolean; detail: string } | null;
};

type Filter = "all" | "active" | "paused" | "attention";

const scheduleText = { off: "Only when asked", daily: "Every day", weekly: "Every week", monthly: "Every month" } as const;

// What needs doing for a supplier, as short labels. A supplier with any of these shows under Needs Attention.
const problems: { label: string; why: string; test: (s: SupplierRowData) => boolean }[] = [
  { label: "No Order Email", why: "Stock checks and orders have nowhere to go.", test: (s) => !s.orderEmail },
  { label: "Import Failed", why: "The last import could not read anything. Open the supplier to see why.", test: (s) => s.lastRun?.status === "failed" },
  { label: "Login Needed", why: "Set to read a signed in trade portal, but no login is saved.", test: (s) => s.loginNeeded },
  { label: "No Discount", why: "No trade discount is set, so products cost the full retail price.", test: (s) => s.discount === "0" },
];
const problemsOf = (s: SupplierRowData) => problems.filter((p) => p.test(s));

// The same checks the server makes, so a wrong value is caught beside the field before anything is sent.
const problemWith = (field: "defaultDiscount" | "leadTimeDays" | "orderEmail", value: string) => {
  const result = supplierSchema.shape[field].safeParse(value);
  return result.success ? null : (result.error.issues[0]?.message ?? "Check this value");
};

function domain(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** A value that turns into a small field when clicked. Enter or leaving the field saves, Escape cancels. */
function InlineEdit({ label, display, value, suffix, check, onSave, muted }: { label: string; display: string; value: string; suffix: string; check: (v: string) => string | null; onSave: (v: string) => Promise<boolean>; muted?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const errorId = useId();

  const save = () => {
    if (draft.trim() === value) {
      setError(null);
      return setEditing(false);
    }
    const problem = check(draft.trim());
    setError(problem);
    // A wrong value stays in the field with its message. Escape puts the old value back.
    if (problem) return;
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
          setError(null);
          setEditing(true);
          requestAnimationFrame(() => input.current?.select());
        }}
        className={cn(
          "group/edit -mx-1.5 inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 text-left transition-colors hover:bg-muted pointer-coarse:h-11",
          muted && "text-muted-foreground",
        )}
      >
        {display}
        <Pencil aria-hidden className="size-3 text-muted-foreground opacity-0 transition-opacity group-hover/edit:opacity-100 group-focus-visible/edit:opacity-100 pointer-coarse:opacity-60" />
      </button>
    );
  }
  return (
    <span className="grid gap-1">
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <input
          ref={input}
          aria-label={label}
          inputMode="decimal"
          autoComplete="off"
          maxLength={6}
          value={draft}
          disabled={pending}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(e) => {
            setDraft(e.target.value);
            if (error) setError(check(e.target.value.trim()));
          }}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              save();
            }
            if (e.key === "Escape") {
              setError(null);
              setEditing(false);
            }
          }}
          className="h-8 w-16 rounded-md border border-input bg-card px-2 text-sm tabular-nums aria-invalid:border-destructive"
        />
        <span className="text-[13px] text-muted-foreground">{suffix}</span>
      </span>
      {error ? (
        <span id={errorId} role="alert" className="block max-w-56 whitespace-normal text-[13px] font-medium text-destructive">
          {error}
        </span>
      ) : null}
    </span>
  );
}

/** The slim row of figures above the list. Counts follow the list, so a change made here shows straight away. */
function Figures({ rows, week, onShowAttention }: { rows: SupplierRowData[]; week: { added: number; priceChanges: number }; onShowAttention: () => void }) {
  const inUse = rows.filter((s) => s.active).length;
  const products = rows.reduce((sum, s) => sum + s.products, 0);
  const attention = rows.filter((s) => problemsOf(s).length).length;
  const n = (v: number) => v.toLocaleString("en-AU");
  const small = "ml-1 text-[13px] font-normal text-muted-foreground";
  return (
    <dl className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-border/70 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] @2xl:grid-cols-[1fr_1fr_1.7fr_1fr]">
      <div className="bg-card px-4 py-2.5">
        <dt className="text-xs text-muted-foreground">In Use</dt>
        <dd className="mt-0.5 text-[17px] font-medium leading-6">
          {n(inUse)}
          <span className={small}>of {n(rows.length)}</span>
        </dd>
      </div>
      <div className="bg-card px-4 py-2.5">
        <dt className="text-xs text-muted-foreground">Products</dt>
        <dd className="mt-0.5 text-[17px] font-medium leading-6">{n(products)}</dd>
      </div>
      <div className="bg-card px-4 py-2.5 @max-2xl:order-last @max-2xl:col-span-2">
        <dt className="text-xs text-muted-foreground">Last 7 Days</dt>
        <dd className="mt-0.5 truncate text-[17px] font-medium leading-6">
          {n(week.added)}
          <span className={small}>new {week.added === 1 ? "product" : "products"},</span> {n(week.priceChanges)}
          <span className={small}>{week.priceChanges === 1 ? "price change" : "price changes"}</span>
        </dd>
      </div>
      <div className={cn("relative bg-card px-4 py-2.5", attention && "transition-colors hover:bg-muted/40")}>
        <dt className="text-xs text-muted-foreground">Needs Attention</dt>
        <dd className={cn("mt-0.5 text-[17px] font-medium leading-6", attention ? "text-destructive" : "text-muted-foreground")}>{attention ? n(attention) : "None"}</dd>
        {attention ? <button type="button" onClick={onShowAttention} aria-label={attention === 1 ? "Show the supplier that needs attention" : `Show the ${attention} suppliers that need attention`} className="absolute inset-0 focus-visible:outline-offset-[-2px]" /> : null}
      </div>
    </dl>
  );
}

/** Order emails for every supplier missing one, saved together. Shown in the Needs Attention view. */
function OrderEmails({ suppliers, onSaved }: { suppliers: SupplierRowData[]; onSaved: (emails: Record<string, string>) => void }) {
  const router = useRouter();
  const baseId = useId();
  const [values, setValues] = useState<Record<string, string>>({});
  // Messages from the server, kept until the address is changed.
  const [errors, setErrors] = useState<Record<string, string>>({});
  // An address is checked once its field has been left, and all of them on Save.
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const filled = Object.entries(values).filter(([id, v]) => v.trim() && suppliers.some((s) => s.id === id));
  const problemFor = (id: string) => errors[id] ?? (touched[id] ? problemWith("orderEmail", values[id] ?? "") : null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setErrors({});
    setTouched(Object.fromEntries(filled.map(([id]) => [id, true])));
    const wrong = suppliers.find((s) => filled.some(([id]) => id === s.id) && problemWith("orderEmail", values[s.id] ?? ""));
    if (wrong) return document.getElementById(`${baseId}-${wrong.id}`)?.focus();
    startTransition(async () => {
      const result = await saveOrderEmails(filled.map(([supplierId, orderEmail]) => ({ supplierId, orderEmail }))).catch(() => null);
      if (!result) return setFormError(genericFailure);
      if (!result.ok) {
        if ("fieldErrors" in result) return setErrors(Object.fromEntries(Object.entries(result.fieldErrors).map(([id, messages]) => [id, messages[0]])));
        return setFormError(result.formError);
      }
      toast.success(result.saved === 1 ? "Order email saved" : `${result.saved} order emails saved`);
      onSaved(Object.fromEntries(filled.map(([id, v]) => [id, v.trim().toLowerCase()])));
      setValues({});
      router.refresh();
    });
  };

  return (
    <form onSubmit={submit} noValidate aria-label="Add order emails" className="mb-4 overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
      <div className="px-4 pb-3 pt-4 sm:px-5">
        <h2 className="font-sans text-[15px] font-medium leading-snug tracking-normal">Add Order Emails</h2>
        <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
          {suppliers.length === 1 ? "1 supplier has" : `${suppliers.length} suppliers have`} nowhere to send stock checks and orders. Fill in the ones you know and save them together.
        </p>
      </div>
      <ul className="divide-y divide-border/70 border-t border-border/70">
        {suppliers.map((s) => {
          const id = `${baseId}-${s.id}`;
          const error = problemFor(s.id);
          return (
            <li key={s.id} className="grid items-center gap-x-4 gap-y-1.5 px-4 py-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] sm:px-5">
              <label htmlFor={id} className="truncate text-sm font-medium">
                <span className="sr-only">Order email for </span>
                {s.name}
              </label>
              <div className="min-w-0">
                <Input
                  id={id}
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={254}
                  placeholder="orders@example.com"
                  value={values[s.id] ?? ""}
                  onChange={(e) => {
                    setValues((v) => ({ ...v, [s.id]: e.target.value }));
                    setErrors((all) => Object.fromEntries(Object.entries(all).filter(([id]) => id !== s.id)));
                  }}
                  onBlur={() => setTouched((t) => ({ ...t, [s.id]: true }))}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `${id}-error` : undefined}
                  className="h-9 rounded-lg"
                />
                {error ? (
                  <p id={`${id}-error`} role="alert" className="mt-1 text-[13px] font-medium text-destructive">
                    {error}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/70 bg-muted/30 px-4 py-3 sm:px-5">
        <Button type="submit" size="sm" disabled={pending || !filled.length} className="pointer-coarse:h-11">
          {pending ? "Saving" : "Save Order Emails"}
        </Button>
        <FormError message={formError} />
      </div>
    </form>
  );
}

// Below the 56rem container width each row is a card. From it up, the list is a table.
const cell = "block @4xl:table-cell @4xl:border-b @4xl:border-border/70 @4xl:px-3 @4xl:py-2.5 @4xl:align-middle";
const caption =
  "@max-4xl:before:mb-1 @max-4xl:before:block @max-4xl:before:text-[0.68rem] @max-4xl:before:font-semibold @max-4xl:before:uppercase @max-4xl:before:tracking-[0.12em] @max-4xl:before:text-muted-foreground @max-4xl:before:content-[attr(data-label)]";
const fact = cn(cell, caption, "basis-1/2 pr-3 @xl:basis-1/4");
const head = "px-3 py-2.5 text-left text-[0.68rem] font-semibold uppercase tracking-[0.12em] whitespace-nowrap text-muted-foreground";
const menuItem = "min-h-9 gap-2.5 rounded-lg px-2.5 text-[13.5px] pointer-coarse:min-h-11";

function Row({
  s,
  importing,
  onSave,
  onImport,
}: {
  s: SupplierRowData;
  importing: boolean;
  onSave: (s: SupplierRowData, patch: { defaultDiscount?: string; leadTimeDays?: string; active?: boolean }, optimistic: Partial<SupplierRowData>, ok: string) => Promise<boolean>;
  onImport: (s: SupplierRowData) => void;
}) {
  const issues = problemsOf(s);
  const running = s.lastRun ? isActiveRun(s.lastRun.status) : false;
  const result = s.lastRun ? runResult[s.lastRun.status] : null;
  const toggle = () => void onSave(s, { active: !s.active }, { active: !s.active }, s.active ? `${s.name} is paused` : `${s.name} is back in use`);

  return (
    <tr className="flex flex-wrap items-start gap-y-3 px-4 py-3.5 transition-colors sm:px-5 @4xl:table-row @4xl:p-0 @4xl:hover:bg-muted/30">
      <td className={cn(cell, "order-1 min-w-0 flex-1 pr-3 @4xl:pl-5")}>
        <Link href={`/suppliers/${s.id}`} title={s.name} className={cn("block truncate text-[14.5px] font-medium leading-5 underline-offset-4 hover:underline", !s.active && "text-foreground/60")}>
          {s.name}
        </Link>
        <span className="block truncate text-[12.5px] leading-5 text-muted-foreground">
          {s.website ? (
            <a href={s.website} target="_blank" rel="noreferrer" className="hover:text-foreground hover:underline hover:underline-offset-2">
              {domain(s.website)}
            </a>
          ) : (
            "No website"
          )}
        </span>
      </td>

      <td data-label="Trade Discount" className={cn(fact, "order-5 whitespace-nowrap")}>
        <InlineEdit
          label={`Trade discount for ${s.name}`}
          display={`${s.discount}% off`}
          value={s.discount}
          suffix="% off"
          muted={s.discount === "0"}
          check={(v) => problemWith("defaultDiscount", v)}
          onSave={(v) => onSave(s, { defaultDiscount: v }, { discount: v.replace(/\.0+$/, "") }, "Trade discount saved")}
        />
      </td>

      <td data-label="Lead Time" className={cn(fact, "order-6 whitespace-nowrap")}>
        <InlineEdit
          label={`Lead time for ${s.name}`}
          display={s.leadTimeDays == null ? "Not set" : `${s.leadTimeDays} ${s.leadTimeDays === 1 ? "day" : "days"}`}
          value={s.leadTimeDays == null ? "" : String(s.leadTimeDays)}
          suffix="days"
          muted={s.leadTimeDays == null}
          check={(v) => problemWith("leadTimeDays", v)}
          onSave={(v) => onSave(s, { leadTimeDays: v }, { leadTimeDays: v === "" ? null : Number(v) }, "Lead time saved")}
        />
      </td>

      <td data-label="Products" className={cn(fact, "order-7 @4xl:text-right")}>
        <Link href={`/catalogue?supplier=${s.id}`} className="inline-flex h-8 items-center tabular-nums underline-offset-4 hover:underline pointer-coarse:h-11">
          {s.products.toLocaleString("en-AU")}
        </Link>
      </td>

      <td data-label="Last Import" className={cn(fact, "order-8")}>
        {s.lastRun && result ? (
          <span className="block min-w-0" title={`${s.lastRun.byHand ? "Started by hand" : "Started on schedule"}, ${s.lastRun.at}. ${result.label}: ${s.lastRun.detail}. Checks for changes: ${scheduleText[s.schedule].toLowerCase()}.`}>
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 whitespace-nowrap leading-5 @4xl:flex-nowrap">
              <span className="text-[13.5px] tabular-nums">{s.lastRun.when}</span>
              <Pill tone={result.tone}>{result.label}</Pill>
            </span>
            <span className="mt-1 block truncate text-xs leading-4 text-muted-foreground">{s.lastRun.detail}</span>
          </span>
        ) : s.canImport ? (
          <span className="block min-w-0">
            <span className="block leading-5 text-muted-foreground">Not run yet</span>
            <span className="mt-1 block truncate text-xs leading-4 text-muted-foreground">Checks {scheduleText[s.schedule].toLowerCase()}</span>
          </span>
        ) : (
          <span className="block min-w-0" title="No website import is set up. Products come from price lists or are added by hand.">
            <Pill tone="neutral">Manual Only</Pill>
            <span className="mt-1 block truncate text-xs leading-4 text-muted-foreground">Price lists or by hand</span>
          </span>
        )}
      </td>

      <td data-label="Health" className={cn(cell, "order-4 basis-full", issues.length ? "" : "@max-4xl:hidden")}>
        {issues.length ? (
          <span className="flex flex-wrap gap-1">
            {issues.map((p) => (
              <span key={p.label} title={p.why}>
                <Pill tone="warn">{p.label}</Pill>
              </span>
            ))}
          </span>
        ) : (
          <span className="text-[13px] text-muted-foreground">None</span>
        )}
      </td>

      <td className={cn(cell, "order-2 shrink-0 self-center @4xl:pr-4")}>
        <span className="flex items-center justify-end gap-1">
          <Pill tone={s.active ? "sage" : "neutral"}>{s.active ? "In Use" : "Paused"}</Pill>
          <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Actions for ${s.name}`}
            className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground pointer-coarse:size-11"
          >
            {importing ? <RefreshCw aria-hidden className="size-4 animate-spin" /> : <Ellipsis aria-hidden className="size-4" />}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={6} className="w-60 rounded-xl p-1.5">
            <DropdownMenuItem disabled={!s.canImport || running || importing} onClick={() => onImport(s)} className={menuItem}>
              <RefreshCw aria-hidden className="text-muted-foreground" />
              <span className="grid">
                <span>{running ? "Import Running" : "Import Now"}</span>
                {!s.canImport ? <span className="text-xs text-muted-foreground">Set up importing on its page first</span> : null}
              </span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={toggle} className={menuItem}>
              {s.active ? <Pause aria-hidden className="text-muted-foreground" /> : <Play aria-hidden className="text-muted-foreground" />}
              {s.active ? "Pause Supplier" : "Resume Supplier"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <Menu.LinkItem closeOnClick render={<Link href={`/suppliers/${s.id}`} />} className={cn("flex items-center rounded-lg outline-none focus:bg-accent [&_svg]:size-4", menuItem)}>
              <ArrowUpRight aria-hidden className="text-muted-foreground" />
              Open Supplier
            </Menu.LinkItem>
            <Menu.LinkItem closeOnClick render={<Link href={`/catalogue?supplier=${s.id}`} />} className={cn("flex items-center rounded-lg outline-none focus:bg-accent [&_svg]:size-4", menuItem)}>
              <Package aria-hidden className="text-muted-foreground" />
              View Products
            </Menu.LinkItem>
          </DropdownMenuContent>
          </DropdownMenu>
        </span>
      </td>
    </tr>
  );
}

export function SupplierList({ rows, week }: { rows: SupplierRowData[]; week: { added: number; priceChanges: number } }) {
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
    attention: merged.filter((s) => problemsOf(s).length).length,
  };
  const q = query.trim().toLowerCase();
  const shown = merged.filter((s) => {
    if (filter === "active" && !s.active) return false;
    if (filter === "paused" && s.active) return false;
    if (filter === "attention" && !problemsOf(s).length) return false;
    return !q || s.name.toLowerCase().includes(q) || (s.website ?? "").toLowerCase().includes(q);
  });
  const missingEmail = filter === "attention" ? shown.filter((s) => !s.orderEmail) : [];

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
    <section aria-label="Supplier list" className="rise @container">
      <Figures rows={merged} week={week} onShowAttention={() => setFilter("attention")} />

      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <Autocomplete
          aria-label="Find a supplier"
          type="search"
          value={query}
          onValueChange={setQuery}
          onPick={(s) => setQuery(s.label)}
          suggestions={(text) => rankSuggestions(merged, text, (s) => [s.name, s.website ?? ""], 6).map((s) => ({ id: s.id, label: s.name, meta: s.products === 1 ? "1 product" : `${s.products.toLocaleString("en-AU")} products` }))}
          listLabel="Supplier names"
          placeholder="Find a supplier"
          wrapperClassName="w-full @xl:w-72"
          className="h-10 rounded-full bg-card pl-9 pr-10 text-sm pointer-coarse:h-11 [&::-webkit-search-cancel-button]:hidden"
        >
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          {query ? (
            <button type="button" aria-label="Clear the search" onClick={() => setQuery("")} className="absolute right-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted pointer-coarse:size-11">
              <X aria-hidden className="size-4" />
            </button>
          ) : null}
        </Autocomplete>
        <div role="group" aria-label="Show suppliers" className="flex max-w-full overflow-x-auto rounded-full bg-muted p-1 [scrollbar-width:none]">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                "inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] transition-colors pointer-coarse:h-11 pointer-coarse:px-3.5",
                filter === f.key ? "bg-card font-medium shadow-[var(--shadow-soft)]" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label}
              <span className={cn("text-xs tabular-nums", filter === f.key ? "text-muted-foreground" : "text-muted-foreground/70", f.key === "attention" && counts.attention > 0 && filter !== f.key && "text-destructive")}>{counts[f.key]}</span>
            </button>
          ))}
        </div>
        <p role="status" className="text-[13px] text-muted-foreground @2xl:ml-auto">
          {shown.length === merged.length ? (merged.length === 1 ? "1 supplier" : `${merged.length} suppliers`) : `${shown.length} of ${merged.length} suppliers`}
        </p>
      </div>

      {missingEmail.length ? <OrderEmails suppliers={missingEmail} onSaved={(emails) => setLocal((l) => ({ ...l, ...Object.fromEntries(Object.entries(emails).map(([id, orderEmail]) => [id, { ...l[id], orderEmail }])) }))} /> : null}

      {shown.length === 0 ? (
        <EmptyState
          title={filter === "attention" && !q ? "Nothing Needs Attention" : "No Suppliers Match"}
          action={
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setFilter("all");
              }}
              className="inline-flex h-10 items-center rounded-full px-4 text-sm font-medium ring-1 ring-inset ring-foreground/15 hover:ring-foreground/35 pointer-coarse:h-11"
            >
              Show All Suppliers
            </button>
          }
        >
          {filter === "attention" && !q ? "Every supplier has an order email, a trade discount, a working import and any login its import needs." : "Try a different name, or show all suppliers."}
        </EmptyState>
      ) : (
        <div className="overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
          <table aria-label="Suppliers" className="block w-full border-collapse text-sm @4xl:table @4xl:table-fixed">
            <thead className="sr-only @4xl:not-sr-only @4xl:table-header-group">
              <tr className="bg-muted/40">
                <th scope="col" className={cn(head, "border-b border-border/70 pl-5")}>
                  Supplier
                </th>
                <th scope="col" className={cn(head, "w-[6.75rem] border-b border-border/70")}>
                  Discount
                </th>
                <th scope="col" className={cn(head, "w-[6.25rem] border-b border-border/70")}>
                  Lead Time
                </th>
                <th scope="col" className={cn(head, "w-24 border-b border-border/70 text-right")}>
                  Products
                </th>
                <th scope="col" className={cn(head, "w-[11.5rem] border-b border-border/70")}>
                  Last Import
                </th>
                <th scope="col" className={cn(head, "w-36 border-b border-border/70")}>
                  Health
                </th>
                <th scope="col" className={cn(head, "w-[7.5rem] border-b border-border/70 pr-4 text-right")}>
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="block divide-y divide-border/70 @4xl:table-row-group @4xl:divide-y-0 @4xl:[&>tr:last-child>td]:border-b-0">
              {shown.map((s) => (
                <Row key={s.id} s={s} importing={importing === s.id} onSave={save} onImport={(r) => void runImport(r)} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
