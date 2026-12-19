"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDown, ArrowUp, ChevronDown, Plus, Sparkles, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { FormProvider, get, useFieldArray, useForm, useFormContext, useWatch, type Path, type UseFieldArrayReturn } from "react-hook-form";
import { toast } from "sonner";
import { deleteAgreement, redraftAgreement, refreshStudioDetails, saveAgreement } from "@/app/(app)/proposals/actions";
import { applyServerErrors, EmailField, FormError, genericFailure, PhoneField, SelectField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { dangerOutline, Pill, quietButton } from "@/components/ui/panel";
import { formatMoney, moneyInputValue, parseMoney } from "@/lib/pricing/money";
import { applyContentChoice, contentChoices, termChoices } from "@/lib/proposals/choices";
import { placeholderHelp } from "@/lib/proposals/defaults";
import { feeBreakdown } from "@/lib/proposals/fees";
import { contentFromForm, type AgreementForm } from "@/lib/proposals/form";
import { missingForSending, renderAgreement, unknownPlaceholders, placeholderValues } from "@/lib/proposals/render";
import { proposalTypeLabels, proposalTypes, type AgreementContent, type ProposalType, type TypeDefaults } from "@/lib/proposals/types";
import { agreementFormSchema } from "@/lib/validation/proposals";
import { cn } from "@/lib/utils";
import { AgreementView } from "./agreement-view";
import { SendAgreementForm, type DayChoice } from "./send-panel";
import { formatAuPhone } from "@/lib/validation/common";

type Props = {
  agreementId: string;
  initial: AgreementForm;
  base: AgreementContent;
  types: Record<ProposalType, TypeDefaults>;
  suggestedFee: { cents: number; basis: string } | null;
  send: { defaults: { name: string; email: string; days: string }; days: DayChoice[] };
  canDelete: boolean;
};

const typeOptions = proposalTypes.map((t) => ({ value: t, label: proposalTypeLabels[t] }));
const iconButton = "flex size-9 items-center justify-center rounded-lg text-muted-foreground ring-1 ring-inset ring-foreground/10 transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 pointer-coarse:size-11";

// One part of the builder, as a card with a heading.
function Part({ id, title, description, children, action }: { id: string; title: string; description?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <section id={id} aria-label={title} className="scroll-mt-6 rounded-2xl bg-card p-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[1.45rem] leading-tight">{title}</h2>
          {description ? <div className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</div> : null}
        </div>
        {action}
      </div>
      <div className="grid gap-3">{children}</div>
    </section>
  );
}

// A text box for wording, with buttons that start the current line as a bullet or a sub-heading.
function WordingField({ name, label, rows = 5, hint, headings = true }: { name: Path<AgreementForm>; label: string; rows?: number; hint?: string; headings?: boolean }) {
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
          <button type="button" className="rounded-md px-2 py-1 text-xs font-medium text-muted-foreground ring-1 ring-foreground/10 hover:text-foreground pointer-coarse:py-2" onClick={() => mark("- ")} aria-label={`Bullet point in ${label}`}>
            Bullet
          </button>
          {headings ? (
            <button type="button" className="rounded-md px-2 py-1 text-xs font-medium text-muted-foreground ring-1 ring-foreground/10 hover:text-foreground pointer-coarse:py-2" onClick={() => mark("## ")} aria-label={`Sub-heading in ${label}`}>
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
      <div className="min-h-[1.125rem] text-[13px]">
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

function ScopeSections() {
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
            <div className="mt-7 flex gap-1.5">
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

type ClauseArray = UseFieldArrayReturn<AgreementForm, "clauses">;

// The few choices about the standard terms, for this proposal. Each switches particular terms on or off.
function StandardTerms({ clauses }: { clauses: ClauseArray }) {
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

function Clauses({ clauses }: { clauses: ClauseArray }) {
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
            clauses.append({ key: `custom_${Date.now()}`, heading: "", body: "", enabled: true });
          }}
        >
          <Plus aria-hidden className="size-4" />
          Add a Term
        </Button>
      </div>
    </>
  );
}

function FeeSummary({ base }: { base: AgreementContent }) {
  const { control } = useFormContext<AgreementForm>();
  const [fee, deposit] = useWatch({ control, name: ["feeExGst", "depositPercent"] });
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

function Preview({ base, onlyChecks }: { base: AgreementContent; onlyChecks?: boolean }) {
  const { control } = useFormContext<AgreementForm>();
  const values = useWatch({ control }) as AgreementForm;
  const deferred = useDeferredValue(values);
  const { doc, missing, unknown } = useMemo(() => {
    // Rows being added or moved can be missing for a moment, so the preview never trips over them.
    const safe: AgreementForm = {
      ...deferred,
      client: { ...base.client, ...(deferred.client ?? {}) },
      scope: (deferred.scope ?? []).filter(Boolean).map((s) => ({ heading: s.heading ?? "", body: s.body ?? "" })),
      clauses: (deferred.clauses ?? []).filter(Boolean).map((c) => ({ key: c.key ?? "", heading: c.heading ?? "", body: c.body ?? "", enabled: c.enabled ?? true })),
    };
    const content = contentFromForm(safe, base);
    const known = placeholderValues(content, safe.type);
    const texts = [content.projectText, content.feeText, content.scopeIntro, content.deliverables, content.budget.text, ...content.scope.map((s) => s.body), ...content.clauses.filter((c) => c.enabled).map((c) => c.body)];
    return { doc: renderAgreement(content, safe.type), missing: missingForSending(content), unknown: [...new Set(texts.flatMap((t) => unknownPlaceholders(t, known)))] };
  }, [deferred, base]);
  const checks = missing.length || unknown.length ? (
    <div role="status" className="rounded-xl bg-ochre/10 px-4 py-3 text-sm leading-relaxed ring-1 ring-ochre/25">
      {missing.length ? <p>Before sending, fill in {missing.join(", ")}.</p> : null}
      {unknown.length ? <p>Unknown placeholders: {unknown.map((u) => `{${u}}`).join(", ")}. Check the spelling.</p> : null}
    </div>
  ) : (
    <p role="status" className="rounded-xl bg-[var(--success)]/[0.08] px-4 py-3 text-sm ring-1 ring-[var(--success)]/25">
      Everything needed is filled in. Save, then send it for signature.
    </p>
  );
  if (onlyChecks) return checks;
  return (
    <div className="grid gap-4">
      {checks}
      <div className="rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-8">
        <AgreementView document={doc} />
      </div>
    </div>
  );
}

export function AgreementBuilder({ agreementId, initial, base, types, suggestedFee, send, canDelete }: Props) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  const [busy, setBusy] = useState<"redraft" | "studio" | "delete" | null>(null);
  const [redraftNotes, setRedraftNotes] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const form = useForm<AgreementForm>({ resolver: zodResolver(agreementFormSchema), mode: "onTouched", defaultValues: { ...initial, client: { ...initial.client, phone: formatAuPhone(initial.client.phone) } } });
  // One list of terms, shared by the quick choices and the full list, so both always agree.
  const clauseArray = useFieldArray({ control: form.control, name: "clauses" });
  const [customise, setCustomise] = useState(false);
  const { isDirty, isSubmitting } = form.formState;
  const type = useWatch({ control: form.control, name: "type" });

  const save = form.handleSubmit(
    async (values) => {
      setFormError(null);
      const result = await saveAgreement(agreementId, values).catch(() => null);
      if (!result) return setFormError(genericFailure);
      if (!result.ok) {
        if ("fieldErrors" in result) applyServerErrors<AgreementForm>(form.setError, result.fieldErrors);
        return setFormError("formError" in result ? result.formError : "Some parts need fixing. Check the fields marked in red.");
      }
      form.reset(form.getValues());
      toast.success("Proposal saved");
      router.refresh();
    },
    () => setFormError("Some parts need fixing. Check the fields marked in red."),
  );

  const applyStandardScope = () => {
    const t = types[type];
    form.setValue("serviceName", t.serviceName, { shouldDirty: true });
    form.setValue("scopeIntro", t.scopeIntro, { shouldDirty: true });
    form.setValue("scope", t.scope.map((s) => ({ ...s })), { shouldDirty: true });
    form.setValue("deliverables", t.deliverables, { shouldDirty: true });
    form.setValue("budgetLabel", t.budgetLabel, { shouldDirty: true });
    form.setValue("budgetText", t.budgetText, { shouldDirty: true });
    toast.success(`Standard ${proposalTypeLabels[type]} wording added. Save to keep it.`);
  };

  const server = async (what: "redraft" | "studio") => {
    setBusy(what);
    setFormError(null);
    const result = await (what === "redraft" ? redraftAgreement(agreementId, { notes: redraftNotes }) : refreshStudioDetails(agreementId)).catch(() => null);
    setBusy(null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return setFormError("formError" in result ? result.formError : genericFailure);
    toast.success(what === "redraft" ? "Redrafted by AI. Read it through." : "Studio details updated from Proposal Settings");
    router.refresh();
  };

  return (
    <FormProvider {...form}>
      <div className="mb-4 flex rounded-full bg-card p-1 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] 2xl:hidden" role="tablist" aria-label="Builder view">
        {(["edit", "preview"] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn("h-10 flex-1 rounded-full text-sm font-medium pointer-coarse:h-11", tab === t ? "bg-foreground text-background" : "text-foreground/70")}>
            {t === "edit" ? "Edit" : "Preview"}
          </button>
        ))}
      </div>
      <div className="grid items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <form onSubmit={save} noValidate aria-label="Edit proposal" className={cn("grid gap-5", tab === "preview" && "max-2xl:hidden")}>
          <Part
            id="type"
            title="Type and Title"
            action={
              <button type="button" className={quietButton} onClick={applyStandardScope}>
                Use the Standard {proposalTypeLabels[type]} Wording
              </button>
            }
          >
            <div className="grid gap-x-4 sm:grid-cols-2">
              <SelectField<AgreementForm> name="type" label="Proposal Type" placeholder="Choose" options={typeOptions} />
              <TextField<AgreementForm> name="title" label="Title" maxLength={160} autoComplete="off" />
            </div>
          </Part>

          <Part id="client" title="Client" description="Who the agreement is with. Your studio's details come from Proposal Settings.">
            <div className="grid gap-x-4 sm:grid-cols-2">
              <TextField<AgreementForm> name="client.name" label="Client Name" maxLength={160} autoComplete="off" />
              <TextField<AgreementForm> name="client.attention" label="Attention" maxLength={160} autoComplete="off" hint="Optional. The person to address" />
              <EmailField<AgreementForm> name="client.email" label="Client Email" />
              <PhoneField<AgreementForm> name="client.phone" label="Client Phone" />
              <div className="sm:col-span-2">
                <TextField<AgreementForm> name="siteAddress" label="Site Address" maxLength={300} autoComplete="off" />
              </div>
              <div className="sm:col-span-2">
                <TextField<AgreementForm> name="rooms" label="Rooms" maxLength={1500} autoComplete="off" hint="Separate rooms with commas. Fills {roomList}" />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-background/60 px-4 py-3 text-sm ring-1 ring-foreground/[0.06]">
              <span className="min-w-0 text-muted-foreground">
                Designer: <span className="text-foreground">{base.studio.legalName || "Not set yet"}</span>
                {base.studio.address ? `, ${base.studio.address}` : ""}
              </span>
              <button type="button" className="min-h-11 text-sm underline underline-offset-4" disabled={busy !== null || isDirty} onClick={() => server("studio")}>
                {busy === "studio" ? "Updating" : "Refresh From Proposal Settings"}
              </button>
            </div>
          </Part>

          <Part
            id="project"
            title="Project"
            description={
              <details>
                <summary className="cursor-pointer underline underline-offset-4">Placeholders you can use</summary>
                <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                  {placeholderHelp.map((p) => (
                    <li key={p.key}>
                      <span className="font-medium text-foreground">{`{${p.key}}`}</span> {p.meaning}
                    </li>
                  ))}
                </ul>
              </details>
            }
          >
            <TextField<AgreementForm> name="serviceName" label="Services Described As" maxLength={200} autoComplete="off" hint="Fills {serviceName}, such as interior design and property styling" />
            <WordingField name="projectText" label="Project Paragraph" rows={7} hint="The parties and the project. Placeholders are filled in from the details above" />
          </Part>

          <Part id="fee" title="Design Fee" description={suggestedFee ? <>Suggested {formatMoney(suggestedFee.cents)}. {suggestedFee.basis}</> : "GST is worked out from your finance settings."}>
            <div className="grid gap-x-4 sm:grid-cols-3">
              <TextField<AgreementForm> name="feeExGst" label="Design Fee Before GST (AUD)" inputMode="decimal" autoComplete="off" />
              <TextField<AgreementForm> name="depositPercent" label="Deposit on Signing (%)" inputMode="decimal" autoComplete="off" />
              <TextField<AgreementForm> name="balanceBusinessDays" label="Balance Due, Business Days Before Start" inputMode="numeric" autoComplete="off" />
            </div>
            {suggestedFee ? (
              <div>
                <button type="button" className={quietButton} onClick={() => form.setValue("feeExGst", moneyInputValue(suggestedFee.cents), { shouldDirty: true, shouldValidate: true })}>
                  Use the Suggested Fee
                </button>
              </div>
            ) : null}
            <FeeSummary base={base} />
            <WordingField name="feeText" label="Payment Terms" rows={5} headings={false} />
            <label className="flex min-h-11 items-start gap-3 rounded-xl bg-background/60 p-4 text-sm ring-1 ring-foreground/[0.06]">
              <input type="checkbox" className="mt-0.5 size-4 accent-[var(--foreground)]" {...form.register("depositInvoice")} />
              <span>
                <span className="font-medium">Raise the deposit invoice when signed.</span> <span className="text-muted-foreground">A draft invoice for the deposit is added to the project for you to check and send.</span>
              </span>
            </label>
          </Part>

          <Part id="scope" title="Scope of Services">
            <WordingField name="scopeIntro" label="Introduction" rows={4} />
            <ScopeSections />
          </Part>

          <Part id="deliverables" title="Deliverables and Budget">
            <WordingField name="deliverables" label="Deliverables" rows={5} />
            <div className="grid gap-x-4 sm:grid-cols-2">
              <TextField<AgreementForm> name="budgetLabel" label="Budget Heading" maxLength={60} autoComplete="off" />
              <TextField<AgreementForm> name="budgetAmount" label="Budget Including GST (AUD)" inputMode="decimal" autoComplete="off" hint="Fills {budget}" />
            </div>
            <WordingField name="budgetText" label="Budget Wording" rows={3} headings={false} hint="Leave empty to leave the budget out" />
          </Part>

          <Part id="terms" title="Standard Terms Included" description="Your studio's standard terms are in this proposal, with the wording from Proposal Settings. These choices apply to this proposal only.">
            <StandardTerms clauses={clauseArray} />
            <details className="group rounded-xl ring-1 ring-foreground/[0.08]" open={customise} onToggle={(e) => setCustomise((e.target as HTMLDetailsElement).open)}>
              <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium underline-offset-4 hover:underline">See or Customise the Terms for This Proposal</summary>
              <div className="grid gap-3 border-t border-border/70 p-4">
                <p className="text-sm text-muted-foreground">The numbers used in the terms, and every term on its own.</p>
                <div className="grid gap-x-4 sm:grid-cols-2">
                  <TextField<AgreementForm> name="hourlyRate" label="Hourly Rate for Extra Work (AUD)" inputMode="decimal" autoComplete="off" hint="Before GST" />
                  <TextField<AgreementForm> name="revisionRounds" label="Design Revisions Included" inputMode="numeric" autoComplete="off" />
                  <TextField<AgreementForm> name="paymentDays" label="Days to Pay an Invoice" inputMode="numeric" autoComplete="off" />
                  <TextField<AgreementForm> name="interestRate" label="Late Payment Interest (% a Year)" inputMode="decimal" autoComplete="off" />
                  <TextField<AgreementForm> name="noticeDays" label="Notice Period (Days)" inputMode="numeric" autoComplete="off" />
                  <TextField<AgreementForm> name="damageReportDays" label="Business Days to Report Damage" inputMode="numeric" autoComplete="off" />
                  <TextField<AgreementForm> name="storageDays" label="Days of Free Storage" inputMode="numeric" autoComplete="off" />
                </div>
                {customise ? <Clauses clauses={clauseArray} /> : null}
              </div>
            </details>
          </Part>

          <Part id="redraft" title="Redraft With AI" description="AI rewrites the project summary, scope and deliverables from the lead's notes and these extra notes. Everything else stays.">
            <Textarea value={redraftNotes} onChange={(e) => setRedraftNotes(e.target.value)} rows={3} aria-label="Notes for the redraft" placeholder="Optional, such as: include the outdoor area and window furnishings" className="bg-card" maxLength={4000} />
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="outline" disabled={busy !== null || isDirty} onClick={() => server("redraft")}>
                <Sparkles aria-hidden className="size-4" />
                {busy === "redraft" ? "Redrafting" : "Redraft the Scope"}
              </Button>
              {isDirty ? <p className="text-sm text-muted-foreground">Save your changes first.</p> : null}
            </div>
          </Part>

          <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl bg-card/95 px-5 py-4 shadow-[var(--shadow-lift)] ring-1 ring-foreground/10 backdrop-blur">
            <Button type="submit" size="lg" disabled={isSubmitting || !isDirty}>
              {isSubmitting ? "Saving" : "Save Proposal"}
            </Button>
            {isDirty ? <Pill tone="ochre">Unsaved Changes</Pill> : <span className="text-sm text-muted-foreground">All changes saved</span>}
            <FormError message={formError} />
          </div>
        </form>

        <div className={cn("grid gap-5 2xl:sticky 2xl:top-6 2xl:max-h-[calc(100dvh-3rem)] 2xl:overflow-y-auto 2xl:pb-2", tab === "edit" && "max-2xl:hidden")}>
          <p className="eyebrow">Live Preview</p>
          <Preview base={base} />
        </div>
      </div>

      <section id="send" aria-label="Send for signature" className="mt-8 rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-8">
        <h2 className="text-[1.75rem] leading-tight">Send for Signature</h2>
        <p className="mb-5 mt-1.5 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
          The client gets an email with a private link. They read the agreement on any device, accept the terms and sign with their name, no account needed. When they sign, the client, project, rooms and deposit invoice are set up for you, and they are invited to the client portal.
        </p>
        <div className="mb-5">
          <Preview base={base} onlyChecks />
        </div>
        <SendAgreementForm agreementId={agreementId} defaults={send.defaults} days={send.days} disabledReason={isDirty ? "Save your changes before sending." : null} />
      </section>

      {canDelete ? (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {confirmDelete ? (
            <>
              <p className="text-sm">This draft will be deleted. This cannot be undone.</p>
              <Button
                type="button"
                variant="destructive"
                disabled={busy !== null}
                onClick={async () => {
                  setBusy("delete");
                  const result = await deleteAgreement(agreementId).catch(() => null);
                  setBusy(null);
                  if (!result?.ok) return setFormError(result && "formError" in result ? result.formError : genericFailure);
                  toast.success("Draft deleted");
                  router.push(result.leadId ? `/leads/${result.leadId}` : result.projectId ? `/projects/${result.projectId}/proposal` : "/leads");
                }}
              >
                {busy === "delete" ? "Deleting" : "Confirm Delete"}
              </Button>
              <button type="button" className="min-h-11 px-2 text-sm underline underline-offset-4" onClick={() => setConfirmDelete(false)}>
                Keep It
              </button>
            </>
          ) : (
            <>
              <button type="button" className={dangerOutline} onClick={() => setConfirmDelete(true)}>
                Delete This Draft
              </button>
              <p className="text-sm text-muted-foreground">Only a draft that has never been sent can be deleted.</p>
            </>
          )}
        </div>
      ) : null}
    </FormProvider>
  );
}
