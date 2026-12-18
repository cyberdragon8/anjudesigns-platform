"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { cancelAgreementRequest, newAgreementVersion, resendAgreement, sendAgreement } from "@/app/(app)/proposals/actions";
import { applyServerErrors, FormError, genericFailure, SelectField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Pill, quietButton } from "@/components/ui/panel";
import type { ProposalState } from "@/lib/leads/pipeline";
import type { Accent } from "@/lib/ui/accents";
import { sendAgreementSchema, type SendAgreementInput } from "@/lib/validation/proposals";

export type DayChoice = { value: string; label: string };

// Sends the saved proposal to the client to read and sign from a private link.
export function SendAgreementForm({ agreementId, defaults, days, disabledReason }: { agreementId: string; defaults: { name: string; email: string; days: string }; days: DayChoice[]; disabledReason: string | null }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SendAgreementInput>({ resolver: zodResolver(sendAgreementSchema), mode: "onTouched", defaultValues: defaults });
  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await sendAgreement(agreementId, values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return "fieldErrors" in result ? applyServerErrors<SendAgreementInput>(form.setError, result.fieldErrors) : setFormError(result.formError);
    toast.success(result.emailed ? "Sent for signature" : "Saved, but the email could not be sent. Use Resend to try again.");
    router.refresh();
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label="Send for signature" className="grid gap-x-5 gap-y-1 sm:grid-cols-2">
        <TextField<SendAgreementInput> name="name" label="Who Signs" maxLength={120} autoComplete="off" />
        <TextField<SendAgreementInput> name="email" label="Their Email" type="email" inputMode="email" autoComplete="off" />
        <SelectField<SendAgreementInput> name="days" label="Link Expires After" placeholder="Choose" options={days} />
        <div className="grid gap-3 sm:col-span-2">
          <FormError message={formError} />
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" size="lg" disabled={form.formState.isSubmitting || Boolean(disabledReason)}>
              {form.formState.isSubmitting ? "Sending" : "Send for Signature"}
            </Button>
            {disabledReason ? <p className="text-sm text-muted-foreground">{disabledReason}</p> : null}
          </div>
        </div>
      </form>
    </FormProvider>
  );
}

export type AgreementRequestRow = {
  id: string;
  recipient: string;
  email: string;
  state: ProposalState | "cancelled";
  label: string;
  tone: "neutral" | "brand" | "good" | "warn" | Accent;
  detail: string;
  note: string | null;
  open: boolean;
};

export function AgreementRequests({ rows, days, defaultDays }: { rows: AgreementRequestRow[]; days: DayChoice[]; defaultDays: string }) {
  return (
    <ul aria-label="Signing requests" className="divide-y divide-border/70">
      {rows.map((row) => (
        <RequestItem key={row.id} row={row} days={days} defaultDays={defaultDays} />
      ))}
    </ul>
  );
}

function RequestItem({ row, days, defaultDays }: { row: AgreementRequestRow; days: DayChoice[]; defaultDays: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"cancel" | "resend" | null>(null);
  const [mode, setMode] = useState<"idle" | "cancel" | "resend">("idle");
  const [resendDays, setResendDays] = useState(defaultDays);
  const [error, setError] = useState<string | null>(null);
  const run = async (what: "cancel" | "resend") => {
    setBusy(what);
    setError(null);
    const result = await (what === "cancel" ? cancelAgreementRequest(row.id) : resendAgreement(row.id, { days: resendDays })).catch(() => null);
    setBusy(null);
    if (!result) return setError(genericFailure);
    if (!result.ok) return setError("formError" in result ? result.formError : "Choose how long the new link lasts.");
    setMode("idle");
    toast.success(what === "cancel" ? "Request cancelled. The proposal can be edited again." : "Sent again with a new link. The old link no longer works.");
    router.refresh();
  };
  return (
    <li className="grid gap-3 px-6 py-5 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{row.recipient}</span>
            <span className="text-sm text-muted-foreground">{row.email}</span>
            <Pill tone={row.tone}>{row.label}</Pill>
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{row.detail}</p>
          {row.note ? <p className="mt-1 text-sm">&ldquo;{row.note}&rdquo;</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link href={`/portal/signatures/${row.id}`} className={quietButton}>
            {row.state === "signed" ? "View Certificate" : "View as Client"}
          </Link>
          {row.open && mode === "idle" ? (
            <>
              <button type="button" className={quietButton} onClick={() => setMode("resend")} aria-label={`Resend to ${row.recipient}`}>
                Resend
              </button>
              <button type="button" className={quietButton} onClick={() => setMode("cancel")} aria-label={`Cancel request to ${row.recipient}`}>
                Cancel
              </button>
            </>
          ) : null}
        </div>
      </div>
      {mode === "resend" ? (
        <div className="flex flex-wrap items-end gap-3 rounded-xl bg-background/60 p-4 ring-1 ring-foreground/[0.06]">
          <label className="grid gap-1 text-sm">
            <span className="font-medium">New Link Expires After</span>
            <select value={resendDays} onChange={(e) => setResendDays(e.target.value)} className="h-11 rounded-xl border border-input bg-card px-3.5 text-sm">
              {days.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          <Button type="button" disabled={busy !== null} onClick={() => run("resend")}>
            {busy === "resend" ? "Sending" : "Send a New Link"}
          </Button>
          <button type="button" className="min-h-11 px-2 text-sm underline underline-offset-4" onClick={() => setMode("idle")}>
            Not Now
          </button>
          <p className="basis-full text-sm text-muted-foreground">The link they already have stops working straight away.</p>
        </div>
      ) : null}
      {mode === "cancel" ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm">The link stops working and the proposal can be edited again.</p>
          <Button type="button" variant="destructive" disabled={busy !== null} onClick={() => run("cancel")}>
            {busy === "cancel" ? "Cancelling" : "Confirm Cancel"}
          </Button>
          <button type="button" className="min-h-11 px-2 text-sm underline underline-offset-4" onClick={() => setMode("idle")}>
            Keep It
          </button>
        </div>
      ) : null}
      <FormError message={error} />
    </li>
  );
}

export function NewVersionButton({ agreementId, label = "Write a New Version" }: { agreementId: string; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="grid gap-2">
      <div>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            const result = await newAgreementVersion(agreementId).catch(() => null);
            setBusy(false);
            if (!result) return setError(genericFailure);
            if (!result.ok) return setError(result.formError);
            toast.success("New version started from this one");
            router.push(`/proposals/${result.id}`);
          }}
        >
          {busy ? "Copying" : label}
        </Button>
      </div>
      <FormError message={error} />
    </div>
  );
}
