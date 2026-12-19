"use client";

import { Menu } from "@base-ui/react/menu";
import { ArrowUpRight, BadgePercent, Check, ChevronRight, Ellipsis, KeyRound, Mail, Package, Pause, Pencil, Play, RefreshCw, Search, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { saveOrderEmails, startImport, updateSupplierQuick } from "@/app/(app)/suppliers/actions";
import { FormError, genericFailure } from "@/components/form/field";
import { isActiveRun, runResult, type RunStatus } from "@/components/suppliers/run-result";
import { GoodText, ProblemText, RunStatusText, StatusTag } from "@/components/suppliers/status-text";
import { Autocomplete } from "@/components/ui/autocomplete";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/panel";
import { rankSuggestions } from "@/lib/search/suggest";
import { supplierSchema } from "@/lib/validation/catalogue";
import { cn } from "@/lib/utils";

export type SupplierRowData = {
  id: string;
  name: string;
  website: string | null;
  orderEmail: string | null;
  contactName: string | null;
  phone: string | null;
  freightNote: string | null;
  rules: { id: string; matchType: "category" | "brand"; matchValue: string; discount: string }[];
  discount: string; // percentage as text, for example "20" or "12.5"
  leadTimeDays: number | null;
  active: boolean;
  products: number;
  schedule: "off" | "daily" | "weekly" | "monthly";
  canImport: boolean;
  loginNeeded: boolean;
  lastRun: { status: RunStatus; when: string; at: string; byHand: boolean; detail: string } | null;
  // How the import signs in and fetches. Only sent to studio admins; null for everyone else.
  access: { loginSaved: boolean; reads: string | null; proxy: string } | null;
};

type Filter = "all" | "active" | "paused" | "attention";

const scheduleText = { off: "Only when asked", daily: "Every day", weekly: "Every week", monthly: "Every month" } as const;

// What needs doing for a supplier, as short labels. A supplier with any of these shows under Needs Attention.
const problems: { label: string; why: string; test: (s: SupplierRowData) => boolean }[] = [
  { label: "Needs Order Email", why: "Stock checks and orders have nowhere to go.", test: (s) => !s.orderEmail },
  { label: "Import Failed", why: "The last import could not read anything. Open the supplier to see why.", test: (s) => s.lastRun?.status === "failed" },
  { label: "Needs Login", why: "Set to read a signed in trade portal, but no login is saved.", test: (s) => s.loginNeeded },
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
function InlineEdit({
  label,
  display,
  value,
  suffix,
  check,
  onSave,
  muted,
  kind = "number",
}: {
  label: string;
  display: string;
  value: string;
  suffix?: string;
  check: (v: string) => string | null;
  onSave: (v: string) => Promise<boolean>;
  muted?: boolean;
  kind?: "number" | "email";
}) {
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
          "group/edit -mx-1.5 inline-flex h-8 max-w-full items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 text-left transition-colors hover:bg-muted pointer-coarse:h-11",
          muted && "text-muted-foreground",
        )}
      >
        <span className={cn(kind === "email" && "truncate")}>{display}</span>
        <Pencil aria-hidden className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/edit:opacity-100 group-focus-visible/edit:opacity-100 pointer-coarse:opacity-60" />
      </button>
    );
  }
  return (
    <span className="grid gap-1">
      <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap", kind === "email" && "w-full")}>
        <input
          ref={input}
          aria-label={label}
          type={kind === "email" ? "email" : "text"}
          inputMode={kind === "email" ? "email" : "decimal"}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={kind === "email" ? 254 : 6}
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
          className={cn("h-8 rounded-md border border-input bg-card px-2 text-sm aria-invalid:border-destructive pointer-coarse:h-11", kind === "email" ? "w-full min-w-0 max-w-72" : "w-16 tabular-nums")}
        />
        {suffix ? <span className="text-[13px] text-muted-foreground">{suffix}</span> : null}
      </span>
      {error ? (
        <span id={errorId} role="alert" className="block max-w-56 whitespace-normal text-[13px] font-medium text-destructive">
          {error}
        </span>
      ) : null}
    </span>
  );
}

