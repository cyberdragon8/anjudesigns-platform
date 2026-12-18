"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { saveSupplier } from "@/app/(app)/suppliers/actions";
import { applyServerErrors, CheckboxField, EmailField, FormError, genericFailure, PhoneField, TextAreaField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { supplierSchema, type SupplierInput } from "@/lib/validation/catalogue";
import { formatAuPhone } from "@/lib/validation/common";

export function SupplierForm({ supplierId, initial }: { supplierId: string | null; initial: SupplierInput }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SupplierInput>({ resolver: zodResolver(supplierSchema), mode: "onTouched", defaultValues: { ...initial, phone: formatAuPhone(initial.phone) } });
  const { isSubmitting, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await saveSupplier(supplierId, values);
      if (!result.ok) {
        if ("fieldErrors" in result) applyServerErrors<SupplierInput>(form.setError, result.fieldErrors);
        else setFormError(result.formError);
        return;
      }
      toast.success(supplierId ? "Supplier saved" : "Supplier added");
      if (supplierId) {
        form.reset(form.getValues());
        router.refresh();
      } else {
        router.push(`/suppliers/${result.id}`);
        router.refresh();
      }
    } catch {
      setFormError(genericFailure);
    }
  });

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate aria-label="Supplier details" className="@container grid gap-5">
        <fieldset className="grid gap-x-5 gap-y-2 @xl:grid-cols-2 @4xl:grid-cols-4">
          <legend className="eyebrow mb-3">Terms</legend>
          <div className="@4xl:col-span-2">
            <TextField<SupplierInput> name="name" label="Supplier Name" maxLength={120} autoComplete="off" />
          </div>
          <div className="@4xl:col-span-2">
            <TextField<SupplierInput> name="website" label="Website" type="url" inputMode="url" placeholder="https://" autoComplete="off" />
          </div>
          <TextField<SupplierInput> name="defaultDiscount" label="Trade Discount Off Retail (%)" tip="supplier.discount" inputMode="decimal" autoComplete="off" />
          <TextField<SupplierInput> name="leadTimeDays" label="Usual Lead Time (Days)" tip="supplier.leadTime" inputMode="numeric" autoComplete="off" />
          <div className="@xl:col-span-2">
            <TextField<SupplierInput> name="freightNote" label="Freight and Delivery" maxLength={300} hint="For example, free delivery over $2,000 in Brisbane metro" autoComplete="off" />
          </div>
        </fieldset>
        <fieldset className="grid gap-x-5 gap-y-2 border-t border-border/70 pt-5 @xl:grid-cols-2 @4xl:grid-cols-4">
          <legend className="eyebrow mb-3">Contact</legend>
          <TextField<SupplierInput> name="contactName" label="Contact Name" maxLength={120} autoComplete="off" />
          <PhoneField<SupplierInput> name="phone" label="Phone" />
          <EmailField<SupplierInput> name="orderEmail" label="Email for Orders" tip="supplier.orderEmail" />
          <TextField<SupplierInput> name="accountNumber" label="Your Trade Account Number" maxLength={80} autoComplete="off" />
        </fieldset>
        <fieldset className="grid gap-2 border-t border-border/70 pt-5">
          <legend className="eyebrow mb-3">Notes</legend>
          <TextAreaField<SupplierInput> name="notes" label="Notes" rows={2} hint="Only your studio can see these notes" />
        </fieldset>
        <FormError message={formError} />
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/70 pt-5">
          <CheckboxField<SupplierInput> name="active" label="Use This Supplier" tip="supplier.active" />
          <Button type="submit" disabled={isSubmitting || (supplierId !== null && !isDirty)}>
            {isSubmitting ? "Saving" : supplierId ? "Save Supplier" : "Add Supplier"}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}
