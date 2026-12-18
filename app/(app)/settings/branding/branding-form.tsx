"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { applyServerErrors, TextField } from "@/components/form/field";
import { FormPage } from "@/components/form/form-page";
import { Button } from "@/components/ui/button";
import { brandingSchema, type BrandingInput } from "@/lib/validation/branding";
import { saveBranding } from "./actions";

const isHex = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v);

export function BrandingForm({ initial, studioName }: { initial: BrandingInput; studioName: string }) {
  const form = useForm<BrandingInput>({ resolver: zodResolver(brandingSchema), mode: "onChange", defaultValues: initial });
  const [primary, accent] = useWatch({ control: form.control, name: ["primaryColor", "accentColor"] });
  const { isSubmitting, isDirty, isValid } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    const result = await saveBranding(values);
    if (!result.ok) {
      applyServerErrors<BrandingInput>(form.setError, result.fieldErrors);
      return;
    }
    form.reset(values);
    toast.success("Branding saved");
  });

  return (
    <FormPage form={form} onSubmit={onSubmit} label="Branding" embedded bodyClassName="gap-10 lg:grid-cols-2">
        <div className="grid content-start gap-6">
          <TextField<BrandingInput> name="primaryColor" label="Primary Colour" tip="branding.primaryColor" hint="6 digit hex value, for example #1a1714" maxLength={7} autoComplete="off" spellCheck={false} />
          <TextField<BrandingInput> name="accentColor" label="Accent Colour" tip="branding.accentColor" hint="6 digit hex value, for example #c4453f" maxLength={7} autoComplete="off" spellCheck={false} />
          <div>
            <Button type="submit" size="lg" disabled={isSubmitting || !isDirty || !isValid}>
              {isSubmitting ? "Saving" : "Save Branding"}
            </Button>
          </div>
        </div>

        <div aria-label="Preview" className="rounded-xl bg-white p-8 ring-1 ring-foreground/[0.08] sm:p-10">
          <p className="eyebrow text-neutral-600">Preview of a Client Presentation</p>
          <p className="mt-6 font-heading text-4xl" style={{ color: isHex(primary) ? primary : undefined }}>
            Living Room Concept
          </p>
          <p className="mt-2 text-sm" style={{ color: isHex(accent) ? accent : undefined }}>
            Prepared by {studioName}
          </p>
          <span className="mt-8 inline-block rounded-full px-5 py-2.5 text-sm font-medium text-white" style={{ backgroundColor: isHex(primary) ? primary : "#1a1714" }}>
            Approve This Room
          </span>
        </div>
    </FormPage>
  );
}