/** Four equal tiles above the list: a label, one figure, one short line. Counts follow the list, so a change made here shows straight away. */
function Figures({ rows, week, onShowAttention }: { rows: SupplierRowData[]; week: { added: number; priceChanges: number }; onShowAttention: () => void }) {
  const inUse = rows.filter((s) => s.active).length;
  const products = rows.reduce((sum, s) => sum + s.products, 0);
  const attention = rows.filter((s) => problemsOf(s).length).length;
  const n = (v: number) => v.toLocaleString("en-AU");
  const tiles: { label: string; value: string; note: string; tone?: string }[] = [
    { label: "In Use", value: n(inUse), note: `of ${n(rows.length)} ${rows.length === 1 ? "supplier" : "suppliers"}` },
    { label: "Products", value: n(products), note: "across all suppliers" },
    { label: "This Week", value: n(week.added), note: `new ${week.added === 1 ? "product" : "products"}, ${n(week.priceChanges)} ${week.priceChanges === 1 ? "price change" : "price changes"}` },
    attention
      ? { label: "Needs Attention", value: n(attention), note: attention === 1 ? "supplier to fix" : "suppliers to fix", tone: "text-clay" }
      : { label: "Needs Attention", value: "0", note: "All good", tone: "text-sage" },
  ];
  return (
    <dl className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-border/70 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] @2xl:grid-cols-4">
      {tiles.map((t, i) => {
        const button = i === 3 && attention > 0;
        return (
          <div key={t.label} className={cn("relative flex min-w-0 flex-col bg-card px-4 py-3", button && "transition-colors hover:bg-muted/40")}>
            <dt className="text-xs text-muted-foreground">{t.label}</dt>
            <dd className={cn("mt-1 font-heading text-[1.6rem] leading-none", t.tone)}>{t.value}</dd>
            <dd className="mt-1.5 text-[12.5px] leading-4 text-muted-foreground @2xl:truncate">{t.note}</dd>
            {button ? (
              <button
                type="button"
                onClick={onShowAttention}
                aria-label={attention === 1 ? "Show the supplier that needs attention" : `Show the ${attention} suppliers that need attention`}
                className="absolute inset-0 focus-visible:outline-offset-[-2px]"
              />
            ) : null}
          </div>
        );
      })}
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
                  className="h-9 rounded-md"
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
const menuItem = "min-h-9 gap-2.5 rounded-md px-2.5 text-[13.5px] pointer-coarse:min-h-11";
const quietIcon = "size-3.5 shrink-0";

type SaveFn = (s: SupplierRowData, patch: { defaultDiscount?: string; leadTimeDays?: string; active?: boolean }, optimistic: Partial<SupplierRowData>, ok: string) => Promise<boolean>;

const leadTimeText = (days: number | null) => (days == null ? "Not set" : `${days} ${days === 1 ? "day" : "days"}`);

type CardTone = "clay" | "sage" | "ochre" | "slate";
const cardTones: Record<CardTone, string> = { clay: "bg-clay/12 text-clay", sage: "bg-sage/12 text-sage", ochre: "bg-ochre/12 text-ochre", slate: "bg-slate/12 text-slate" };

/** One of the cards inside an open supplier: a header with its icon, then its facts, then an optional footer. */
function Card({ title, icon: Icon, tone, children, footer }: { title: string; icon: typeof Check; tone: CardTone; children: ReactNode; footer?: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col rounded-xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.07]">
      <header className="flex items-center gap-2.5 px-4 pb-2 pt-4">
        <span aria-hidden className={cn("flex size-7 shrink-0 items-center justify-center rounded-md", cardTones[tone])}>
          <Icon className="size-3.5" strokeWidth={1.8} />
        </span>
        <h3 id={id} className="font-sans text-[14px] font-medium leading-5 tracking-normal">
          {title}
        </h3>
      </header>
      <div className="flex flex-1 flex-col px-4 pb-2">{children}</div>
      {footer ? <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border/70 px-4 py-3">{footer}</div> : null}
    </section>
  );
}

/** Label on the left, value on the right, with a hairline between rows. */
function Facts({ children }: { children: ReactNode }) {
  return <dl className="divide-y divide-border/70 text-[13.5px]">{children}</dl>;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-10 items-center justify-between gap-4 py-1.5">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 flex-1 text-right font-medium [&>button]:-mr-1.5">{children}</dd>
    </div>
  );
}

