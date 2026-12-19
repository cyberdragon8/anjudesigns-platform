"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { recordPaymentOverride, saveDeliverySettings, saveDeposit } from "@/app/(app)/projects/delivery-actions";
import { applyServerErrors, CheckboxField, FormError, genericFailure, SelectField, TextAreaField, TextField } from "@/components/form/field";
import { FormPage } from "@/components/form/form-page";
import { Button } from "@/components/ui/button";
import { deliverySettingsSchema, depositSchema, overrideSchema, type DeliverySettingsInput, type DepositInput, type OverrideInput } from "@/lib/validation/deliveries";

type Failure = { ok: false; fieldErrors?: Record<string, string[] | undefined>; formError?: string } | null;

/** What the supplier needs paid on a purchase order, and what has been paid so far. */
export function DepositForm({ requestId, initial, customPercent, bills }: { requestId: string; initial: DepositInput; customPercent: string; bills: { value: string; label: string }[] }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<DepositInput>({ resolver: zodResolver(depositSchema), mode: "onTouched", defaultValues: initial });
  const kind = useWatch({ control: form.control, name: "depositKind" });
  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = (await saveDeposit(requestId, values).catch(() => null)) as Failure | { ok: true };
    if (!result) return setFormError(genericFailure);
    if (!result.ok) {
      if (result.fieldErrors) applyServerErrors<DepositInput>(form.setError, result.fieldErrors);
      return setFormError(result.formError ?? (result.fieldErrors ? "Check the highlighted fields." : genericFailure));
    }
    form.reset(values);
    toast.success("Supplier payment terms saved");
    router.refresh();
  });
  return (
    <FormPage form={form} onSubmit={submit} label="Supplier deposit" embedded bodyClassName="grid gap-x-3 gap-y-0.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-2 sm:col-span-2 lg:col-span-4">
          <CheckboxField<DepositInput> name="customOrder" label="Custom or Made to Order" />
          <button
            type="button"
            className="inline-flex min-h-11 items-center text-sm underline underline-offset-4 pointer-fine:min-h-0"
            onClick={() => {
              form.setValue("customOrder", true, { shouldDirty: true });
              form.setValue("depositKind", "percent", { shouldDirty: true });
              form.setValue("depositPercent", customPercent, { shouldDirty: true, shouldValidate: true });
            }}
          >
            Use the Studio Default of {customPercent}%
          </button>
        </div>
        <SelectField<DepositInput>
          name="depositKind"
          label="Deposit Required As"
          placeholder="Choose"
          options={[
            { value: "percent", label: "A Percentage of the Order" },
            { value: "amount", label: "A Dollar Amount" },
          ]}
        />
        {kind === "amount" ? <TextField<DepositInput> name="depositAmount" label="Deposit Amount (AUD)" before="$" inputMode="decimal" autoComplete="off" /> : <TextField<DepositInput> name="depositPercent" label="Deposit Percentage" after="%" inputMode="decimal" autoComplete="off" hint="Enter 0 when the supplier asks for no deposit" />}
        <div aria-hidden className="hidden lg:col-span-2 lg:block" />

        <TextField<DepositInput> name="depositPaid" label="Deposit Paid (AUD)" before="$" inputMode="decimal" autoComplete="off" hint="Leave empty until it is paid" />
        <TextField<DepositInput> name="depositPaidOn" label="Date Deposit Paid" type="date" />
        <TextField<DepositInput> name="depositReference" label="Deposit Payment Reference" maxLength={100} autoComplete="off" />
        <SelectField<DepositInput> name="depositBillId" label="Bill the Deposit Was Paid Against" placeholder={bills.length ? "No Bill Linked" : "No Bills From This Supplier Yet"} allowEmpty options={bills} hint="Optional" />

        <SelectField<DepositInput>
          name="balanceDueWhen"
          label="Balance Is Due"
          placeholder="Choose"
          options={[
            { value: "before_dispatch", label: "Before Dispatch" },
            { value: "on_delivery", label: "On Delivery" },
          ]}
        />
        <TextField<DepositInput> name="balanceDueDate" label="Balance Due Date" type="date" hint="Leave empty to follow the ship or delivery date" />
        <div aria-hidden className="hidden lg:col-span-2 lg:block" />
        <TextField<DepositInput> name="balancePaid" label="Balance Paid (AUD)" before="$" inputMode="decimal" autoComplete="off" hint="Leave empty until it is paid" />
        <TextField<DepositInput> name="balancePaidOn" label="Date Balance Paid" type="date" />
        <div className="sm:col-span-2">
          <TextField<DepositInput> name="balanceReference" label="Balance Payment Reference" maxLength={100} autoComplete="off" />
        </div>
        <div className="sm:col-span-2 lg:col-span-4">
          <FormError message={formError} />
        </div>
        <div className="sm:col-span-2 lg:col-span-4">
          <Button type="submit" variant="outline" disabled={form.formState.isSubmitting || !form.formState.isDirty}>
            {form.formState.isSubmitting ? "Saving" : "Save Supplier Payments"}
          </Button>
        </div>
    </FormPage>
  );
}

