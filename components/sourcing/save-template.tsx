"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { saveRoomAsTemplate, saveSchemeAsTemplate } from "@/app/(app)/catalogue/template-actions";
import { Sheet } from "@/components/finishes/sheet";
import { applyServerErrors, FormError, genericFailure, TextAreaField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { templateSchema, type TemplateInput } from "@/lib/validation/sourcing";

type Source = { kind: "room"; projectId: string; roomId: string } | { kind: "scheme"; projectId: string; schemeId: string };

/** The fields a template is described by: a name, the kind of room, style tags and a note. */
export function TemplateFields() {
  return (
    <>
      <TextField<TemplateInput> name="name" label="Template Name" maxLength={80} placeholder="For example, Coastal Master Bedroom" autoComplete="off" />
      <div className="grid gap-x-6 gap-y-3 @md:grid-cols-2">
        <TextField<TemplateInput> name="roomType" label="Kind of Room" maxLength={40} placeholder="For example, Bedroom" autoComplete="off" />
        <TextField<TemplateInput> name="styleTags" label="Style Tags" maxLength={200} hint="Separate with commas, like coastal, relaxed" autoComplete="off" />
      </div>
      <TextAreaField<TemplateInput> name="description" label="Notes" rows={3} maxLength={600} />
    </>
  );
}

/** Saves a room's selections, or a scheme, as a named room template to start other rooms from. */
export function SaveTemplate({ source, suggestedName, label, control }: { source: Source; suggestedName: string; label: string; /** Open and close it from elsewhere, such as a menu. The button is then left out. */ control?: { open: boolean; onOpenChange: (open: boolean) => void } }) {
  const [own, setOwn] = useState(false);
  const open = control ? control.open : own;
  const setOpen = control ? control.onOpenChange : setOwn;
  const [saved, setSaved] = useState<{ id: string; items: number } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<TemplateInput>({ resolver: zodResolver(templateSchema), mode: "onTouched", defaultValues: { name: suggestedName, roomType: "", styleTags: "", description: "" } });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await (source.kind === "room" ? saveRoomAsTemplate(source.projectId, source.roomId, values) : saveSchemeAsTemplate(source.projectId, source.schemeId, values)).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return "fieldErrors" in result ? applyServerErrors<TemplateInput>(form.setError, result.fieldErrors) : setFormError(result.formError);
    setSaved({ id: result.id, items: result.items });
    toast.success("Template saved");
  });

  return (
    <>
      {control ? null : (
        <Button type="button" variant="outline" size="sm" className="pointer-coarse:h-11" aria-label={label} onClick={() => setOpen(true)}>
          Save as a Template
        </Button>
      )}
      <Sheet
        open={open}
        onClose={() => {
          setOpen(false);
          setSaved(null);
        }}
        eyebrow="Room Templates"
        title="Save as a Template"
      >
        {saved ? (
          <div className="grid gap-4">
            <p role="status" className="leading-relaxed">
              Saved with {saved.items === 1 ? "1 item" : `${saved.items} items`}. Apply it to a room in any project from Room Templates.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href={`/catalogue/templates/${saved.id}`} className="inline-flex h-11 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground">
                Open the Template
              </Link>
              <Button type="button" variant="outline" size="lg" className="h-11" onClick={() => setOpen(false)}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <FormProvider {...form}>
            <form onSubmit={onSubmit} noValidate aria-label="Save as a template" className="@container grid gap-3">
              <p className="text-sm leading-relaxed text-muted-foreground">
                {source.kind === "room" ? "Each item in the room is saved with the product selected for it, its quantity and its note." : "Each piece of the scheme is saved with its product and quantity."} Prices are not saved, so a template always uses today&apos;s prices.
              </p>
              <TemplateFields />
              <FormError message={formError} />
              <div className="flex flex-wrap gap-3 border-t border-border/70 pt-5">
                <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting ? "Saving" : "Save Template"}
                </Button>
                <Button type="button" size="lg" variant="outline" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </FormProvider>
        )}
      </Sheet>
    </>
  );
}