/** A large figure at the top of a card, such as the discount or the product count. */
function Figure({ value, unit }: { value: string; unit: ReactNode }) {
  return (
    <p className="flex items-baseline gap-2 pb-3 pt-1">
      <span className="font-heading text-[2.1rem] leading-none">{value}</span>
      <span className="text-[13px] text-muted-foreground">{unit}</span>
    </p>
  );
}

/** The missing order email, added right where the warning is. */
function AddOrderEmail({ s, onSaveEmail }: { s: SupplierRowData; onSaveEmail: (s: SupplierRowData, email: string) => Promise<boolean> }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const id = useId();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = value.trim();
    const problem = v ? problemWith("orderEmail", v) : "Enter an email address like name@example.com";
    setError(problem);
    if (problem) return;
    startTransition(async () => {
      if (await onSaveEmail(s, v)) setValue("");
    });
  };
  return (
    <form onSubmit={submit} noValidate aria-label={`Add an order email for ${s.name}`} className="mb-2 rounded-lg bg-clay/10 p-3">
      <p className="flex items-start gap-1.5 text-[13px] font-medium leading-snug text-clay">
        <TriangleAlert aria-hidden className={cn(quietIcon, "mt-0.5")} />
        No order email. Stock checks and orders have nowhere to go.
      </p>
      <label htmlFor={id} className="sr-only">
        Order email for {s.name}
      </label>
      <div className="mt-2.5 flex gap-2">
        <Input
          id={id}
          type="email"
          inputMode="email"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          placeholder="orders@example.com"
          value={value}
          disabled={pending}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => {
            setValue(e.target.value);
            if (error) setError(null);
          }}
          className="h-8 min-w-0 flex-1 rounded-md bg-card text-[13px] pointer-coarse:h-11"
        />
        <Button type="submit" size="sm" disabled={pending} className="shrink-0 pointer-coarse:h-11">
          {pending ? "Saving" : "Save"}
        </Button>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-[13px] font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}

