"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { cancelSignature, resendSignature, sendForSignature } from "@/app/(app)/projects/signature-actions";
import { applyServerErrors, FormError, genericFailure, SelectField } from "@/components/form/field";
import { useMarginGuard } from "@/components/pricing/margin-guard";
import { Button } from "@/components/ui/button";
import { Pill, quietButton } from "@/components/ui/panel";
import { sendForSignatureSchema, signingDays, type SendForSignatureInput } from "@/lib/validation/signatures";

export type RequestRow = {
  id: string;
  label: string;
  tone: "neutral" | "brand" | "good" | "warn";
  state: "sent" | "signed" | "declined" | "cancelled" | "expired";
  recipient: string;
  detail: string;
  note: string | null;
};

export function SendForSignature({ projectId, kind, targetId, recipients }: { projectId: string; kind: "proposal" | "presentation" | "variation"; targetId: string; recipients: { email: string; name: string }[] }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SendForSignatureInput>({ resolver: zodResolver(sendForSignatureSchema), mode: "onTouched", defaultValues: { recipient: recipients.length === 1 ? recipients[0].email : "", days: "14" } });
  const guard = useMarginGuard();
  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await guard.run((ack) => sendForSignature(projectId, kind, targetId, values, ack)).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) {
      if ("fieldErrors" in result) applyServerErrors<SendForSignatureInput>(form.setError, result.fieldErrors);
      else setFormError(result.formError);
      return;
    }
    toast.success(result.emailed ? "Sent for signature" : "Saved, but the email could not be sent. Use Resend to try again.");
    router.refresh();
  });

  if (!recipients.length) {
    return (
      <p className="max-w-2xl text-muted-foreground">
        Invite the client to this project first, from{" "}
        <Link href={`/projects/${projectId}/presentations`} className="underline underline-offset-4">
          Presentations
        </Link>
        , or add an email to the project&apos;s client. Then send this for signature.
      </p>
    );
  }
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label="Send for signature" className="grid max-w-3xl gap-x-6 gap-y-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <SelectField<SendForSignatureInput> name="recipient" label="Who Signs" placeholder="Choose a person" options={recipients.map((r) => ({ value: r.email, label: `${r.name}, ${r.email}` }))} />
        <SelectField<SendForSignatureInput> name="days" label="Time to Sign" placeholder="Choose" options={signingDays} />
        <div className="grid gap-3 sm:col-span-2">
          {guard.dialog}
          <FormError message={formError} />
          <div>
            <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Sending" : "Send for Signature"}
            </Button>
          </div>
        </div>
      </form>
    </FormProvider>
  );
}

export function RequestList({ rows }: { rows: RequestRow[] }) {
  return (
    <ul aria-label="Signature requests" className="divide-y divide-border/70">
      {rows.map((row) => (
        <RequestItem key={row.id} row={row} />
      ))}
    </ul>
  );
}

function RequestItem({ row }: { row: RequestRow }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"cancel" | "resend" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (what: "cancel" | "resend") => {
    setBusy(what);
    setError(null);
    const result = await (what === "cancel" ? cancelSignature(row.id) : resendSignature(row.id)).catch(() => null);
    setBusy(null);
    setConfirming(false);
    if (!result) return setError(genericFailure);
    if (!result.ok) return setError(result.formError);
    toast.success(what === "cancel" ? "Request cancelled" : "Sent again with a new link");
    router.refresh();
  };
  const open = row.state === "sent" || row.state === "expired";
  return (
    <li className="grid gap-3 px-6 py-5 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{row.recipient}</span> <Pill tone={row.tone}>{row.label}</Pill>
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{row.detail}</p>
          {row.note ? <p className="mt-1 text-sm">&ldquo;{row.note}&rdquo;</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link href={`/portal/signatures/${row.id}`} className={quietButton}>
            {row.state === "signed" ? "View Certificate" : "View"}
          </Link>
          {open ? (
            <button type="button" className={quietButton} disabled={busy !== null} onClick={() => run("resend")} aria-label={`Resend to ${row.recipient}`}>
              {busy === "resend" ? "Sending" : "Resend"}
            </button>
          ) : null}
          {row.state === "sent" ? (
            confirming ? (
              <>
                <Button type="button" variant="destructive" disabled={busy !== null} onClick={() => run("cancel")}>
                  {busy === "cancel" ? "Cancelling" : "Confirm Cancel"}
                </Button>
                <button type="button" className="min-h-11 px-2 text-sm underline underline-offset-4" onClick={() => setConfirming(false)}>
                  Keep It
                </button>
              </>
            ) : (
              <button type="button" className={quietButton} disabled={busy !== null} onClick={() => setConfirming(true)} aria-label={`Cancel request to ${row.recipient}`}>
                Cancel
              </button>
            )
          ) : null}
        </div>
      </div>
      <FormError message={error} />
    </li>
  );
}
