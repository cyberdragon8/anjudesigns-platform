"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { removeCustomField, saveCustomField } from "@/app/(app)/projects/[projectId]/schedule/actions";
import { applyServerErrors, CheckboxField, FormError, genericFailure, SelectField, TextAreaField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { ConfirmInline } from "@/components/ui/confirm-inline";
import { audienceLabels, builtInFields, customFieldSchema, fieldKindLabels, fieldKinds, isFieldKind, type CustomFieldInput } from "@/lib/selection/custom-fields";
import { categoryLabel, categoryLabels, itemCategories } from "@/lib/selection/schedule-types";
import { quietLink, textAction } from "./bits";
import { Drawer } from "./drawer";
import { useSchedule } from "./schedule-context";

export type StudioFieldRow = { id: string; key: string; label: string; kind: string; choices: string[]; audiences: string[]; category: string | null };

const kindOptions = fieldKinds.map((k) => ({ value: k, label: fieldKindLabels[k] }));
const categoryOptions = itemCategories.map((c) => ({ value: c, label: categoryLabels[c] }));
const seenBy = (audiences: string[]) => {
  const names = audiences.flatMap((a) => (a in audienceLabels ? [audienceLabels[a as keyof typeof audienceLabels]] : []));
  return names.length ? `Studio, ${names.join(", ")}` : "Studio only";
};

function FieldForm({ field, onDone }: { field: StudioFieldRow | null; onDone: () => void }) {
  const { refresh } = useSchedule();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CustomFieldInput>({
    resolver: zodResolver(customFieldSchema),
    mode: "onTouched",
    defaultValues: field
      ? { label: field.label, kind: isFieldKind(field.kind) ? field.kind : "text", choices: field.choices.join("\n"), category: field.category ?? "", client: field.audiences.includes("client"), supplier: field.audiences.includes("supplier"), trade: field.audiences.includes("trade") }
      : { label: "", kind: "text", choices: "", category: "", client: false, supplier: false, trade: false },
  });
  const kind = useWatch({ control: form.control, name: "kind" });
  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await saveCustomField(field?.id ?? null, values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return "fieldErrors" in result ? applyServerErrors<CustomFieldInput>(form.setError, result.fieldErrors) : setFormError(result.formError);
    toast.success(field ? "Field saved" : "Field added");
    refresh();
    onDone();
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate aria-label={field ? "Edit field" : "Add field"} className="@container grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/[0.08]">
        <div className="grid gap-x-4 gap-y-3 @md:grid-cols-2">
          <TextField<CustomFieldInput> name="label" label="Field Name" maxLength={40} placeholder="For example, Fire Rating" autoComplete="off" autoFocus />
          <SelectField<CustomFieldInput> name="kind" label="Kind of Field" placeholder="Choose a kind" options={kindOptions} />
        </div>
        {kind === "choice" ? <TextAreaField<CustomFieldInput> name="choices" label="Choices" rows={4} hint="One on each line" /> : null}
        <SelectField<CustomFieldInput> name="category" label="Applies To" placeholder="Every Item" allowEmpty options={categoryOptions} hint="Choose a category to show it only on those items" />
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">Who Sees It Besides the Studio</legend>
          <CheckboxField<CustomFieldInput> name="client" label="Client, on the client copy of the schedule" />
          <CheckboxField<CustomFieldInput> name="supplier" label="Supplier" />
          <CheckboxField<CustomFieldInput> name="trade" label="Trade, on the trade copy of the schedule" />
        </fieldset>
        <FormError message={formError} />
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving" : field ? "Save Field" : "Add Field"}
          </Button>
          <button type="button" className={quietLink} onClick={onDone}>
            Cancel
          </button>
        </div>
      </form>
    </FormProvider>
  );
}

/** The studio's own fields for schedule items: add one, change who sees it, or take it out of use. */
export function FieldsManager({ open, onClose, studioFields }: { open: boolean; onClose: () => void; studioFields: StudioFieldRow[] }) {
  const { refresh } = useSchedule();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const categories = [...new Set(builtInFields.map((f) => f.category))].filter(Boolean) as string[];
  return (
    <Drawer open={open} onClose={onClose} eyebrow="Schedule" title="Custom Fields" description="Extra details your studio records on schedule items. They are shared by every project.">
      <div className="grid gap-6">
        <section aria-label="Your fields" className="grid gap-3">
          {studioFields.length ? (
            <ul className="divide-y divide-border/70 overflow-hidden rounded-xl bg-card ring-1 ring-foreground/[0.06]">
              {studioFields.map((f) =>
                editing === f.id ? (
                  <li key={f.id} className="p-2">
                    <FieldForm field={f} onDone={() => setEditing(null)} />
                  </li>
                ) : (
                  <li key={f.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
                    <div className="min-w-0 text-sm">
                      <p className="font-medium">{f.label}</p>
                      <p className="text-[13px] text-muted-foreground">
                        {isFieldKind(f.kind) ? fieldKindLabels[f.kind] : "Text"}, {categoryLabel(f.category) ? `${categoryLabel(f.category)} items` : "every item"}. Seen by: {seenBy(f.audiences)}.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4">
                      <button type="button" className={quietLink} aria-label={`Edit the field ${f.label}`} onClick={() => setEditing(f.id)}>
                        Edit
                      </button>
                      <ConfirmInline
                        label="Remove"
                        ariaLabel={`Remove the field ${f.label}`}
                        confirmLabel="Confirm Remove"
                        message={`${f.label} comes off every item's form and every view. What was typed is kept in case you add it back.`}
                        onConfirm={async () => {
                          const result = await removeCustomField(f.id).catch(() => null);
                          if (!result?.ok) return void toast.error(result?.formError ?? genericFailure);
                          toast.success("Field removed");
                          refresh();
                        }}
                      />
                    </div>
                  </li>
                ),
              )}
            </ul>
          ) : editing === "new" ? null : (
            <p className="text-sm leading-relaxed text-muted-foreground">Your studio has not added any fields yet. Add one for anything you want on every schedule, such as a fire rating or a warranty period.</p>
          )}
          {editing === "new" ? (
            <FieldForm field={null} onDone={() => setEditing(null)} />
          ) : (
            <div>
              <button type="button" className={textAction} onClick={() => setEditing("new")}>
                Add a Field
              </button>
            </div>
          )}
        </section>

        <section aria-label="Built in specification fields" className="grid gap-2 border-t border-border/70 pt-5">
          <h3 className="font-sans text-sm font-semibold">Built In Specification Fields</h3>
          <p className="text-[13px] text-muted-foreground">These come with an item&apos;s category. Set the category under Details on the item.</p>
          <dl className="grid gap-1.5 text-sm">
            {categories.map((category) => (
              <div key={category} className="grid grid-cols-[6.5rem_1fr] gap-3">
                <dt className="font-medium">{categoryLabel(category)}</dt>
                <dd className="text-muted-foreground">
                  {builtInFields
                    .filter((f) => f.category === category)
                    .map((f) => f.label)
                    .join(", ")}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </Drawer>
  );
}
