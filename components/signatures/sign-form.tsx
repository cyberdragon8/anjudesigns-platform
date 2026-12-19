"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { declineDocument, signDocument } from "@/app/sign/actions";
import { applyServerErrors, FormError, genericFailure, TextAreaField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { quietButton } from "@/components/ui/panel";
import { ACCEPT_TERMS_TEXT, AGREEMENT_TEXT } from "@/lib/signatures/document";
import { declineSchema, signSchema, type DeclineInput, type SignInput } from "@/lib/validation/signatures";
import { SignaturePad } from "./signature-pad";

type Ref = { token: string } | { requestId: string };

// An agreement asks the signer to accept its terms, and its button says Sign and Accept.
export function SignForm({ signRef, suggestedName, agreement = false }: { signRef: Ref; suggestedName: string; agreement?: boolean }) {
  const router = useRouter();
  const agreeId = useId();
  const [formError, setFormError] = useState<string | null>(null);
  const [declining, setDeclining] = useState(false);
  const form = useForm<SignInput>({ resolver: zodResolver(signSchema), mode: "onTouched", defaultValues: { typedName: suggestedName, agreed: false as unknown as true, drawnSignature: "" } });
  const agreeError = form.formState.errors.agreed?.message;

  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await signDocument(signRef, values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) {
      if ("fieldErrors" in result) applyServerErrors<SignInput>(form.setError, result.fieldErrors);
      else setFormError(result.formError);
      return;
    }
    router.refresh();
  });

  if (declining) return <DeclineForm signRef={signRef} onBack={() => setDeclining(false)} />;

  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label="Sign this document" className="grid gap-5">
        <TextField<SignInput> name="typedName" label="Your Full Name" autoComplete="name" maxLength={120} className="h-12 text-base" hint="Type your name as you would sign it" />
        <SignaturePad onChange={(value) => form.setValue("drawnSignature", value, { shouldDirty: true })} />
        <div className="grid gap-1.5">
          <label htmlFor={agreeId} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl bg-background/60 p-4 ring-1 ring-foreground/[0.08]">
            <input id={agreeId} type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--foreground)]" aria-invalid={agreeError ? true : undefined} aria-describedby={agreeError ? `${agreeId}-error` : undefined} {...form.register("agreed")} />
            <span className="leading-relaxed">
              <span className="font-medium">{agreement ? "I Have Read and Accept the Terms." : "I Agree to These Terms."}</span> <span className="text-muted-foreground">{agreement ? ACCEPT_TERMS_TEXT : AGREEMENT_TEXT}</span>
            </span>
          </label>
          {agreeError ? (
            <p id={`${agreeId}-error`} role="alert" className="text-sm font-medium text-destructive">
              {agreeError}
            </p>
          ) : null}
        </div>
        <FormError message={formError} />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-border/70 pt-5">
          <Button type="submit" size="lg" className="min-w-36" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Signing" : agreement ? "Sign and Accept" : "Sign"}
          </Button>
          <button type="button" className={quietButton} onClick={() => setDeclining(true)}>
            Decline to Sign
          </button>
        </div>
      </form>
    </FormProvider>
  );
}

function DeclineForm({ signRef, onBack }: { signRef: Ref; onBack: () => void }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<DeclineInput>({ resolver: zodResolver(declineSchema), mode: "onTouched", defaultValues: { reason: "" } });
  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await declineDocument(signRef, values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) {
      if ("fieldErrors" in result) applyServerErrors<DeclineInput>(form.setError, result.fieldErrors);
      else setFormError(result.formError);
      return;
    }
    router.refresh();
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label="Decline to sign" className="grid gap-4">
        <TextAreaField<DeclineInput> name="reason" label="What Needs to Change" rows={4} hint="Optional. Your designer will see this." />
        <FormError message={formError} />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Button type="submit" variant="destructive" size="lg" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Sending" : "Decline to Sign"}
          </Button>
          <button type="button" className={quietButton} onClick={onBack}>
            Go Back
          </button>
        </div>
      </form>
    </FormProvider>
  );
}
