"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { deleteItem, retryAnalysis, updateItem } from "@/app/(app)/projects/inspiration-actions";
import { CheckboxField, FormError, genericFailure, SelectField, TextAreaField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { itemSchema, type ItemInput } from "@/lib/validation/inspiration";

// Refreshes the page every few seconds while images are still being looked at.
export function PendingWatcher() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}

export function RetryAnalysisButton({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      disabled={pending}
      className="underline underline-offset-4 disabled:text-muted-foreground"
      onClick={async () => {
        setPending(true);
        await retryAnalysis(projectId).catch(() => null);
        router.refresh();
        setPending(false);
      }}
    >
      {pending ? "Starting" : "Try Again"}
    </button>
  );
}

export function ItemForm({ projectId, itemId, rooms, initial, backHref }: { projectId: string; itemId: string; rooms: { id: string; name: string }[]; initial: ItemInput; backHref: string }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const form = useForm<ItemInput>({ resolver: zodResolver(itemSchema), mode: "onTouched", defaultValues: initial });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await updateItem(projectId, itemId, values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return setFormError("formError" in result ? result.formError : "Check the fields above.");
    form.reset(values);
    toast.success("Saved");
    router.refresh();
  });

  async function remove() {
    const result = await deleteItem(projectId, itemId).catch(() => null);
    if (!result?.ok) return setFormError(result?.formError ?? genericFailure);
    toast.success("Image removed");
    router.push(backHref);
    router.refresh();
  }

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate aria-label="Image details" className="grid gap-5">
        <SelectField<ItemInput> name="roomId" label="For" tip="inspiration.room" placeholder="Whole Project" allowEmpty options={rooms.map((r) => ({ value: r.id, label: r.name }))} />
        <TextAreaField<ItemInput> name="note" label="Your Note" rows={3} hint="What you like about it, or what to take from it" />
        <CheckboxField<ItemInput> name="onMoodboard" label="Show on the Moodboard" tip="inspiration.moodboard" />
        <FormError message={formError} />
        <div className="flex flex-wrap items-center gap-5 border-t border-border/70 pt-5">
          <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isDirty}>
            {form.formState.isSubmitting ? "Saving" : "Save"}
          </Button>
          {confirming ? (
            <>
              <button type="button" className="text-sm font-medium text-destructive underline underline-offset-4" onClick={remove}>
                Confirm Remove
              </button>
              <button type="button" className="text-sm underline underline-offset-4" onClick={() => setConfirming(false)}>
                Keep
              </button>
            </>
          ) : (
            <button type="button" className="text-sm underline underline-offset-4" onClick={() => setConfirming(true)}>
              Remove Image
            </button>
          )}
        </div>
      </form>
    </FormProvider>
  );
}
