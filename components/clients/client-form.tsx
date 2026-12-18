"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { saveClient } from "@/app/(app)/clients/actions";
import { applyServerErrors, EmailField, FormError, genericFailure, PhoneField, TextAreaField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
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
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate className="@container grid gap-4">
        <TextField<ClientInput> name="name" label="Client Name" maxLength={120} autoComplete="off" />
        <div className="grid gap-x-6 gap-y-4 @lg:grid-cols-2">
          <EmailField<ClientInput> name="email" label="Email Address" tip="client.email" />
          <PhoneField<ClientInput> name="phone" label="Phone" />
        </div>
        <TextField<ClientInput> name="address" label="Address" maxLength={300} autoComplete="off" />
        <TextAreaField<ClientInput> name="notes" label="Notes" rows={4} hint="Only your studio can see these notes" />
        <FormError message={formError} />
        <div className="border-t border-border/70 pt-6">
          <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving" : clientId ? "Save Client" : "Add Client"}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}
