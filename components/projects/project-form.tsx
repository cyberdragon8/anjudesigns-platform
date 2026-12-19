"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { saveProject } from "@/app/(app)/projects/actions";
import { applyTemplate } from "@/app/(app)/projects/task-actions";
import { applyServerErrors, CheckboxField, DateField, genericFailure, SelectField, TextAreaField, TextField } from "@/components/form/field";
import { FormActions, FormPage, FormSection, FormSummary, RowList, Wide } from "@/components/form/form-page";
import { useMarginGuard } from "@/components/pricing/margin-guard";
import { summariseBudget } from "@/lib/pricing/budget";
import { formatMoney, parseMoney } from "@/lib/pricing/money";
import { projectSchema, type ProjectInput } from "@/lib/validation/projects";

const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const isPercent = (value: string) => /^\d{1,2}(\.\d{1,2})?$/.test(value);

/** Whole days from today to a date, counted in the browser's own time zone. */
function daysUntil(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  const now = new Date();
  return Math.round((new Date(y, m - 1, d).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);
}

/** The figures that follow from what is typed, so the budget can be checked before it is saved. */
function ProjectSummary({ control }: { control: ReturnType<typeof useForm<ProjectInput>>["control"] }) {
  const [budget, gstInclusive, targetMargin, startDate, targetDate] = useWatch({ control, name: ["budget", "gstInclusive", "targetMargin", "startDate", "targetDate"] });
  const cents = parseMoney(budget);
  const figures = cents ? summariseBudget({ budgetCents: cents, gstInclusive, targetMarginBps: isPercent(targetMargin) ? Math.round(Number(targetMargin) * 100) : 0, roomBudgets: [] }) : null;
  const days = isDay(targetDate) ? daysUntil(targetDate) : null;
  const length = isDay(startDate) && isDay(targetDate) ? Math.round((Date.parse(targetDate) - Date.parse(startDate)) / 86_400_000) : null;
  const dayWord = (n: number) => `${Math.abs(n).toLocaleString("en-AU")} ${Math.abs(n) === 1 ? "day" : "days"}`;
  return (
    <FormSummary
      title="At a Glance"
      items={[
        { label: "Budget Including GST", value: figures ? formatMoney(figures.incGst) : "Not set" },
        { label: "Budget Before GST", value: figures ? formatMoney(figures.exGst) : "Not set", sub: figures ? `GST ${formatMoney(figures.gst)}` : undefined },
        { label: "Target Margin", value: figures && isPercent(targetMargin) ? formatMoney(figures.targetMargin) : "Not set", sub: figures && isPercent(targetMargin) ? `Leaves ${formatMoney(figures.maxTradeSpend)} to spend at trade` : undefined },
        {
          label: "Target Date",
          value: days === null ? "Not set" : days === 0 ? "Today" : days > 0 ? `In ${dayWord(days)}` : `${dayWord(days)} ago`,
          sub: length !== null && length >= 0 ? `${dayWord(length)} from start to finish` : undefined,
        },
      ]}
      note="Worked out as you type. Clients never see the margin."
    />
  );
}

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
  const form = useForm<ProjectInput>({ resolver: zodResolver(projectSchema), mode: "onTouched", defaultValues: initial });
  const clientId = useWatch({ control: form.control, name: "clientId" });
  const sellPolicy = useWatch({ control: form.control, name: "sellPolicy" });

  // A change to how client prices are worked out can pull a project's margin under the studio's floor. The server
  // answers with a warning instead of saving, and the guard asks for a reason before saving again.
  const guard = useMarginGuard();
  const onSubmit = form.handleSubmit(
    async (values) => {
      setFormError(null);
      try {
        const result = await guard.run((ack) => saveProject(projectId, values, ack));
        if (!result.ok) {
          if ("fieldErrors" in result) applyServerErrors<ProjectInput>(form.setError, result.fieldErrors);
          else setFormError(result.formError);
          return;
        }
        // What was typed is now saved, so leaving the page is no longer a loss.
        form.reset(form.getValues());
        // The project exists by now, so a template that cannot be added never loses it. Tasks can be added later from the Tasks tab.
        const templateId = projectId ? "" : (values.templateId ?? "");
        const planned = templateId ? await applyTemplate(result.id, templateId).catch(() => null) : null;
        if (templateId && !planned?.ok) toast.error("The project was created, but the template could not be added. Add it from the Tasks tab.");
        toast.success(projectId ? "Project saved" : planned?.ok ? `Project created with ${planned.added} tasks` : "Project created");
        router.push(`/projects/${result.id}`);
        router.refresh();
      } catch {
        setFormError(genericFailure);
      }
    },
    () => setFormError(null),
  );

  return (
    <>
      {/* Beside the form, not inside it, so keys pressed in the margin dialog never save or cancel the form. */}
      {guard.dialog}
      <FormPage form={form} onSubmit={onSubmit} onCancel={() => router.back()} aside={<ProjectSummary control={form.control} />}>
        <FormSection title="Project and Client" description="What the project is called, who it is for and where it is.">
          <Wide>
            <TextField<ProjectInput> name="name" label="Project Name" maxLength={120} placeholder="For example, Paddington Terrace Renovation" autoComplete="off" />
          </Wide>
          <SelectField<ProjectInput>
            name="clientId"
            label="Client"
            placeholder="Choose a client"
            options={[{ value: "new", label: "Add a New Client" }, ...clients.map((c) => ({ value: c.id, label: c.name }))]}
            hint="You can leave this empty and add the client later"
            allowEmpty
          />
          {clientId === "new" ? <TextField<ProjectInput> name="newClientName" label="New Client Name" maxLength={120} autoComplete="off" hint="Their email and phone can be added on the client's page" /> : null}
          <Wide>
            <TextField<ProjectInput> name="siteAddress" label="Site Address" maxLength={300} autoComplete="off" placeholder="Street, suburb, state and postcode" />
          </Wide>
          {!projectId && templates?.length ? (
            <SelectField<ProjectInput>
              name="templateId"
              label="Project Template"
              placeholder="No Template"
              options={templates.map((t) => ({ value: t.id, label: t.name }))}
              hint="Optional. Adds the template's phases and tasks, with due dates counted from the start date"
              allowEmpty
            />
          ) : null}
        </FormSection>

        <FormSection title="Dates" description="When work starts and when the client expects it finished.">
          <DateField<ProjectInput> name="startDate" label="Start Date" />
          <DateField<ProjectInput> name="targetDate" label="Target Completion Date" />
        </FormSection>

        <FormSection title="Budget and Pricing" description="What the client has to spend, and how their prices and your margin are worked out.">
          <div className="grid content-start gap-2">
            <TextField<ProjectInput> name="budget" label="Client Budget (AUD)" tip="project.budget" inputMode="decimal" before="$" placeholder="85000" />
            <CheckboxField<ProjectInput> name="gstInclusive" label="This Budget Includes GST" tip="project.gst" />
          </div>
          <TextField<ProjectInput>
            name="targetMargin"
            label="Target Studio Margin (%)"
            tip="project.margin"
            inputMode="decimal"
            after="%"
            readOnly={!canEditMargin}
            hint={canEditMargin ? "Clients never see this" : "Only a studio admin can change the margin. Clients never see this"}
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
            <TextField<ProjectInput> name="sellAdjust" label={sellPolicy === "markup" ? "Markup on Trade Cost (%)" : "Discount Off Retail (%)"} inputMode="decimal" after="%" readOnly={!canEditMargin} hint={sellPolicy === "markup" ? "30 means the client pays your cost plus 30%" : "10 means the client pays 10% under retail"} />
          ) : null}
        </FormSection>

        <FormSection title="Brief" description="What the client wants, in their words or yours." columns={1}>
          <TextAreaField<ProjectInput> name="brief" label="Design Brief" rows={5} className="min-h-32" count={10000} hint="A few sentences is enough to start" />
        </FormSection>

        <FormSection title="Scope and Constraints" description="What is included, and what the design has to work around." columns={1}>
          <RowList<ProjectInput> name="scope" label="Scope of Work" itemName="scope item" placeholder="For example, Living room furniture and styling" hint="Press Enter to add the next one" />
          <RowList<ProjectInput> name="constraints" label="Constraints and Must Haves" itemName="constraint" placeholder="For example, Keep the existing dining table" />
        </FormSection>

        <FormActions submitLabel={projectId ? "Save Project" : "Create Project"} error={formError} />
      </FormPage>
    </>
  );
}
