"use client";

import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { get, useFieldArray, useFormContext, useWatch, type Path, type UseFieldArrayReturn } from "react-hook-form";
import { TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { formatMoney, parseMoney } from "@/lib/pricing/money";
import { applyContentChoice, contentChoices, termChoices } from "@/lib/proposals/choices";
import { placeholderHelp } from "@/lib/proposals/defaults";
import { feeBreakdown } from "@/lib/proposals/fees";
import type { AgreementForm } from "@/lib/proposals/form";
import type { AgreementContent } from "@/lib/proposals/types";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

// The pieces of the proposal builder: wording boxes, scope sections, the terms and the fee summary. The New Lead
// and Proposal workspace (proposal-workspace.tsx) lays them out in its steps. Each reads the proposal's form
// from the surrounding FormProvider.

const iconButton =
  "flex size-9 items-center justify-center rounded-md text-muted-foreground ring-1 ring-inset ring-foreground/10 transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 pointer-coarse:size-11";

// A text box for wording, with buttons that start the current line as a bullet or a sub-heading.
export function WordingField({ name, label, rows = 5, hint, headings = true }: { name: Path<AgreementForm>; label: string; rows?: number; hint?: string; headings?: boolean }) {
  const { register, setValue, formState } = useFormContext<AgreementForm>();
  const id = useId();
  const box = useRef<HTMLTextAreaElement | null>(null);
  const { ref, ...field } = register(name);
  const error = (get(formState.errors, name) as { message?: string } | undefined)?.message;

  const mark = (prefix: string) => {
    const el = box.current;
    if (!el) return;
    const value = el.value;
    const at = el.selectionStart ?? value.length;
    const lineStart = value.lastIndexOf("\n", at - 1) + 1;
    const has = value.startsWith(prefix, lineStart);
    const next = has ? value.slice(0, lineStart) + value.slice(lineStart + prefix.length) : value.slice(0, lineStart) + prefix + value.slice(lineStart);
    setValue(name, next as never, { shouldDirty: true });
    requestAnimationFrame(() => {
      el.focus();
      const pos = Math.max(lineStart, at + (has ? -prefix.length : prefix.length));
      el.setSelectionRange(pos, pos);
    });
  };

  return (
    <div className="grid gap-1">
      <div className="flex min-h-6 flex-wrap items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        <span className="flex items-center gap-1.5">
          <button
            type="button"
            className="rounded-md px-2 py-1 text-xs font-medium text-muted-foreground ring-1 ring-foreground/10 hover:text-foreground pointer-coarse:py-2"
            onClick={() => mark("- ")}
            aria-label={`Bullet point in ${label}`}
          >
            Bullet
          </button>
          {headings ? (
            <button
              type="button"
              className="rounded-md px-2 py-1 text-xs font-medium text-muted-foreground ring-1 ring-foreground/10 hover:text-foreground pointer-coarse:py-2"
              onClick={() => mark("## ")}
              aria-label={`Sub-heading in ${label}`}
            >
              Sub-heading
            </button>
          ) : null}
        </span>
      </div>
      <Textarea
        id={id}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className="bg-card leading-relaxed"
        {...field}
        ref={(el) => {
          ref(el);
          box.current = el;
        }}
      />
      <div className="min-h-3 text-[13px] leading-4">
        {error ? (
          <p id={`${id}-error`} role="alert" className="font-medium text-destructive">
            {error}
          </p>
        ) : hint ? (
          <p id={`${id}-hint`} className="text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function ScopeSections() {
  const { control } = useFormContext<AgreementForm>();
  const sections = useFieldArray({ control, name: "scope" });
  return (
    <>
      {sections.fields.map((field, i) => (
        <div key={field.id} className="grid gap-2 rounded-xl bg-background/60 p-4 ring-1 ring-foreground/[0.06]">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <TextField<AgreementForm> name={`scope.${i}.heading`} label={`Section ${i + 1} Heading`} maxLength={120} autoComplete="off" />
            </div>
            <div className="mt-6 flex gap-1.5">
              <button type="button" className={iconButton} disabled={i === 0} onClick={() => sections.move(i, i - 1)} aria-label={`Move section ${i + 1} up`}>
                <ArrowUp aria-hidden className="size-4" />
              </button>
              <button type="button" className={iconButton} disabled={i === sections.fields.length - 1} onClick={() => sections.move(i, i + 1)} aria-label={`Move section ${i + 1} down`}>
                <ArrowDown aria-hidden className="size-4" />
              </button>
              <button type="button" className={iconButton} onClick={() => sections.remove(i)} aria-label={`Remove section ${i + 1}`}>
                <Trash2 aria-hidden className="size-4" />
              </button>
            </div>
          </div>
          <WordingField name={`scope.${i}.body`} label={`Section ${i + 1} Text`} rows={6} hint="Start a line with a dash for a bullet" />
        </div>
      ))}
      <div>
        <Button type="button" variant="outline" disabled={sections.fields.length >= 12} onClick={() => sections.append({ heading: "", body: "" })}>
          <Plus aria-hidden className="size-4" />
          Add a Scope Section
        </Button>
      </div>
    </>
  );
}

export type ClauseArray = UseFieldArrayReturn<AgreementForm, "clauses">;

// The few choices about the standard terms, for this proposal. Each switches particular terms on or off.
export function StandardTerms({ clauses }: { clauses: ClauseArray }) {
  const { control, getValues } = useFormContext<AgreementForm>();
  const values = useWatch({ control, name: "clauses" });
  const answers = contentChoices((values ?? []).filter(Boolean) as AgreementForm["clauses"]);
  return (
    <ul aria-label="Choices about the terms" className="divide-y divide-border/70 overflow-hidden rounded-xl bg-background/60 ring-1 ring-foreground/[0.06]">
      {termChoices.map((c) => (
        <li key={c.key}>
          <label className="flex min-h-11 cursor-pointer items-start justify-between gap-4 px-4 py-3">
            <span>
              <span className="block text-sm font-medium">{c.question}</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{c.hint}</span>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={answers[c.key]}
              onChange={(e) => clauses.replace(applyContentChoice(getValues("clauses"), c.key, e.target.checked))}
              className="relative mt-0.5 h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-foreground/15 transition-colors before:absolute before:left-0.5 before:top-0.5 before:size-5 before:rounded-full before:bg-white before:shadow before:transition-transform checked:bg-[var(--success)] checked:before:translate-x-5 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </label>
        </li>
      ))}
    </ul>
  );
}

export function Clauses({ clauses }: { clauses: ClauseArray }) {
  const { control, register } = useFormContext<AgreementForm>();
  const values = useWatch({ control, name: "clauses" });
  const [open, setOpen] = useState<string | null>(null);
  const on = (values ?? []).filter((c) => c?.enabled).length;
  return (
    <>
      <p className="text-sm text-muted-foreground">
        {on} of {clauses.fields.length} terms included. Untick a term to leave it out of this proposal, or open it to change the wording for this client.
      </p>
      <ul aria-label="Terms" className="divide-y divide-border/70 overflow-hidden rounded-xl bg-background/60 ring-1 ring-foreground/[0.06]">
        {clauses.fields.map((field, i) => {
          const heading = values?.[i]?.heading || "Untitled Term";
          const enabled = values?.[i]?.enabled ?? true;
          const number = enabled ? (values ?? []).slice(0, i + 1).filter((c) => c?.enabled && c.heading?.trim() && c.body?.trim()).length : null;
          const expanded = open === field.id;
          return (
            <li key={field.id} className="px-3 py-2 sm:px-4">
              <div className="flex items-center gap-2">
                <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input type="checkbox" className="size-4 shrink-0 accent-[var(--foreground)]" {...register(`clauses.${i}.enabled`)} aria-label={`Include ${heading}`} />
                  <span className={cn("truncate text-sm font-medium", !enabled && "text-muted-foreground line-through decoration-foreground/30")}>
                    {number ? `${number}. ` : ""}
                    {heading}
                  </span>
                </label>
                <button type="button" className={iconButton} disabled={i === 0} onClick={() => clauses.move(i, i - 1)} aria-label={`Move ${heading} up`}>
                  <ArrowUp aria-hidden className="size-4" />
                </button>
                <button type="button" className={iconButton} disabled={i === clauses.fields.length - 1} onClick={() => clauses.move(i, i + 1)} aria-label={`Move ${heading} down`}>
                  <ArrowDown aria-hidden className="size-4" />
                </button>
                <button type="button" className={iconButton} onClick={() => setOpen(expanded ? null : field.id)} aria-expanded={expanded} aria-label={`${expanded ? "Close" : "Edit"} ${heading}`}>
                  <ChevronDown aria-hidden className={cn("size-4 transition-transform", expanded && "rotate-180")} />
                </button>
              </div>
              {expanded ? (
                <div className="grid gap-2 pb-3 pt-2">
                  <TextField<AgreementForm> name={`clauses.${i}.heading`} label="Term Heading" maxLength={120} autoComplete="off" />
                  <WordingField name={`clauses.${i}.body`} label="Term Wording" rows={7} headings={false} />
                  <div>
                    <button
                      type="button"
                      className="min-h-11 text-sm underline underline-offset-4"
                      onClick={() => {
                        clauses.remove(i);
                        setOpen(null);
                      }}
                    >
                      Remove This Term
                    </button>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      <div>
        <Button
          type="button"
          variant="outline"
          disabled={clauses.fields.length >= 60}
          onClick={() => {
            clauses.append({
              key: `custom_${Date.now()}`,
              heading: "",
              body: "",
              enabled: true,
            });
          }}
        >
          <Plus aria-hidden className="size-4" />
          Add a Term
        </Button>
      </div>
    </>
  );
}

export function FeeSummary({ base }: { base: AgreementContent }) {
  const { control } = useFormContext<AgreementForm>();
  const [fee, deposit] = useWatch({
    control,
    name: ["feeExGst", "depositPercent"],
  });
  const cents = parseMoney(fee) ?? 0;
  const bps = /^\d{1,3}(\.\d{1,2})?$/.test(deposit) ? Math.round(Number(deposit) * 100) : base.fee.depositBps;
  const b = feeBreakdown(cents, base.fee.gstRegistered, bps);
  const rows: [string, string][] = base.fee.gstRegistered
    ? [
        ["Before GST", formatMoney(b.exGstCents)],
        ["GST at 10%", formatMoney(b.gstCents)],
        ["Including GST", formatMoney(b.incGstCents)],
        ["Deposit on Signing", formatMoney(b.depositCents)],
      ]
    : [
        ["Design Fee", formatMoney(b.exGstCents)],
        ["GST", "Not registered"],
        ["Deposit on Signing", formatMoney(b.depositCents)],
        ["Balance", formatMoney(b.balanceCents)],
      ];
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-border/70 ring-1 ring-border/70 sm:grid-cols-4">
      {rows.map(([label, value]) => (
        <div key={label} className="bg-background/60 px-3 py-2.5">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-0.5 text-[15px] font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// One folded group of wording under the scope. Closed until the designer opens it, so the step stays short. It
// opens by itself when one of its fields has a problem, so the message is never hidden.
function Fold({ title, hint, fields, children }: { title: string; hint: string; fields: string[]; children: ReactNode }) {
  const { formState } = useFormContext<AgreementForm>();
  const hasError = fields.some((f) => get(formState.errors, f));
  const [open, setOpen] = useState(false);
  return (
    <details className="group rounded-xl bg-background/60 ring-1 ring-foreground/[0.07]" open={open || hasError} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-sm font-medium">{title}</span>
          <span className="block text-[13px] text-muted-foreground">{hint}</span>
        </span>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid gap-3 border-t border-border/70 p-4">{children}</div>
    </details>
  );
}

// Everything in the proposal past the fee and the scope: the title and opening paragraph, payment wording,
// deliverables and budget wording, and the terms. Each part is folded away until it is needed.
export function MoreWording({ clauses }: { clauses: ClauseArray }) {
  const { register } = useFormContext<AgreementForm>();
  const [customise, setCustomise] = useState(false);
  return (
    <div className="grid gap-2.5">
      <Fold title="Title and Opening Paragraph" hint="The agreement's title and who it is between" fields={["title", "serviceName", "projectText"]}>
        <TextField<AgreementForm> name="title" label="Title" maxLength={160} autoComplete="off" />
        <TextField<AgreementForm> name="serviceName" label="Services Described As" maxLength={200} autoComplete="off" hint="Fills {serviceName}, such as interior design and property styling" />
        <WordingField name="projectText" label="Project Paragraph" rows={6} hint="Placeholders are filled in from the client and project details" />
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer underline underline-offset-4">Placeholders You Can Use</summary>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
            {placeholderHelp.map((p) => (
              <li key={p.key}>
                <span className="font-medium text-foreground">{`{${p.key}}`}</span> {p.meaning}
              </li>
            ))}
          </ul>
        </details>
      </Fold>
      <Fold title="Payment Terms" hint="How the fee is paid, and the deposit invoice" fields={["feeText"]}>
        <WordingField name="feeText" label="Payment Terms" rows={5} headings={false} />
        <label className="flex min-h-11 items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--foreground)]" {...register("depositInvoice")} />
          <span>
            <span className="font-medium">Raise the deposit invoice when signed.</span> <span className="text-muted-foreground">A draft invoice for the deposit is added to the project for you to check and send.</span>
          </span>
        </label>
      </Fold>
      <Fold title="Deliverables and Budget Wording" hint="What the client receives, and how the budget is described" fields={["deliverables", "budgetLabel", "budgetText"]}>
        <WordingField name="deliverables" label="Deliverables" rows={5} />
        <TextField<AgreementForm> name="budgetLabel" label="Budget Heading" maxLength={60} autoComplete="off" />
        <WordingField name="budgetText" label="Budget Wording" rows={3} headings={false} hint="Leave empty to leave the budget out" />
      </Fold>
      <Fold
        title="Terms and Conditions"
        hint="Your standard terms, with choices for this proposal"
        fields={["hourlyRate", "revisionRounds", "paymentDays", "interestRate", "noticeDays", "damageReportDays", "storageDays", "clauses"]}
      >
        <StandardTerms clauses={clauses} />
        <details className="rounded-xl ring-1 ring-foreground/[0.08]" open={customise} onToggle={(e) => setCustomise((e.target as HTMLDetailsElement).open)}>
          <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium underline-offset-4 hover:underline">See or Customise the Terms for This Proposal</summary>
          <div className="grid gap-3 border-t border-border/70 p-4">
            <div className="grid gap-x-4 sm:grid-cols-2">
              <TextField<AgreementForm> name="hourlyRate" label="Hourly Rate for Extra Work (AUD)" inputMode="decimal" autoComplete="off" hint="Before GST" />
              <TextField<AgreementForm> name="revisionRounds" label="Design Revisions Included" inputMode="numeric" autoComplete="off" />
              <TextField<AgreementForm> name="paymentDays" label="Days to Pay an Invoice" inputMode="numeric" autoComplete="off" />
              <TextField<AgreementForm> name="interestRate" label="Late Payment Interest (% a Year)" inputMode="decimal" autoComplete="off" />
              <TextField<AgreementForm> name="noticeDays" label="Notice Period (Days)" inputMode="numeric" autoComplete="off" />
              <TextField<AgreementForm> name="damageReportDays" label="Business Days to Report Damage" inputMode="numeric" autoComplete="off" />
              <TextField<AgreementForm> name="storageDays" label="Days of Free Storage" inputMode="numeric" autoComplete="off" />
            </div>
            {customise ? <Clauses clauses={clauses} /> : null}
          </div>
        </details>
      </Fold>
    </div>
  );
}
