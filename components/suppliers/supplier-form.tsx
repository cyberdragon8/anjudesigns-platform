"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { saveSupplier } from "@/app/(app)/suppliers/actions";
import { applyServerErrors, CheckboxField, EmailField, genericFailure, PhoneField, TextAreaField, TextField } from "@/components/form/field";
import { FormActions, FormPage, FormSection, Wide } from "@/components/form/form-page";
import { supplierSchema, type SupplierInput } from "@/lib/validation/catalogue";
import { formatAuPhone } from "@/lib/validation/common";

export function SupplierForm({ supplierId, initial }: { supplierId: string | null; initial: SupplierInput }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SupplierInput>({ resolver: zodResolver(supplierSchema), mode: "onTouched", defaultValues: { ...initial, phone: formatAuPhone(initial.phone) } });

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
    <FormPage form={form} onSubmit={onSubmit} onCancel={supplierId ? undefined : () => router.push("/suppliers")} label="Supplier details" embedded className="@container">
      <FormSection title="Terms" description="What you pay and how long things take. Used to price every product from this supplier.">
        <TextField<SupplierInput> name="name" label="Supplier Name" maxLength={120} autoComplete="off" />
        <TextField<SupplierInput> name="website" label="Website" type="url" inputMode="url" placeholder="https://" autoComplete="off" />
        <TextField<SupplierInput> name="defaultDiscount" label="Trade Discount Off Retail (%)" tip="supplier.discount" inputMode="decimal" after="%" />
        <TextField<SupplierInput> name="leadTimeDays" label="Usual Lead Time (Days)" tip="supplier.leadTime" inputMode="numeric" after="days" />
        <Wide>
          <TextField<SupplierInput> name="freightNote" label="Freight and Delivery" maxLength={300} hint="For example, free delivery over $2,000 in Brisbane metro" autoComplete="off" />
        </Wide>
      </FormSection>
      <FormSection title="Contact" description="Where stock checks and orders are sent.">
        <TextField<SupplierInput> name="contactName" label="Contact Name" maxLength={120} autoComplete="off" />
        <PhoneField<SupplierInput> name="phone" label="Phone" />
        <EmailField<SupplierInput> name="orderEmail" label="Email for Orders" tip="supplier.orderEmail" />
        <TextField<SupplierInput> name="accountNumber" label="Your Trade Account Number" maxLength={80} autoComplete="off" />
      </FormSection>
      <FormSection title="Notes" columns={1}>
        <TextAreaField<SupplierInput> name="notes" label="Notes" rows={2} count={4000} hint="Only your studio can see these notes" />
        <CheckboxField<SupplierInput> name="active" label="Use This Supplier" tip="supplier.active" />
      </FormSection>
      <FormActions submitLabel={supplierId ? "Save Supplier" : "Add Supplier"} error={formError} requireChanges={supplierId !== null} />
    </FormPage>
  );
}