/** Everything about one supplier, opened under its row. Uses the same saves as the row itself. */
function SupplierDetail({
  s,
  importing,
  onSave,
  onSaveEmail,
  onImport,
}: {
  s: SupplierRowData;
  importing: boolean;
  onSave: SaveFn;
  onSaveEmail: (s: SupplierRowData, email: string) => Promise<boolean>;
  onImport: (s: SupplierRowData) => void;
}) {
  const running = s.lastRun ? isActiveRun(s.lastRun.status) : false;
  const link = "underline decoration-foreground/25 underline-offset-4 hover:decoration-foreground";
  const muted = "font-normal text-muted-foreground";
  const toggle = () => void onSave(s, { active: !s.active }, { active: !s.active }, s.active ? `${s.name} is paused` : `${s.name} is back in use`);

  return (
    <div className="p-4 sm:p-6">
      <div className={cn("grid gap-4", s.access ? "@3xl:grid-cols-2 @[78rem]:grid-cols-4" : "@3xl:grid-cols-3")}>
        <Card title="Contact" icon={Mail} tone="slate">
          {!s.orderEmail ? <AddOrderEmail s={s} onSaveEmail={onSaveEmail} /> : null}
          <Facts>
            {s.orderEmail ? (
              <Fact label="Order Email">
                <InlineEdit
                  kind="email"
                  label={`Order email for ${s.name}`}
                  display={s.orderEmail}
                  value={s.orderEmail}
                  check={(v) => (v ? problemWith("orderEmail", v) : "Enter an email address like name@example.com")}
                  onSave={(v) => onSaveEmail(s, v)}
                />
              </Fact>
            ) : null}
            <Fact label="Contact">{s.contactName ?? <span className={muted}>Not saved</span>}</Fact>
            <Fact label="Phone">
              {s.phone ? (
                <a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`} className={link}>
                  {s.phone}
                </a>
              ) : (
                <span className={muted}>Not saved</span>
              )}
            </Fact>
            <Fact label="Website">
              {s.website ? (
                <a href={s.website} target="_blank" rel="noreferrer" className={cn(link, "inline-flex max-w-full items-center gap-1")}>
                  <span className="truncate">{domain(s.website)}</span>
                  <ArrowUpRight aria-hidden className={cn(quietIcon, "text-muted-foreground")} />
                </a>
              ) : (
                <span className={muted}>Not saved</span>
              )}
            </Fact>
          </Facts>
        </Card>

        <Card title="Pricing" icon={BadgePercent} tone="ochre">
          <Figure value={s.discount === "0" ? "0%" : `${s.discount}%`} unit={s.discount === "0" ? "No trade discount" : "off retail"} />
          <Facts>
            {s.rules.map((r) => (
              <Fact key={r.id} label={`${r.matchValue} ${r.matchType === "brand" ? "brand" : "category"}`}>
                {r.discount}% off
              </Fact>
            ))}
            {s.rules.length ? null : <Fact label="Rules">None</Fact>}
            <Fact label="Freight">{s.freightNote ? <span className="line-clamp-2">{s.freightNote}</span> : <span className={muted}>Not recorded</span>}</Fact>
            <Fact label="Lead Time">
              <InlineEdit
                label={`Lead time for ${s.name}`}
                display={leadTimeText(s.leadTimeDays)}
                value={s.leadTimeDays == null ? "" : String(s.leadTimeDays)}
                suffix="days"
                muted={s.leadTimeDays == null}
                check={(v) => problemWith("leadTimeDays", v)}
                onSave={(v) => onSave(s, { leadTimeDays: v }, { leadTimeDays: v === "" ? null : Number(v) }, "Lead time saved")}
              />
            </Fact>
          </Facts>
        </Card>

        <Card
          title="Catalogue"
          icon={Package}
          tone="sage"
          footer={
            <>
              <Button type="button" size="sm" variant="outline" disabled={!s.canImport || running || importing} onClick={() => onImport(s)} className="pointer-coarse:h-11">
                <RefreshCw aria-hidden className={cn("size-3.5", (running || importing) && "animate-spin motion-reduce:animate-none")} />
                {running || importing ? "Import Running" : "Import Now"}
              </Button>
              {!s.canImport ? <span className="text-[12.5px] text-muted-foreground">Set up importing on the full page first</span> : null}
            </>
          }
        >
          <Figure
            value={s.products.toLocaleString("en-AU")}
            unit={
              <Link href={`/catalogue?supplier=${s.id}`} className={cn(link, "inline-flex items-center gap-0.5")}>
                {s.products === 1 ? "product" : "products"}, view in catalogue
                <ArrowUpRight aria-hidden className={quietIcon} />
              </Link>
            }
          />
          <Facts>
            <Fact label="Last Import">{s.lastRun ? <RunStatusText status={s.lastRun.status} when={s.lastRun.when} /> : <span className={muted}>{s.canImport ? "Not run yet" : "Manual only"}</span>}</Fact>
            {s.lastRun ? <Fact label="Result">{s.lastRun.detail}</Fact> : null}
            <Fact label="Schedule">{s.canImport ? scheduleText[s.schedule] : <span className={muted}>Not set up</span>}</Fact>
          </Facts>
        </Card>

        {s.access ? (
          <Card title="Access" icon={KeyRound} tone="slate">
            <Facts>
              <Fact label="Trade Login">
                {s.access.loginSaved ? (
                  <GoodText>Saved</GoodText>
                ) : s.loginNeeded ? (
                  <ProblemText>Needed</ProblemText>
                ) : (
                  <span className={muted}>Not needed</span>
                )}
              </Fact>
              <Fact label="Reads">{s.access.reads ?? <span className={muted}>Not set up</span>}</Fact>
              <Fact label="Proxy">{s.access.proxy}</Fact>
            </Facts>
          </Card>
        ) : null}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
        <Button type="button" variant="ghost" size="sm" onClick={toggle} className="h-9 text-muted-foreground pointer-coarse:h-11">
          {s.active ? <Pause aria-hidden className="size-3.5" /> : <Play aria-hidden className="size-3.5" />}
          {s.active ? "Pause Supplier" : "Resume Supplier"}
        </Button>
        <Link href={`/suppliers/${s.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground pointer-coarse:h-11">
          Open Full Page
          <span aria-hidden>
            <ArrowUpRight className="size-4" />
          </span>
        </Link>
      </div>
    </div>
  );
}

// Clicks on these, inside a row, do their own thing rather than open the row.
const ownControls = "a, button, input, textarea, select, label, [role='menuitem'], [role='menu']";

function Row({
  s,
  open,
  importing,
  onToggle,
  onSave,
  onSaveEmail,
  onImport,
}: {
  s: SupplierRowData;
  open: boolean;
  importing: boolean;
  onToggle: (id: string) => void;
  onSave: SaveFn;
  onSaveEmail: (s: SupplierRowData, email: string) => Promise<boolean>;
  onImport: (s: SupplierRowData) => void;
}) {
  const issues = problemsOf(s);
  const running = s.lastRun ? isActiveRun(s.lastRun.status) : false;
  const result = s.lastRun ? runResult[s.lastRun.status] : null;
  const toggle = () => void onSave(s, { active: !s.active }, { active: !s.active }, s.active ? `${s.name} is paused` : `${s.name} is back in use`);
  const detailId = `supplier-detail-${s.id}`;
  // The open supplier is marked by a line down its left edge, green when all is well and clay when something needs doing.
  const accent = issues.length
    ? { card: "@max-4xl:shadow-[inset_3px_0_0_var(--clay)]", cell: "@4xl:shadow-[inset_3px_0_0_var(--clay)]" }
    : { card: "@max-4xl:shadow-[inset_3px_0_0_var(--sage)]", cell: "@4xl:shadow-[inset_3px_0_0_var(--sage)]" };
  // The panel's contents are built the first time it opens, then kept so closing can animate.
  const [built, setBuilt] = useState(open);
  if (open && !built) setBuilt(true);

  return (
    <>
      <tr
        id={`supplier-${s.id}`}
        data-guide="suppliers.row"
        data-open={open || undefined}
        tabIndex={0}
        aria-expanded={open}
        aria-controls={detailId}
        onClick={(e) => {
          const target = e.target as Element;
          // Clicks inside the actions menu arrive here through its portal, and controls handle themselves.
          if (!e.currentTarget.contains(target) || target.closest(ownControls)) return;
          if (window.getSelection()?.toString()) return;
          onToggle(s.id);
        }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
          e.preventDefault();
          onToggle(s.id);
        }}
        className={cn(
          "flex cursor-pointer scroll-mt-24 flex-wrap items-start gap-y-3 px-4 py-3.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5 @max-4xl:hover:bg-muted/20 @4xl:table-row @4xl:p-0 @4xl:hover:bg-muted/30",
          open && cn("bg-muted/50 @max-4xl:hover:bg-muted/50 @4xl:hover:bg-muted/50", accent.card),
        )}
      >
        <td className={cn(cell, "order-1 min-w-0 flex-1 pr-3 @max-4xl:basis-3/5 @4xl:pl-5", open && cn("@4xl:border-b-transparent", accent.cell))}>
          <span className="flex min-w-0 items-start gap-2">
            <ChevronRight aria-hidden className={cn("mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none", open && "rotate-90")} />
            <span className="min-w-0">
              <span title={s.name} className={cn("block truncate text-[14.5px] font-medium leading-5", !s.active && "text-foreground/60", open && "font-semibold")}>
                {s.name}
              </span>
              <span className="block truncate text-[12.5px] leading-5 text-muted-foreground">
                {s.website ? (
                  <a href={s.website} target="_blank" rel="noreferrer" className="hover:text-foreground hover:underline hover:underline-offset-2">
                    {domain(s.website)}
                  </a>
                ) : (
                  "No website"
                )}
              </span>
            </span>
          </span>
        </td>

        <td data-label="Trade Discount" className={cn(fact, "order-5 whitespace-nowrap", open && "@4xl:border-b-transparent")}>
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

        <td data-label="Lead Time" className={cn(fact, "order-6 whitespace-nowrap", open && "@4xl:border-b-transparent")}>
          <InlineEdit
            label={`Lead time for ${s.name}`}
            display={leadTimeText(s.leadTimeDays)}
            value={s.leadTimeDays == null ? "" : String(s.leadTimeDays)}
            suffix="days"
            muted={s.leadTimeDays == null}
            check={(v) => problemWith("leadTimeDays", v)}
            onSave={(v) => onSave(s, { leadTimeDays: v }, { leadTimeDays: v === "" ? null : Number(v) }, "Lead time saved")}
          />
        </td>

        <td data-label="Products" className={cn(fact, "order-7 @4xl:text-right", open && "@4xl:border-b-transparent")}>
          <Link href={`/catalogue?supplier=${s.id}`} className="inline-flex h-8 items-center tabular-nums underline-offset-4 hover:underline pointer-coarse:h-11">
            {s.products.toLocaleString("en-AU")}
          </Link>
        </td>

        <td data-label="Last Import" className={cn(fact, "order-8", open && "@4xl:border-b-transparent")}>
          {s.lastRun && result ? (
            <span className="block min-w-0" title={`${s.lastRun.byHand ? "Started by hand" : "Started on schedule"}, ${s.lastRun.at}. ${result.label}: ${s.lastRun.detail}. Checks for changes: ${scheduleText[s.schedule].toLowerCase()}.`}>
              <RunStatusText status={s.lastRun.status} when={s.lastRun.when} />
              <span className="mt-0.5 block truncate text-xs leading-4 text-muted-foreground">{s.lastRun.detail}</span>
            </span>
          ) : s.canImport ? (
            <span className="block min-w-0">
              <span className="block leading-5 text-muted-foreground">Not run yet</span>
              <span className="mt-0.5 block truncate text-xs leading-4 text-muted-foreground">Checks {scheduleText[s.schedule].toLowerCase()}</span>
            </span>
          ) : (
            <span className="block min-w-0" title="No website import is set up. Products come from price lists or are added by hand.">
              <span className="block leading-5 text-muted-foreground">Manual Only</span>
              <span className="mt-0.5 block truncate text-xs leading-4 text-muted-foreground">Price lists or by hand</span>
            </span>
          )}
        </td>

        <td data-label="Health" className={cn(cell, "order-4 basis-full", issues.length ? "" : "@max-4xl:hidden", open && "@4xl:border-b-transparent")}>
          {issues.length ? (
            <span className="grid gap-0.5">
              {issues.map((p) => (
                <ProblemText key={p.label} title={p.why}>
                  {p.label}
                </ProblemText>
              ))}
            </span>
          ) : (
            <GoodText>Ready</GoodText>
          )}
        </td>

        <td className={cn(cell, "order-2 shrink-0 self-center @4xl:pr-4", open && "@4xl:border-b-transparent")}>
          <span className="flex items-center justify-end gap-1">
            <StatusTag active={s.active} />
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={`Actions for ${s.name}`}
                className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground pointer-coarse:size-11"
              >
                {importing ? <RefreshCw aria-hidden className="size-4 animate-spin" /> : <Ellipsis aria-hidden className="size-4" />}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={6} className="w-60 rounded-lg p-1.5">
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
                <Menu.LinkItem closeOnClick render={<Link href={`/suppliers/${s.id}`} />} className={cn("flex items-center rounded-md outline-none focus:bg-accent [&_svg]:size-4", menuItem)}>
                  <ArrowUpRight aria-hidden className="text-muted-foreground" />
                  Open Supplier
                </Menu.LinkItem>
                <Menu.LinkItem closeOnClick render={<Link href={`/catalogue?supplier=${s.id}`} />} className={cn("flex items-center rounded-md outline-none focus:bg-accent [&_svg]:size-4", menuItem)}>
                  <Package aria-hidden className="text-muted-foreground" />
                  View Products
                </Menu.LinkItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
        </td>
      </tr>
      <tr data-detail className={cn("block @4xl:table-row", open && cn("bg-muted/50", accent.card))}>
        <td colSpan={7} className={cn("block p-0 @4xl:table-cell", open && cn("@4xl:border-b @4xl:border-border/70", accent.cell))}>
          <div
            id={detailId}
            role="region"
            aria-label={`${s.name} details`}
            data-guide="suppliers.detail"
            inert={!open}
            className={cn("grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}
          >
            <div className="min-h-0 overflow-hidden">{built ? <SupplierDetail s={s} importing={importing} onSave={onSave} onSaveEmail={onSaveEmail} onImport={onImport} /> : null}</div>
          </div>
        </td>
      </tr>
    </>
  );
}

export function SupplierList({ rows, week, initialOpen = null }: { rows: SupplierRowData[]; week: { added: number; priceChanges: number }; initialOpen?: string | null }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [local, setLocal] = useState<Record<string, Partial<SupplierRowData>>>({});
  const [importing, setImporting] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(() => (initialOpen && rows.some((r) => r.id === initialOpen) ? initialOpen : null));

  // A supplier opened from a link is brought into view once, when the page first shows.
  const arrived = useRef(openId);
  useEffect(() => {
    if (!arrived.current) return;
    document.getElementById(`supplier-${arrived.current}`)?.scrollIntoView({ block: "start" });
    arrived.current = null;
  }, []);

  // Only one supplier is open at a time. The address keeps ?open= so a refresh or a shared link opens the same one.
  const toggleOpen = (id: string) => {
    const next = openId === id ? null : id;
    setOpenId(next);
    const params = new URLSearchParams(window.location.search);
    if (next) params.set("open", next);
    else params.delete("open");
    const search = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${search ? `?${search}` : ""}`);
  };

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

  const save: SaveFn = async (s, patch, optimistic, ok) => {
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

  // One order email, through the same save the Needs Attention form uses.
  const saveEmail = async (s: SupplierRowData, email: string) => {
    const result = await saveOrderEmails([{ supplierId: s.id, orderEmail: email }]).catch(() => null);
    if (!result?.ok) {
      const message = result && "fieldErrors" in result ? result.fieldErrors[s.id]?.[0] : result && "formError" in result ? result.formError : null;
      toast.error(message ?? "That order email could not be saved. Try again.");
      return false;
    }
    setLocal((l) => ({ ...l, [s.id]: { ...l[s.id], orderEmail: email.toLowerCase() } }));
    toast.success("Order email saved");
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
    <section aria-label="Supplier list" data-guide="suppliers.list" className="rise @container">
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
          className="h-10 rounded-md bg-card pl-9 pr-10 text-sm pointer-coarse:h-11 [&::-webkit-search-cancel-button]:hidden"
        >
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          {query ? (
            <button type="button" aria-label="Clear the search" onClick={() => setQuery("")} className="absolute right-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted pointer-coarse:size-11">
              <X aria-hidden className="size-4" />
            </button>
          ) : null}
        </Autocomplete>
        <div role="group" aria-label="Show suppliers" className="flex max-w-full overflow-x-auto rounded-lg bg-muted p-1 [scrollbar-width:none]">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                "inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-[13px] transition-colors pointer-coarse:h-11 pointer-coarse:px-3.5",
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
              className="inline-flex h-10 items-center rounded-md px-4 text-sm font-medium ring-1 ring-inset ring-foreground/15 hover:ring-foreground/35 pointer-coarse:h-11"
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
                <th scope="col" className={cn(head, "w-44 border-b border-border/70")}>
                  Health
                </th>
                <th scope="col" className={cn(head, "w-[7.5rem] border-b border-border/70 pr-4 text-right")}>
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="block @4xl:table-row-group @max-4xl:[&>tr[data-detail]:not(:last-child)]:border-b @max-4xl:[&>tr[data-detail]]:border-border/70 @4xl:[&>tr:last-child>td]:border-b-0 @4xl:[&>tr:nth-last-child(2)>td]:border-b-0">
              {shown.map((s) => (
                <Row key={s.id} s={s} open={openId === s.id} importing={importing === s.id} onToggle={toggleOpen} onSave={save} onSaveEmail={saveEmail} onImport={(r) => void runImport(r)} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
