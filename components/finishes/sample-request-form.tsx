"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { requestSample } from "@/app/(app)/finishes/actions";
import { applyServerErrors, FormError, genericFailure, SelectField, TextAreaField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { emptySampleRequest, sampleRequestSchema, type SampleRequestInput } from "@/lib/finishes/validation";
import { Sheet } from "./sheet";

type Source = { finishId: string } | { productId: string };

/** Asks for a sample of a finish or a catalogue product. It lands in Requested on the Samples board. */
export function SampleRequestForm({ source, description, projects, onDone, onCancel }: { source: Source; description: string; projects: { id: string; name: string }[]; onDone: () => void; onCancel: () => void }) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SampleRequestInput>({ resolver: zodResolver(sampleRequestSchema), mode: "onTouched", defaultValues: { ...emptySampleRequest, description } });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await requestSample(source, values);
      if (!result.ok) {
        if ("fieldErrors" in result) applyServerErrors<SampleRequestInput>(form.setError, result.fieldErrors);
        else setFormError(result.formError);
        return;
      }
      toast.success("Sample requested");
      onDone();
    } catch {
      setFormError(genericFailure);
    }
  });

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate aria-label="Request a sample" className="@container grid gap-3">
        <TextField<SampleRequestInput> name="description" label="What to Ask For" hint="For example A4 drawdown, 300 by 300 tile or fabric cutting" maxLength={200} autoComplete="off" />
        <div className="grid gap-x-6 gap-y-3 @md:grid-cols-2">
          <TextField<SampleRequestInput> name="quantity" label="Quantity" inputMode="numeric" maxLength={2} autoComplete="off" />
          <TextField<SampleRequestInput> name="dueBackOn" label="Due Back By" type="date" hint="Leave empty if the studio keeps it" />
        </div>
        <SelectField<SampleRequestInput> name="projectId" label="For Project" placeholder="No project" allowEmpty options={projects.map((p) => ({ value: p.id, label: p.name }))} />
        <TextAreaField<SampleRequestInput> name="notes" label="Notes" rows={3} />
        <FormError message={formError} />
        <div className="flex flex-wrap gap-3 border-t border-border/70 pt-5">
          <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Requesting" : "Request Sample"}
          </Button>
          <Button type="button" size="lg" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

/** A button that opens the sample request in a sheet. Used on catalogue products. */
export function RequestSampleButton({ source, description, title, projects }: { source: Source; description: string; title: string; projects: { id: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" className="pointer-coarse:h-11" onClick={() => setOpen(true)}>
        Request a Sample
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} eyebrow="Request a Sample" title={title}>
        <SampleRequestForm
          source={source}
          description={description}
          projects={projects}
          onCancel={() => setOpen(false)}
          onDone={() => {
            setOpen(false);
            router.refresh();
          }}
        />
      </Sheet>
    </>
  );
}
