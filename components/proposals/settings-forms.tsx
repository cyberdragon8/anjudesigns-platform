"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDown, ArrowUp, ChevronDown, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { FormProvider, useFieldArray, useForm, useFormContext, useWatch, type FieldValues, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import { restoreStandardWording, saveClauseLibrary, saveFeeDefaults, saveStudioDetails, saveWording } from "@/app/(app)/settings/proposals/actions";
import { applyServerErrors, FormError, genericFailure, SelectField, TextAreaField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { proposalTypeLabels, proposalTypes, type ProposalType } from "@/lib/proposals/types";
import { cn } from "@/lib/utils";
import {
  clauseLibrarySchema,
  feeDefaultsSchema,
  studioDetailsSchema,
  wordingSchema,
  type ClauseLibraryInput,
  type FeeDefaultsInput,
  type StudioDetailsInput,
  type WordingInput,
} from "@/lib/validation/proposals";

type Result = { ok: true } | { ok: false; fieldErrors: Record<string, string[] | undefined> } | { ok: false; formError: string };
const iconButton = "flex size-9 items-center justify-center rounded-lg text-muted-foreground ring-1 ring-inset ring-foreground/10 transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 pointer-coarse:size-11";

// Shared save behaviour: server errors land on their fields, success says so and refreshes.
function useSave<T extends FieldValues>(form: UseFormReturn<T>, action: (values: T) => Promise<Result>, done: string) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const submit = form.handleSubmit(
    async (values) => {
      setFormError(null);
      const result = await action(values).catch(() => null);
      if (!result) return setFormError(genericFailure);
      if (!result.ok) {
        if ("fieldErrors" in result) applyServerErrors<T>(form.setError, result.fieldErrors);
        return setFormError("formError" in result ? result.formError : "Some fields need fixing. Check the ones marked in red.");
      }
      form.reset(values);
      toast.success(done);
      router.refresh();
    },
    () => setFormError("Some fields need fixing. Check the ones marked in red."),
  );
  return { submit, formError };
}

function SaveRow({ label, busy, dirty, error }: { label: string; busy: boolean; dirty: boolean; error: string | null }) {
  return (
    <div className="grid gap-3 border-t border-border/70 pt-5">
      <FormError message={error} />
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={busy || !dirty}>
          {busy ? "Saving" : label}
        </Button>
        {dirty ? <p className="text-sm text-muted-foreground">You have unsaved changes.</p> : null}
      </div>
    </div>
  );
}

export function StudioDetailsForm({ initial }: { initial: StudioDetailsInput }) {
  const form = useForm<StudioDetailsInput>({ resolver: zodResolver(studioDetailsSchema), mode: "onTouched", defaultValues: initial });
  const { submit, formError } = useSave(form, saveStudioDetails, "Studio details saved");
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label="Studio details" className="grid gap-4">
        <div className="grid gap-x-5 sm:grid-cols-2">
          <TextField<StudioDetailsInput> name="legalName" label="Legal Name" maxLength={200} autoComplete="off" hint="As it should appear on agreements, such as your company name" />
          <TextField<StudioDetailsInput> name="abn" label="ABN" inputMode="numeric" autoComplete="off" hint="Optional" />
          <div className="sm:col-span-2">
            <TextField<StudioDetailsInput> name="address" label="Studio Address" maxLength={300} autoComplete="off" />
          </div>
          <TextField<StudioDetailsInput> name="phone" label="Phone" type="tel" autoComplete="off" />
          <TextField<StudioDetailsInput> name="email" label="Email" type="email" inputMode="email" autoComplete="off" />
          <div className="sm:col-span-2">
            <TextField<StudioDetailsInput> name="website" label="Website" autoComplete="off" hint="Shown at the foot of every page of the PDF" />
          </div>
          <TextAreaField<StudioDetailsInput> name="contactLines" label="Contact Lines" rows={3} hint="One a line, such as each designer's name, mobile and email" />
          <TextAreaField<StudioDetailsInput> name="signatories" label="Who Signs for the Studio" rows={3} hint="One name a line" />
        </div>
        <SaveRow label="Save Studio Details" busy={form.formState.isSubmitting} dirty={form.formState.isDirty} error={formError} />
      </form>
    </FormProvider>
  );
}

