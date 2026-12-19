"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Check, LayoutTemplate } from "lucide-react";
import Link from "next/link";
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

/**
 * The details of one inspiration image: which room it is for, a note, and whether it shows on the moodboard. Saving
 * shows the result in place: the room it is filed under, a Saved tick for a few seconds, and the room's next step.
 * `nextByRoom` gives each room's next step, such as Propose Schemes for the Lounge.
 */
export function ItemForm({ projectId, itemId, rooms, initial, backHref, nextByRoom = {} }: { projectId: string; itemId: string; rooms: { id: string; name: string }[]; initial: ItemInput; backHref: string; nextByRoom?: Record<string, { action: string; href: string }> }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [saved, setSaved] = useState<ItemInput>(initial);
  const [justSaved, setJustSaved] = useState(false);
  const form = useForm<ItemInput>({ resolver: zodResolver(itemSchema), mode: "onTouched", defaultValues: initial });
  useEffect(() => {
    if (!justSaved) return;
    const timer = setTimeout(() => setJustSaved(false), 4000);
    return () => clearTimeout(timer);
  }, [justSaved]);
  const filedUnder = rooms.find((r) => r.id === saved.roomId)?.name ?? "Whole Project";
  const next = saved.roomId ? nextByRoom[saved.roomId] : undefined;
  const dirty = form.formState.isDirty;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await updateItem(projectId, itemId, values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return setFormError("formError" in result ? result.formError : "Check the fields above.");
    form.reset(values);
    setSaved(values);
    setJustSaved(true);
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
      <form onSubmit={onSubmit} noValidate aria-label="Image details" className="grid gap-1">
        <p className="mb-2 flex items-center gap-2 text-sm text-muted-foreground">
          <LayoutTemplate aria-hidden className="size-4" strokeWidth={1.7} />
          <span>
            For: <span className="font-medium text-foreground">{filedUnder}</span>
          </span>
        </p>
        <SelectField<ItemInput> name="roomId" label="For" tip="inspiration.room" placeholder="Whole Project" allowEmpty options={rooms.map((r) => ({ value: r.id, label: r.name }))} />
        <TextAreaField<ItemInput> name="note" label="Your Note" rows={3} hint="What you like about it, or what to take from it" />
        <CheckboxField<ItemInput> name="onMoodboard" label="Show on the Moodboard" tip="inspiration.moodboard" />
        <FormError message={formError} />
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <Button type="submit" variant={dirty ? "default" : "outline"} disabled={form.formState.isSubmitting || !dirty} className="disabled:opacity-60">
            {form.formState.isSubmitting ? "Saving" : "Save"}
          </Button>
          <span role="status" className="text-[13px]">
            {justSaved && !dirty ? (
              <span className="inline-flex items-center gap-1 font-medium text-foreground">
                <Check aria-hidden className="size-4" strokeWidth={2.4} />
                Saved
              </span>
            ) : !dirty ? (
              <span className="text-muted-foreground">No changes</span>
            ) : null}
          </span>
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
        {next && !dirty ? (
          <p className="mt-4">
            <Link href={next.href} className="inline-flex h-10 items-center gap-2 rounded-lg bg-muted px-4 text-sm font-medium text-foreground ring-1 ring-inset ring-foreground/10 transition-colors hover:bg-card">
              Next: {next.action}
              <ArrowRight aria-hidden className="size-4" strokeWidth={1.8} />
            </Link>
          </p>
        ) : null}
      </form>
    </FormProvider>
  );
}
