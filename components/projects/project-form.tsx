"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { saveProject } from "@/app/(app)/projects/actions";
import { applyTemplate } from "@/app/(app)/projects/task-actions";
import { applyServerErrors, CheckboxField, FormError, genericFailure, SelectField, TextAreaField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { projectSchema, type ProjectInput } from "@/lib/validation/projects";

export function ProjectForm({
  projectId,
  initial,
  clients,
  canEditMargin,
  templates,
}: {
  projectId: string | null;
  initial: ProjectInput;
  clients: { id: string; name: string }[];
  canEditMargin: boolean;
  /** The studio's project templates, offered when creating a project. */
  templates?: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [templateId, setTemplateId] = useState("");
  const form = useForm<ProjectInput>({ resolver: zodResolver(projectSchema), mode: "onTouched", defaultValues: initial });
  const clientId = useWatch({ control: form.control, name: "clientId" });
  const sellPolicy = useWatch({ control: form.control, name: "sellPolicy" });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await saveProject(projectId, values);
      if (!result.ok) {
        if ("fieldErrors" in result) applyServerErrors<ProjectInput>(form.setError, result.fieldErrors);
        else setFormError(result.formError);
        return;
      }
      // The project exists by now, so a template that cannot be added never loses it. Tasks can be added later from the Tasks tab.
      const planned = !projectId && templateId ? await applyTemplate(result.id, templateId).catch(() => null) : null;
      if (!projectId && templateId && !planned?.ok) toast.error("The project was created, but the template could not be added. Add it from the Tasks tab.");
      toast.success(projectId ? "Project saved" : planned?.ok ? `Project created with ${planned.added} tasks` : "Project created");
      router.push(`/projects/${result.id}`);
      router.refresh();
    } catch {
      setFormError(genericFailure);
    }
  });

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate className="grid max-w-3xl gap-6">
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
          {!projectId && templates?.length ? (
            <div className="grid gap-1">
              <label htmlFor="project-template" className="flex min-h-6 items-center text-sm font-medium">
                Project Template
              </label>
              <select id="project-template" value={templateId} className="h-11 w-full rounded-xl border border-input bg-card px-3.5 text-sm" aria-describedby="project-template-hint" onChange={(e) => setTemplateId(e.target.value)}>
                <option value="">No Template</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <p id="project-template-hint" className="min-h-[1.125rem] text-[13px] text-muted-foreground">
                Optional. Adds the template&rsquo;s phases and tasks, with due dates counted from the start date
              </p>
            </div>
          ) : null}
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