/** Lets an order go ahead before the client has paid their share. The reason is kept with the name of whoever recorded it. */
export function OverrideForm({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<OverrideInput>({ resolver: zodResolver(overrideSchema), mode: "onTouched", defaultValues: { reason: "" } });
  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = (await recordPaymentOverride(requestId, values).catch(() => null)) as Failure | { ok: true };
    if (!result) return setFormError(genericFailure);
    if (!result.ok) {
      if (result.fieldErrors) applyServerErrors<OverrideInput>(form.setError, result.fieldErrors);
      return setFormError(result.formError ?? null);
    }
    toast.success("Override recorded", { description: "This order can now be sent." });
    router.refresh();
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label="Order before payment" className="grid max-w-2xl gap-1">
        <TextAreaField<OverrideInput> name="reason" label="Reason for Ordering Before Payment" rows={2} hint="Kept with your name and the date" />
        <FormError message={formError} />
        <div>
          <Button type="submit" variant="outline" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving" : "Record Override"}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

export function DeliverySettingsForm({ initial }: { initial: DeliverySettingsInput }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<DeliverySettingsInput>({ resolver: zodResolver(deliverySettingsSchema), mode: "onTouched", defaultValues: initial });
  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = (await saveDeliverySettings(values).catch(() => null)) as Failure | { ok: true };
    if (!result) return setFormError(genericFailure);
    if (!result.ok) {
      if (result.fieldErrors) applyServerErrors<DeliverySettingsInput>(form.setError, result.fieldErrors);
      return setFormError(result.formError ?? null);
    }
    form.reset(values);
    toast.success("Defaults saved");
    router.refresh();
  });
  return (
    <FormPage form={form} onSubmit={submit} label="Deposit defaults" embedded bodyClassName="grid max-w-3xl gap-x-4 gap-y-2 sm:grid-cols-3">
        <TextField<DeliverySettingsInput> name="customDepositPercent" label="Supplier Deposit, Custom Orders (%)" after="%" inputMode="decimal" autoComplete="off" />
        <TextField<DeliverySettingsInput> name="standardDepositPercent" label="Supplier Deposit, Other Orders (%)" after="%" inputMode="decimal" autoComplete="off" />
        <TextField<DeliverySettingsInput> name="clientSharePercent" label="Client Pays Before Ordering (%)" after="%" inputMode="decimal" autoComplete="off" />
        <div className="sm:col-span-3">
          <FormError message={formError} />
        </div>
        <div className="sm:col-span-3">
          <Button type="submit" variant="outline" disabled={form.formState.isSubmitting || !form.formState.isDirty}>
            {form.formState.isSubmitting ? "Saving" : "Save Defaults"}
          </Button>
        </div>
    </FormPage>
  );
}
