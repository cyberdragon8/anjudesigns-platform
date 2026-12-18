"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { saveClient } from "@/app/(app)/clients/actions";
import { applyServerErrors, EmailField, genericFailure, PhoneField, TextAreaField, TextField } from "@/components/form/field";
import { FormActions, FormPage, FormSection, Wide } from "@/components/form/form-page";
import { clientSchema, type ClientInput } from "@/lib/validation/projects";
import { formatAuPhone } from "@/lib/validation/common";

export function ClientForm({ clientId, initial }: { clientId: string | null; initial: ClientInput }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ClientInput>({ resolver: zodResolver(clientSchema), mode: "onTouched", defaultValues: { ...initial, phone: formatAuPhone(initial.phone) } });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await saveClient(clientId, values);
      if (!result.ok) {
        if ("fieldErrors" in result) applyServerErrors<ClientInput>(form.setError, result.fieldErrors);
        else setFormError(result.formError);
        return;
      }
      toast.success(clientId ? "Client saved" : "Client added");
      router.push("/clients");
      router.refresh();
    } catch {
      setFormError(genericFailure);
    }
  });

  return (
    <FormPage form={form} onSubmit={onSubmit} onCancel={clientId ? undefined : () => router.push("/clients")} label={clientId ? "Client details" : "New client"} embedded className="@container">
      <FormSection title="Contact" description="Who the client is and how to reach them.">
        <Wide>
          <TextField<ClientInput> name="name" label="Client Name" maxLength={120} autoComplete="off" />
        </Wide>
        <EmailField<ClientInput> name="email" label="Email Address" tip="client.email" />
        <PhoneField<ClientInput> name="phone" label="Phone" hint="A mobile, or a landline with its area code" />
        <Wide>
          <TextField<ClientInput> name="address" label="Address" maxLength={300} autoComplete="off" placeholder="Street, suburb, state and postcode" />
        </Wide>
      </FormSection>
      <FormSection title="Notes" columns={1}>
        <TextAreaField<ClientInput> name="notes" label="Notes" rows={4} count={4000} hint="Only your studio can see these notes" />
      </FormSection>
      <FormActions submitLabel={clientId ? "Save Client" : "Add Client"} error={formError} sticky={false} />
    </FormPage>
  );
}