export function FeeDefaultsForm({ initial, depositText, gstText }: { initial: FeeDefaultsInput; depositText: string; gstText: string }) {
  const form = useForm<FeeDefaultsInput>({ resolver: zodResolver(feeDefaultsSchema), mode: "onTouched", defaultValues: initial });
  const { submit, formError } = useSave(form, saveFeeDefaults, "Fees and defaults saved");
  const method = useWatch({ control: form.control, name: "feeMethod" });
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label="Fees and defaults" className="grid gap-4">
        <div className="grid gap-x-5 sm:grid-cols-3">
          <TextField<FeeDefaultsInput> name="hourlyRate" label="Hourly Rate (AUD)" inputMode="decimal" autoComplete="off" hint="Before GST, for extra work" />
          <TextField<FeeDefaultsInput> name="revisionRounds" label="Rounds of Revisions" inputMode="numeric" autoComplete="off" />
          <TextField<FeeDefaultsInput> name="expiryDays" label="Days to Sign" inputMode="numeric" autoComplete="off" hint="How long a signing link lasts" />
        </div>
        <div className="rounded-xl bg-background/60 p-4 ring-1 ring-foreground/[0.06] sm:p-5">
          <p className="mb-1 font-medium">Suggested Design Fee</p>
          <p className="mb-4 text-sm text-muted-foreground">A starting point for each new proposal. The designer can always change it.</p>
          <div className="grid gap-x-5 sm:grid-cols-2">
            <SelectField<FeeDefaultsInput>
              name="feeMethod"
              label="Work It Out From"
              placeholder="Choose"
              options={[
                { value: "per_room", label: "A Fee per Room" },
                { value: "percent_of_budget", label: "A Share of the Client's Budget" },
              ]}
            />
            <TextField<FeeDefaultsInput> name="minimum" label="Minimum Fee (AUD)" inputMode="decimal" autoComplete="off" hint="Before GST" />
          </div>
          <div className={cn("grid gap-x-5 sm:grid-cols-3", method === "percent_of_budget" && "opacity-80")}>
            <TextField<FeeDefaultsInput> name="perRoomFurniture" label="Per Room, Furniture and Styling" inputMode="decimal" autoComplete="off" />
            <TextField<FeeDefaultsInput> name="perRoomInteriors" label="Per Room, Interiors and Finishes" inputMode="decimal" autoComplete="off" />
            <TextField<FeeDefaultsInput> name="perRoomFull" label="Per Room, Full Interior Design" inputMode="decimal" autoComplete="off" />
          </div>
          <div className="max-w-xs">
            <TextField<FeeDefaultsInput> name="percent" label="Share of Budget (%)" inputMode="decimal" autoComplete="off" hint={method === "percent_of_budget" ? "Per room is used when there is no budget" : "Used when you choose a share of the budget"} />
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {gstText} The deposit on signing starts at {depositText}, from your finance settings.
        </p>
        <SaveRow label="Save Fees and Defaults" busy={form.formState.isSubmitting} dirty={form.formState.isDirty} error={formError} />
      </form>
    </FormProvider>
  );
}

function TypeScope({ type }: { type: ProposalType }) {
  const { control } = useFormContext<WordingInput>();
  const sections = useFieldArray({ control, name: `types.${type}.scope` });
  return (
    <div className="grid gap-3">
      <div className="grid gap-x-5 sm:grid-cols-2">
        <TextField<WordingInput> name={`types.${type}.serviceName`} label="Services Described As" maxLength={200} autoComplete="off" hint="Fills {serviceName}" />
        <TextField<WordingInput> name={`types.${type}.budgetLabel`} label="Budget Heading" maxLength={60} autoComplete="off" />
      </div>
      <TextAreaField<WordingInput> name={`types.${type}.scopeIntro`} label="Scope Introduction" rows={3} />
      {sections.fields.map((field, i) => (
        <div key={field.id} className="grid gap-2 rounded-xl bg-background/60 p-4 ring-1 ring-foreground/[0.06]">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <TextField<WordingInput> name={`types.${type}.scope.${i}.heading`} label={`Section ${i + 1} Heading`} maxLength={120} autoComplete="off" />
            </div>
            <div className="mt-7 flex gap-1.5">
              <button type="button" className={iconButton} disabled={i === 0} onClick={() => sections.move(i, i - 1)} aria-label={`Move section ${i + 1} up`}>
                <ArrowUp aria-hidden className="size-4" />
              </button>
              <button type="button" className={iconButton} disabled={i === sections.fields.length - 1} onClick={() => sections.move(i, i + 1)} aria-label={`Move section ${i + 1} down`}>
                <ArrowDown aria-hidden className="size-4" />
              </button>
            </div>
          </div>
          <TextAreaField<WordingInput> name={`types.${type}.scope.${i}.body`} label={`Section ${i + 1} Text`} rows={6} hint="Start a line with a dash for a bullet" />
          <div>
            <button type="button" className="min-h-11 text-sm underline underline-offset-4" onClick={() => sections.remove(i)}>
              Remove This Section
            </button>
          </div>
        </div>
      ))}
      <div>
        <Button type="button" variant="outline" disabled={sections.fields.length >= 12} onClick={() => sections.append({ heading: "", body: "" })}>
          <Plus aria-hidden className="size-4" />
          Add a Scope Section
        </Button>
      </div>
      <TextAreaField<WordingInput> name={`types.${type}.deliverables`} label="Deliverables" rows={4} />
      <TextAreaField<WordingInput> name={`types.${type}.budgetText`} label="Budget Wording" rows={2} hint="Use {budget} for the amount" />
    </div>
  );
}

