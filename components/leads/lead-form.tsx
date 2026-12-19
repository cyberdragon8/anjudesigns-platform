"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { createLead, updateLead } from "@/app/(app)/leads/actions";
import { applyServerErrors, EmailField, genericFailure, PhoneField, SelectField, TextAreaField, TextField } from "@/components/form/field";
import { FormActions, FormPage, FormSection, Wide } from "@/components/form/form-page";
import { leadSources } from "@/lib/leads/pipeline";
import { proposalTypeLabels, proposalTypes } from "@/lib/proposals/types";
import { leadSchema, type LeadInput } from "@/lib/validation/leads";
import { formatAuPhone } from "@/lib/validation/common";

const typeOptions = proposalTypes.map((t) => ({ value: t, label: proposalTypeLabels[t] }));

function Fields({ compact }: { compact?: boolean }) {
  const columns = compact ? 1 : 2;
  return (
    <>
      <FormSection title="Who It Is For" columns={columns}>
        <TextField<LeadInput> name="clientName" label="Client Name" size="md" maxLength={120} autoComplete="off" hint="Who the agreement is with, such as a couple or a company" />
        <TextField<LeadInput> name="contactName" label="Contact Name" size="md" maxLength={120} autoComplete="off" hint="Optional. The person you talk to" />
        <EmailField<LeadInput> name="email" label="Email Address" />
        <PhoneField<LeadInput> name="phone" label="Phone" placeholder="0412 345 678" />
        <Wide>
          <TextField<LeadInput> name="siteAddress" label="Site Address" size="lg" maxLength={300} autoComplete="off" hint="The home or site the work is for" />
        </Wide>
      </FormSection>
      <FormSection title="The Work" columns={columns}>
        <SelectField<LeadInput> name="source" label="How They Found You" placeholder="Choose" options={leadSources} />
        <SelectField<LeadInput> name="proposalType" label="Proposal Type" placeholder="Not Sure Yet" options={typeOptions} allowEmpty />
        <Wide>
          <TextField<LeadInput> name="rooms" label="Rooms" size="lg" maxLength={1500} autoComplete="off" hint="Separate rooms with commas, like Living Room, Dining Room, Main Bedroom" />
        </Wide>
        <TextField<LeadInput> name="budget" label="Budget Estimate (AUD)" inputMode="decimal" before="$" format="dollars" hint="Their rough budget, including GST" />
        <Wide>
          <TextAreaField<LeadInput> name="notes" label="Notes" rows={compact ? 5 : 6} className="min-h-32" count={6000} hint="What they want, timing, anything from the first call. Used to draft the proposal" />
        </Wide>
      </FormSection>
    </>
  );
}

// Adds a new lead, or edits one on its own page.
export function LeadForm({ leadId, initial, compact }: { leadId: string | null; initial: LeadInput; compact?: boolean }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<LeadInput>({ resolver: zodResolver(leadSchema), mode: "onTouched", defaultValues: { ...initial, phone: formatAuPhone(initial.phone) } });

  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await (leadId ? updateLead(leadId, values) : createLead(values)).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return "fieldErrors" in result ? applyServerErrors<LeadInput>(form.setError, result.fieldErrors) : setFormError(result.formError);
    if (leadId) {
      form.reset(form.getValues());
      toast.success("Lead saved");
      router.refresh();
    } else if ("id" in result) {
      toast.success("Lead added");
      router.push(`/leads/${result.id}`);
    }
  });

  return (
    <FormPage form={form} onSubmit={submit} label={leadId ? "Lead details" : "New lead"} embedded hints="tip">
      <Fields compact={compact} />
      <FormActions submitLabel={leadId ? "Save Lead" : "Add Lead"} error={formError} requireChanges={Boolean(leadId)} />
    </FormPage>
  );
}
