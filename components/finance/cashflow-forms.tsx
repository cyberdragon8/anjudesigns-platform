"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { saveExpectation, saveOpeningBalance, saveProjectPlan } from "@/app/(app)/finance/cash-flow/actions";
import { applyServerErrors, CheckboxField, FormError, genericFailure, SelectField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { likelihoods } from "@/lib/finance/cashflow";
import { expectationSchema, openingBalanceSchema, projectPlanSchema, type ExpectationInput, type OpeningBalanceInput, type ProjectPlanInput } from "@/lib/validation/cashflow";

type Result = { ok: true } | { ok: false; fieldErrors: Record<string, string[] | undefined> } | { ok: false; formError: string } | null;

// The bank balance the forecast starts from, and the day it was read. Leaving both empty clears it.
export function OpeningBalanceForm({ initial }: { initial: OpeningBalanceInput }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<OpeningBalanceInput>({ resolver: zodResolver(openingBalanceSchema), mode: "onTouched", defaultValues: initial });
  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await saveOpeningBalance(values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return applyServerErrors<OpeningBalanceInput>(form.setError, result.fieldErrors);
    toast.success(result.cleared ? "Opening balance cleared" : "Opening balance saved");
    form.reset(values);
    router.refresh();
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label="Opening balance" className="grid max-w-2xl gap-x-5 gap-y-2 sm:grid-cols-2">
        <TextField<OpeningBalanceInput> name="balance" label="Bank Balance (AUD)" inputMode="decimal" autoComplete="off" hint="Use a minus sign if the account is overdrawn" />
        <TextField<OpeningBalanceInput> name="date" label="Balance as At" type="date" hint="The day you read the balance" />
        <div className="grid gap-3 sm:col-span-2">
          <FormError message={formError} />
          <div>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Saving" : "Save Opening Balance"}
            </Button>
          </div>
        </div>
      </form>
    </FormProvider>
  );
}

// When an overdue invoice is expected to be paid, and how likely. Opens in place under the invoice's row.
export function ExpectationForm({ invoiceId, name, initial }: { invoiceId: string; name: string; initial: ExpectationInput }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ExpectationInput>({ resolver: zodResolver(expectationSchema), mode: "onTouched", defaultValues: initial });
  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result: Result = await saveExpectation(invoiceId, values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return "fieldErrors" in result ? applyServerErrors<ExpectationInput>(form.setError, result.fieldErrors) : setFormError(result.formError);
    toast.success("Expected payment saved");
    form.reset(values);
    setOpen(false);
    router.refresh();
  });
  if (!open) {
    return (
      <button type="button" className="text-sm underline underline-offset-4 pointer-coarse:min-h-11" aria-label={`Set when ${name} is expected`} onClick={() => setOpen(true)}>
        Set Expected Payment
      </button>
    );
  }
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label={`Expected payment for ${name}`} className="mt-2 grid w-full max-w-xl basis-full gap-x-4 gap-y-1 rounded-xl bg-background/70 p-4 ring-1 ring-foreground/[0.08] sm:grid-cols-2">
        <TextField<ExpectationInput> name="expectedDate" label="Expected Payment Date" type="date" hint="Leave empty if you do not know" />
        <SelectField<ExpectationInput> name="likelihood" label="How Likely Is Payment" placeholder="Choose" options={likelihoods} hint="Unlikely is left out of the forecast" />
        <div className="grid gap-2 sm:col-span-2">
          <FormError message={formError} />
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" size="sm" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Saving" : "Save Expected Payment"}
            </Button>
            <button type="button" className="text-sm underline underline-offset-4" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </div>
      </form>
    </FormProvider>
  );
}

// When a project expects to be paid for what it has not invoiced yet.
export function ProjectPlanForm({ projectId, projectName, initial, hasDesignFee }: { projectId: string; projectName: string; initial: ProjectPlanInput; hasDesignFee: boolean }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ProjectPlanInput>({ resolver: zodResolver(projectPlanSchema), mode: "onTouched", defaultValues: initial });
  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result: Result = await saveProjectPlan(projectId, values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return "fieldErrors" in result ? applyServerErrors<ProjectPlanInput>(form.setError, result.fieldErrors) : setFormError(result.formError);
    toast.success("Expected dates saved");
    form.reset(values);
    router.refresh();
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label={`Expected dates for ${projectName}`} className="grid gap-x-4 gap-y-1 sm:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] sm:items-start">
        <TextField<ProjectPlanInput> name="stillToInvoiceDate" label="Expect Payment For the Rest" type="date" hint="For selections and variations not yet invoiced" />
        {hasDesignFee ? <TextField<ProjectPlanInput> name="designFeeBalanceDate" label="Expect the Design Fee Balance" type="date" hint="Empty uses the date in the agreement" /> : null}
        <div className="grid gap-3 sm:pt-6">
          {hasDesignFee ? <CheckboxField<ProjectPlanInput> name="designFeeSettled" label="Design Fee Is Invoiced Elsewhere" /> : null}
          <FormError message={formError} />
          <div>
            <Button type="submit" size="sm" variant="outline" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Saving" : "Save Dates"}
            </Button>
          </div>
        </div>
      </form>
    </FormProvider>
  );
}
