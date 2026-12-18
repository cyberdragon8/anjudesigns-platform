"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { saveProject } from "@/app/(app)/projects/actions";
import { applyServerErrors, CheckboxField, FormError, genericFailure, SelectField, TextAreaField, TextField } from "@/components/form/field";
import { useMarginGuard } from "@/components/pricing/margin-guard";
import { Button } from "@/components/ui/button";
import { projectSchema, type ProjectInput } from "@/lib/validation/projects";

export function ProjectForm({
  projectId,
  initial,
  clients,
  canEditMargin,
}: {
  projectId: string | null;
  initial: ProjectInput;
  clients: { id: string; name: string }[];
  canEditMargin: boolean;
}) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ProjectInput>({ resolver: zodResolver(projectSchema), mode: "onTouched", defaultValues: initial });
  const clientId = useWatch({ control: form.control, name: "clientId" });
  const sellPolicy = useWatch({ control: form.control, name: "sellPolicy" });

  const guard = useMarginGuard();
  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await guard.run((ack) => saveProject(projectId, values, ack));
      if (!result.ok) {
        if ("fieldErrors" in result) applyServerErrors<ProjectInput>(form.setError, result.fieldErrors);
        else setFormError(result.formError);
        return;
      }
      toast.success(projectId ? "Project saved" : "Project created");
      router.push(`/projects/${result.id}`);
      router.refresh();
    } catch {
      setFormError(genericFailure);
    }
  });

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate className="grid max-w-3xl gap-6">
        {guard.dialog}
        <fieldset className="grid min-w-0 gap-6 rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-8">
          <legend className="float-left w-full font-heading text-[1.75rem] leading-tight">Project</legend>
          <TextField<ProjectInput> name="name" label="Project Name" maxLength={120} placeholder="For example, Paddington Terrace Renovation" autoComplete="off" />
          <SelectField<ProjectInput>
            name="clientId"
            label="Client"
            placeholder="Choose a client"
            options={[{ value: "new", label: "Add a New Client" }, ...clients.map((c) => ({ value: c.id, label: c.name }))]}
            hint="You can leave this empty and add the client later"
            allowEmpty
          />
          {clientId === "new" ? <TextField<ProjectInput> name="newClientName" label="New Client Name" maxLength={120} autoComplete="off" /> : null}
          <TextField<ProjectInput> name="siteAddress" label="Site Address" maxLength={300} autoComplete="off" />
          <div className="grid gap-6 sm:grid-cols-2">
            <TextField<ProjectInput> name="startDate" label="Start Date" type="date" />
            <TextField<ProjectInput> name="targetDate" label="Target Completion Date" type="date" />
          </div>
        </fieldset>

        <fieldset className="grid min-w-0 gap-6 rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-8">
          <legend className="float-left w-full font-heading text-[1.75rem] leading-tight">Budget</legend>
          <TextField<ProjectInput> name="budget" label="Client Budget (AUD)" tip="project.budget" inputMode="decimal" placeholder="For example, 85000" autoComplete="off" />
          <CheckboxField<ProjectInput> name="gstInclusive" label="This Budget Includes GST" tip="project.gst" />
          <TextField<ProjectInput>
            name="targetMargin"
            label="Target Studio Margin (%)"
            tip="project.margin"
            inputMode="decimal"
            readOnly={!canEditMargin}
            hint={canEditMargin ? "Clients never see this" : "Only a studio admin can change the margin. Clients never see this"}
            autoComplete="off"
          />
          <SelectField<ProjectInput>
            name="sellPolicy"
            label="Client Prices Are"
            tip="project.sellPolicy"
            placeholder="Choose"
            disabled={!canEditMargin}
            options={[
              { value: "retail", label: "The Retail Price" },
              { value: "markup", label: "Your Trade Cost Plus a Markup" },
              { value: "discount", label: "Retail Less a Discount" },
            ]}
          />
          {sellPolicy !== "retail" ? (
            <TextField<ProjectInput> name="sellAdjust" label={sellPolicy === "markup" ? "Markup on Trade Cost (%)" : "Discount Off Retail (%)"} inputMode="decimal" readOnly={!canEditMargin} autoComplete="off" hint={sellPolicy === "markup" ? "For example, 30 means the client pays your cost plus 30%" : "For example, 10 means the client pays 10% under retail"} />
          ) : null}
        </fieldset>

        <fieldset className="grid min-w-0 gap-6 rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-8">
          <legend className="float-left w-full font-heading text-[1.75rem] leading-tight">Brief</legend>
          <TextAreaField<ProjectInput> name="brief" label="Design Brief" rows={5} className="min-h-32" hint="What the client wants, in a few sentences" />
          <TextAreaField<ProjectInput> name="scope" label="Scope of Work" rows={5} className="min-h-32" hint="One item per line" />
          <TextAreaField<ProjectInput> name="constraints" label="Constraints and Must Haves" rows={4} className="min-h-24" hint="One item per line" />
        </fieldset>

        <FormError message={formError} />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-2">
          <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving" : projectId ? "Save Project" : "Create Project"}
          </Button>
          <button type="button" className="text-sm underline underline-offset-4" onClick={() => router.back()}>
            Cancel
          </button>
        </div>
      </form>
    </FormProvider>
  );
}