export function WordingForm({ initial }: { initial: WordingInput }) {
  const form = useForm<WordingInput>({ resolver: zodResolver(wordingSchema), mode: "onTouched", defaultValues: initial });
  const { submit, formError } = useSave(form, saveWording, "Standard wording saved");
  const [type, setType] = useState<ProposalType>("furniture_styling");
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label="Standard wording" className="grid gap-4">
        <TextAreaField<WordingInput> name="projectText" label="Project Paragraph" rows={6} hint="Opens every agreement. Placeholders such as {clientName} are filled in" />
        <TextAreaField<WordingInput> name="feeText" label="Payment Terms Under the Fee" rows={5} />
        <div className="mt-2">
          <p className="mb-2 font-medium">Scope for Each Type of Proposal</p>
          <div role="tablist" aria-label="Proposal type" className="mb-4 flex flex-wrap gap-2">
            {proposalTypes.map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={type === t}
                onClick={() => setType(t)}
                className={cn("h-10 rounded-full px-4 text-sm font-medium ring-1 ring-inset transition-colors pointer-coarse:h-11", type === t ? "bg-foreground text-background ring-foreground" : "ring-foreground/15 hover:ring-foreground/35")}
              >
                {proposalTypeLabels[t]}
              </button>
            ))}
          </div>
          {proposalTypes.map((t) => (
            <div key={t} role="tabpanel" hidden={type !== t} aria-label={proposalTypeLabels[t]}>
              <TypeScope type={t} />
            </div>
          ))}
        </div>
        <SaveRow label="Save Standard Wording" busy={form.formState.isSubmitting} dirty={form.formState.isDirty} error={formError} />
      </form>
    </FormProvider>
  );
}

export function ClauseLibraryForm({ initial }: { initial: ClauseLibraryInput }) {
  const form = useForm<ClauseLibraryInput>({ resolver: zodResolver(clauseLibrarySchema), mode: "onTouched", defaultValues: initial });
  const { submit, formError } = useSave(form, saveClauseLibrary, "Clause library saved");
  const clauses = useFieldArray({ control: form.control, name: "clauses" });
  const values = useWatch({ control: form.control, name: "clauses" });
  const [open, setOpen] = useState<string | null>(null);
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label="Clause library" className="grid gap-4">
        <ul aria-label="Clause library" className="divide-y divide-border/70 overflow-hidden rounded-xl bg-background/60 ring-1 ring-foreground/[0.06]">
          {clauses.fields.map((field, i) => {
            const heading = values?.[i]?.heading || "Untitled Clause";
            const on = values?.[i]?.enabledByDefault ?? true;
            const expanded = open === field.id;
            return (
              <li key={field.id} className="px-3 py-2 sm:px-4">
                <div className="flex items-center gap-2">
                  <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
                    <input type="checkbox" className="size-4 shrink-0 accent-[var(--foreground)]" {...form.register(`clauses.${i}.enabledByDefault`)} aria-label={`Include ${heading} by default`} />
                    <span className={cn("truncate text-sm font-medium", !on && "text-muted-foreground")}>{heading}</span>
                    {!on ? <span className="shrink-0 text-xs text-muted-foreground">Off by default</span> : null}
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
                    <TextField<ClauseLibraryInput> name={`clauses.${i}.heading`} label="Clause Heading" maxLength={120} autoComplete="off" />
                    <TextAreaField<ClauseLibraryInput> name={`clauses.${i}.body`} label="Clause Text" rows={7} hint="Start a line with a dash for a bullet. Placeholders such as {hourlyRate} are filled in" />
                    <div>
                      <button
                        type="button"
                        className="min-h-11 text-sm underline underline-offset-4"
                        onClick={() => {
                          clauses.remove(i);
                          setOpen(null);
                        }}
                      >
                        Remove This Clause
                      </button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
        <div>
          <Button type="button" variant="outline" disabled={clauses.fields.length >= 60} onClick={() => clauses.append({ key: "", heading: "", body: "", enabledByDefault: true })}>
            <Plus aria-hidden className="size-4" />
            Add a Clause
          </Button>
        </div>
        <SaveRow label="Save Clause Library" busy={form.formState.isSubmitting} dirty={form.formState.isDirty} error={formError} />
      </form>
    </FormProvider>
  );
}

export function RestoreWording({ children }: { children?: ReactNode }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!confirming)
    return (
      <button type="button" className="min-h-11 text-sm underline underline-offset-4" onClick={() => setConfirming(true)}>
        {children ?? "Restore the Standard Wording"}
      </button>
    );
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="text-sm">The project paragraph, payment terms, scopes and clauses go back to the standard wording. Your studio details and fees stay.</p>
      <Button
        type="button"
        variant="destructive"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const result = await restoreStandardWording().catch(() => null);
          setBusy(false);
          if (!result?.ok) return void toast.error(genericFailure);
          setConfirming(false);
          toast.success("Standard wording restored");
          router.refresh();
        }}
      >
        {busy ? "Restoring" : "Confirm Restore"}
      </Button>
      <button type="button" className="min-h-11 px-2 text-sm underline underline-offset-4" onClick={() => setConfirming(false)}>
        Keep Mine
      </button>
    </div>
  );
}
