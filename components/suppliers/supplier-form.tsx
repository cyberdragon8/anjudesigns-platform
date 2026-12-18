"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { saveSupplier } from "@/app/(app)/suppliers/actions";
import { applyServerErrors, CheckboxField, FormError, genericFailure, TextAreaField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { supplierSchema, type SupplierInput } from "@/lib/validation/catalogue";

export function SupplierForm({ supplierId, initial }: { supplierId: string | null; initial: SupplierInput }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SupplierInput>({ resolver: zodResolver(supplierSchema), mode: "onTouched", defaultValues: initial });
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
        form.reset(values);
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
      <form onSubmit={onSubmit} noValidate aria-label="Supplier details" className="@container grid max-w-4xl gap-5">
        <div className="grid gap-x-6 gap-y-4 @2xl:grid-cols-2">
          <TextField<SupplierInput> name="name" label="Supplier Name" maxLength={120} autoComplete="off" />
          <TextField<SupplierInput> name="website" label="Website" type="url" inputMode="url" placeholder="https://" autoComplete="off" />
          <TextField<SupplierInput> name="defaultDiscount" label="Trade Discount Off Retail (%)" tip="supplier.discount" inputMode="decimal" autoComplete="off" />
          <TextField<SupplierInput> name="leadTimeDays" label="Usual Lead Time (Days)" tip="supplier.leadTime" inputMode="numeric" autoComplete="off" />
        </div>
        <div className="grid gap-x-6 gap-y-4 border-t border-border/70 pt-6 @2xl:grid-cols-2">
          <TextField<SupplierInput> name="contactName" label="Contact Name" maxLength={120} autoComplete="off" />
          <TextField<SupplierInput> name="phone" label="Phone" type="tel" inputMode="tel" autoComplete="off" />
          <TextField<SupplierInput> name="orderEmail" label="Email for Orders" tip="supplier.orderEmail" type="email" inputMode="email" autoComplete="off" />
          <TextField<SupplierInput> name="accountNumber" label="Your Trade Account Number" maxLength={80} autoComplete="off" />
        </div>
        <div className="grid gap-4 border-t border-border/70 pt-6">
          <TextField<SupplierInput> name="freightNote" label="Freight and Delivery" maxLength={300} hint="For example, free delivery over $2,000 in Brisbane metro" autoComplete="off" />
          <TextAreaField<SupplierInput> name="notes" label="Notes" rows={3} hint="Only your studio can see these notes" />
          <CheckboxField<SupplierInput> name="active" label="Use This Supplier" tip="supplier.active" />
        </div>
        <FormError message={formError} />
        <div className="border-t border-border/70 pt-6">
          <Button type="submit" size="lg" disabled={isSubmitting || (supplierId !== null && !isDirty)}>
            {isSubmitting ? "Saving" : supplierId ? "Save Supplier" : "Add Supplier"}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}
