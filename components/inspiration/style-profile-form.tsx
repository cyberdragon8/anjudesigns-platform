"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { draftProfile, saveProfile } from "@/app/(app)/projects/inspiration-actions";
import { applyServerErrors, FormError, genericFailure, TextAreaField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { profileSchema, profileToForm, type ProfileInput } from "@/lib/validation/inspiration";

export function StyleProfileForm({ projectId, roomId, initial, hasSaved }: { projectId: string; roomId: string; initial: ProfileInput; hasSaved: boolean }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [drafting, setDrafting] = useState(false);
  const form = useForm<ProfileInput>({ resolver: zodResolver(profileSchema), mode: "onTouched", defaultValues: initial });
  const { isSubmitting, isDirty } = form.formState;

  async function draft() {
    setFormError(null);
    setNotice(null);
    setDrafting(true);
    const result = await draftProfile(projectId, roomId).catch(() => null);
    setDrafting(false);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return setFormError(result.formError);
    const values = profileToForm(result.content);
    for (const key of Object.keys(values) as (keyof ProfileInput)[]) form.setValue(key, values[key], { shouldDirty: true, shouldValidate: true });
    setNotice(`Drafted by AI from the brief and ${result.imagesUsed === 1 ? "1 image" : `${result.imagesUsed} images`}. Check it, change anything you like, then save.`);
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await saveProfile(projectId, roomId, values);
      if (!result.ok) {
        if ("fieldErrors" in result) applyServerErrors<ProfileInput>(form.setError, result.fieldErrors);
        else setFormError(result.formError);
        return;
      }
      form.reset(values);
      setNotice(null);
      toast.success("Style profile saved");
      router.refresh();
    } catch {
      setFormError(genericFailure);
    }
  });

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate aria-label="Style profile" className="grid max-w-4xl gap-5">
        <div className="flex flex-wrap items-center gap-4">
          <Button type="button" variant="outline" onClick={draft} disabled={drafting || isSubmitting}>
            {drafting ? "Drafting" : hasSaved ? "Redraft From Inspiration" : "Draft From Inspiration"}
          </Button>
          {drafting ? (
            <p role="status" className="text-sm text-muted-foreground">
              This can take up to a minute.
            </p>
          ) : null}
        </div>
        {notice ? (
          <p role="status" className="rounded-2xl bg-brand/10 px-5 py-4 text-sm leading-relaxed">
            {notice}
          </p>
        ) : null}
        <TextAreaField<ProfileInput> name="summary" label="Design Direction" tip="profile.summary" rows={5} className="min-h-32" />
        <div className="grid gap-6 sm:grid-cols-2">
          <TextAreaField<ProfileInput> name="keywords" label="Style Keywords" rows={5} className="min-h-28" hint="One per line" />
          <TextAreaField<ProfileInput> name="palette" label="Colour Palette" tip="profile.palette" rows={5} className="min-h-28" hint="One per line, like #e8dfd0 Warm Sand" spellCheck={false} />
          <TextAreaField<ProfileInput> name="materials" label="Materials and Finishes" rows={5} className="min-h-28" hint="One per line" />
          <TextAreaField<ProfileInput> name="avoid" label="Things to Avoid" tip="profile.avoid" rows={5} className="min-h-28" hint="One per line" />
        </div>
        <FormError message={formError} />
        <div className="flex flex-wrap items-center gap-4 border-t border-border/70 pt-5">
          <Button type="submit" size="lg" disabled={isSubmitting || !isDirty}>
            {isSubmitting ? "Saving" : "Save Style Profile"}
          </Button>
          {isDirty ? <p className="text-sm text-muted-foreground">You have unsaved changes.</p> : null}
        </div>
      </form>
    </FormProvider>
  );
}
