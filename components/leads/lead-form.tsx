"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { createLead, readEnquiry, updateLead } from "@/app/(app)/leads/actions";
import { applyServerErrors, EmailField, FormError, genericFailure, PhoneField, SelectField, TextAreaField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { leadSources } from "@/lib/leads/pipeline";
import { proposalTypeLabels, proposalTypes } from "@/lib/proposals/types";
import { enquirySchema, leadSchema, type EnquiryInput, type LeadInput } from "@/lib/validation/leads";
import { cn } from "@/lib/utils";
import { formatAuPhone } from "@/lib/validation/common";

export const emptyLead: LeadInput = { clientName: "", contactName: "", email: "", phone: "", siteAddress: "", source: "other", proposalType: "", rooms: "", budget: "", notes: "" };

const typeOptions = proposalTypes.map((t) => ({ value: t, label: proposalTypeLabels[t] }));

function Fields({ compact }: { compact?: boolean }) {
  return (
    <div className={cn("grid gap-x-5 gap-y-1", compact ? "" : "sm:grid-cols-2")}>
      <TextField<LeadInput> name="clientName" label="Client Name" maxLength={120} autoComplete="off" hint="Who the agreement is with, such as a couple or a company" />
      <TextField<LeadInput> name="contactName" label="Contact Name" maxLength={120} autoComplete="off" hint="Optional. The person you talk to" />
      <EmailField<LeadInput> name="email" label="Email Address" />
      <PhoneField<LeadInput> name="phone" label="Phone" />
      <div className={compact ? "" : "sm:col-span-2"}>
        <TextField<LeadInput> name="siteAddress" label="Site Address" maxLength={300} autoComplete="off" hint="The home or site the work is for" />
      </div>
      <SelectField<LeadInput> name="source" label="How They Found You" placeholder="Choose" options={leadSources} />
      <SelectField<LeadInput> name="proposalType" label="Proposal Type" placeholder="Not Sure Yet" options={typeOptions} allowEmpty />
      <div className={compact ? "" : "sm:col-span-2"}>
        <TextField<LeadInput> name="rooms" label="Rooms" maxLength={1500} autoComplete="off" hint="Separate rooms with commas, like Living Room, Dining Room, Main Bedroom" />
      </div>
      <TextField<LeadInput> name="budget" label="Budget Estimate (AUD)" inputMode="decimal" autoComplete="off" hint="Their rough budget, including GST" />
      <div className={compact ? "" : "sm:col-span-2"}>
        <TextAreaField<LeadInput> name="notes" label="Notes" rows={compact ? 5 : 6} className="min-h-32" hint="What they want, timing, anything from the first call. Used to draft the proposal" />
      </div>
    </div>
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
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label={leadId ? "Lead details" : "New lead"} className="grid gap-4">
        <Fields compact={compact} />
        <FormError message={formError} />
        <div className="flex flex-wrap items-center gap-4 border-t border-border/70 pt-5">
          <Button type="submit" size={compact ? "default" : "lg"} disabled={form.formState.isSubmitting || (Boolean(leadId) && !form.formState.isDirty)}>
            {form.formState.isSubmitting ? "Saving" : leadId ? "Save Lead" : "Add Lead"}
          </Button>
          {leadId && form.formState.isDirty ? <p className="text-sm text-muted-foreground">You have unsaved changes.</p> : null}
        </div>
      </form>
    </FormProvider>
  );
}

// The New Lead page: paste an enquiry for AI to read into the form, then check and add it.
export function NewLeadForm() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [filled, setFilled] = useState(false);
  const form = useForm<LeadInput>({ resolver: zodResolver(leadSchema), mode: "onTouched", defaultValues: emptyLead });
  const enquiry = useForm<EnquiryInput>({ resolver: zodResolver(enquirySchema), mode: "onTouched", defaultValues: { text: "" } });

  const read = enquiry.handleSubmit(async (values) => {
    setFormError(null);
    const result = await readEnquiry(values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return "fieldErrors" in result ? applyServerErrors<EnquiryInput>(enquiry.setError, result.fieldErrors) : undefined;
    const d = result.draft;
    form.reset({ clientName: d.clientName, contactName: d.contactName === d.clientName ? "" : d.contactName, email: d.email, phone: formatAuPhone(d.phone), siteAddress: d.siteAddress, source: d.source, proposalType: d.proposalType, rooms: d.rooms.join(", "), budget: d.budget, notes: d.notes });
    setFilled(true);
    toast.success("Enquiry read. Check the details before adding the lead.");
  });

  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await createLead(values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return applyServerErrors<LeadInput>(form.setError, result.fieldErrors);
    toast.success("Lead added");
    router.push(`/leads/${result.id}`);
  });

  return (
    <div className="grid gap-6">
      <section aria-label="Read an enquiry" className="rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-8">
        <div className="mb-4 flex items-start gap-3">
          <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-plum/12 text-plum">
            <Sparkles className="size-[18px]" strokeWidth={1.7} />
          </span>
          <div>
            <h2 className="text-[1.6rem] leading-tight">Start From the Enquiry</h2>
            <p className="mt-1 text-[15px] leading-relaxed text-muted-foreground">Optional. Paste the email or website form and AI fills in the details below for you to check.</p>
          </div>
        </div>
        <FormProvider {...enquiry}>
          <form onSubmit={read} noValidate aria-label="Paste an enquiry" className="grid gap-3">
            <TextAreaField<EnquiryInput> name="text" label="Enquiry Text" rows={5} className="min-h-32" />
            <div>
              <Button type="submit" variant="outline" disabled={enquiry.formState.isSubmitting}>
                {enquiry.formState.isSubmitting ? "Reading" : "Read This Enquiry"}
              </Button>
            </div>
          </form>
        </FormProvider>
      </section>

      <section aria-label="Lead details" className={cn("rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 sm:p-8", filled ? "ring-brand/30" : "ring-foreground/[0.06]")}>
        <h2 className="text-[1.6rem] leading-tight">{filled ? "Check the Details" : "Lead Details"}</h2>
        <p className="mb-5 mt-1 text-[15px] text-muted-foreground">{filled ? "Read from the enquiry by AI. Fix anything it got wrong, then add the lead." : "Only the client name is needed. Everything else can be added later."}</p>
        <FormProvider {...form}>
          <form onSubmit={submit} noValidate aria-label="New lead" className="grid gap-4">
            <Fields />
            <FormError message={formError} />
            <div className="border-t border-border/70 pt-5">
              <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Adding" : "Add Lead"}
              </Button>
            </div>
          </form>
        </FormProvider>
      </section>
    </div>
  );
}
