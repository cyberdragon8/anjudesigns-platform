"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useFieldArray, useForm } from "react-hook-form";
import { toast } from "sonner";
import { createProposal, saveProposal } from "@/app/(app)/projects/actions";
import { applyServerErrors, FormError, genericFailure, TextAreaField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { proposalContentSchema, proposalNotesSchema, type ProposalContentInput, type ProposalNotesInput } from "@/lib/validation/projects";

export function ProposalStart({ projectId, isNewVersion }: { projectId: string; isNewVersion: boolean }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ProposalNotesInput>({ resolver: zodResolver(proposalNotesSchema), mode: "onTouched", defaultValues: { notes: "", designFee: "" } });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await createProposal(projectId, values);
      if (!result.ok) {
        if ("fieldErrors" in result) applyServerErrors<ProposalNotesInput>(form.setError, result.fieldErrors);
        else setFormError(result.formError);
        return;
      }
      toast.success("Proposal written. Read it through before sending.");
      form.reset();
      router.refresh();
    } catch {
      setFormError(genericFailure);
    }
  });

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate aria-label="Write a proposal" className="grid max-w-2xl gap-2">
        <TextAreaField<ProposalNotesInput> name="notes" label="Notes for This Proposal" tip="proposal.notes" rows={4} className="min-h-24" hint="Optional. The project brief, scope, rooms and dates are used automatically" />
        <TextField<ProposalNotesInput> name="designFee" label="Design Fee Including GST (AUD)" tip="proposal.fee" inputMode="decimal" autoComplete="off" className="max-w-xs" />
        <FormError message={formError} />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Writing" : isNewVersion ? "Write a New Version" : "Write Proposal"}
          </Button>
          {form.formState.isSubmitting ? (
            <p role="status" className="text-sm text-muted-foreground">
              This can take up to a minute.
            </p>
          ) : null}
        </div>
      </form>
    </FormProvider>
  );
}

export function ProposalEditor({ projectId, proposalId, initial }: { projectId: string; proposalId: string; initial: ProposalContentInput }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ProposalContentInput>({ resolver: zodResolver(proposalContentSchema), mode: "onTouched", defaultValues: initial });
  const sections = useFieldArray({ control: form.control, name: "sections" });
  const { isSubmitting, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(
    async (values) => {
      setFormError(null);
      try {
        const result = await saveProposal(projectId, proposalId, values);
        if (!result.ok) {
          setFormError("formError" in result ? result.formError : "Some sections need fixing. Check the fields above.");
          return;
        }
        form.reset(values);
        toast.success("Proposal saved");
        router.refresh();
      } catch {
        setFormError(genericFailure);
      }
    },
    () => setFormError("Some sections need fixing. Check the fields marked above."),
  );

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate aria-label="Edit proposal" className="grid max-w-3xl gap-3">
        <TextField<ProposalContentInput> name="title" label="Proposal Title" maxLength={160} autoComplete="off" />
        {sections.fields.map((section, i) => (
          <div key={section.id} className="grid gap-1 rounded-xl bg-background/60 p-4 ring-1 ring-foreground/[0.07]">
            <TextField<ProposalContentInput> name={`sections.${i}.heading`} label="Section Heading" maxLength={120} autoComplete="off" />
            <TextAreaField<ProposalContentInput> name={`sections.${i}.body`} label="Section Text" rows={4} className="min-h-24" hint="For a list, start each line with a dash and a space" />
            <div>
              <button type="button" className="text-sm font-medium underline decoration-foreground/25 underline-offset-4 hover:decoration-foreground disabled:text-muted-foreground disabled:no-underline" disabled={sections.fields.length === 1} onClick={() => sections.remove(i)}>
                Remove This Section
              </button>
            </div>
          </div>
        ))}
        <div>
          <Button type="button" variant="outline" disabled={sections.fields.length >= 20} onClick={() => sections.append({ heading: "", body: "" })}>
            Add a Section
          </Button>
        </div>
        <FormError message={formError} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-border/70 pt-4">
          <Button type="submit" disabled={isSubmitting || !isDirty}>
            {isSubmitting ? "Saving" : "Save Proposal"}
          </Button>
          {isDirty ? (
            <p className="text-sm text-muted-foreground">You have unsaved changes. Save before downloading the PDF.</p>
          ) : (
            <a href={`/api/projects/${projectId}/proposals/${proposalId}/pdf`} className="inline-flex h-9 items-center rounded-full px-4 text-sm font-medium ring-1 ring-inset ring-foreground/15 transition-colors hover:ring-foreground/35 pointer-coarse:h-11">
              Download PDF
            </a>
          )}
        </div>
      </form>
    </FormProvider>
  );
}
