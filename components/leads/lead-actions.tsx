"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { deleteLead, markLeadLost, markLeadSigned, reopenLead, startProjectFromLead } from "@/app/(app)/leads/actions";
import { startAgreement } from "@/app/(app)/proposals/actions";
import { applyServerErrors, FormError, genericFailure, SelectField, TextAreaField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { dangerOutline, dangerSolid, quietButton } from "@/components/ui/panel";
import type { LeadStatus } from "@/lib/leads/pipeline";
import { proposalTypeLabels, proposalTypes, type ProposalType } from "@/lib/proposals/types";
import { lostReasons, lostSchema, type LostInput } from "@/lib/validation/leads";
import { startAgreementSchema, type StartAgreementInput } from "@/lib/validation/proposals";

const typeOptions = proposalTypes.map((t) => ({ value: t, label: proposalTypeLabels[t] }));

// Starts an interior design agreement for a lead or project. AI drafts the scope, then the builder opens.
export function StartProposal({ target, defaultType, label = "Write the Proposal" }: { target: { leadId: string } | { projectId: string }; defaultType: ProposalType | null; label?: string }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<StartAgreementInput>({ resolver: zodResolver(startAgreementSchema), mode: "onTouched", defaultValues: { type: defaultType ?? "furniture_styling", notes: "" } });
  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await startAgreement(target, values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return "fieldErrors" in result ? applyServerErrors<StartAgreementInput>(form.setError, result.fieldErrors) : setFormError(result.formError);
    toast.success(result.drafted ? "Proposal drafted. Read it through and edit anything." : "Proposal started from your standard wording.");
    router.push(`/proposals/${result.id}`);
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label="Start a proposal" className="grid gap-3">
        <div className="grid gap-x-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <SelectField<StartAgreementInput> name="type" label="Proposal Type" placeholder="Choose" options={typeOptions} />
          <TextField<StartAgreementInput> name="notes" label="Anything Else for the Draft" maxLength={4000} autoComplete="off" hint="Optional. The lead's notes, rooms and budget are used already" />
        </div>
        <FormError message={formError} />
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Drafting" : label}
          </Button>
          {form.formState.isSubmitting ? (
            <p role="status" className="text-sm text-muted-foreground">
              The scope is being drafted. This can take up to a minute.
            </p>
          ) : null}
        </div>
      </form>
    </FormProvider>
  );
}

// Lost, reopen and signed on paper.
export function LeadStageControls({ leadId, status, lostReason }: { leadId: string; status: LeadStatus; lostReason: string | null }) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "lost" | "signed">("idle");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<LostInput>({ resolver: zodResolver(lostSchema), mode: "onTouched", defaultValues: { reason: "", detail: "" } as unknown as LostInput });

  const run = async (action: () => Promise<{ ok: boolean; formError?: string } | { ok: false; fieldErrors: Record<string, string[] | undefined> }>, done: string) => {
    setBusy(true);
    setError(null);
    const result = await action().catch(() => null);
    setBusy(false);
    if (!result) return setError(genericFailure);
    if (!result.ok) return setError("formError" in result && result.formError ? result.formError : "Check the reason and try again.");
    toast.success(done);
    setMode("idle");
    router.refresh();
  };

  const lost = form.handleSubmit((values) => run(() => markLeadLost(leadId, values), "Marked as lost"));

  if (status === "lost") {
    return (
      <div className="grid gap-3">
        <p className="text-sm leading-relaxed text-muted-foreground">{lostReason ? `Lost: ${lostReason}.` : "Marked as lost."} Reopen it if they come back.</p>
        <div>
          <Button type="button" variant="outline" disabled={busy} onClick={() => run(() => reopenLead(leadId), "Lead reopened")}>
            {busy ? "Reopening" : "Reopen Lead"}
          </Button>
        </div>
        <FormError message={error} />
      </div>
    );
  }
  if (status === "signed") return <p className="text-sm leading-relaxed text-muted-foreground">Signed. This lead is now a client.</p>;

  if (mode === "lost") {
    return (
      <FormProvider {...form}>
        <form onSubmit={lost} noValidate aria-label="Mark as lost" className="grid gap-2">
          <SelectField<LostInput> name="reason" label="Why Was It Lost" placeholder="Choose a reason" options={lostReasons} />
          <TextAreaField<LostInput> name="detail" label="Detail" rows={2} hint="Optional" />
          <FormError message={error} />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="destructive" disabled={busy}>
              {busy ? "Saving" : "Mark as Lost"}
            </Button>
            <button type="button" className="min-h-11 px-2 text-sm underline underline-offset-4" onClick={() => setMode("idle")}>
              Keep It Open
            </button>
          </div>
        </form>
      </FormProvider>
    );
  }
  if (mode === "signed") {
    return (
      <div className="grid gap-3">
        <p className="text-sm leading-relaxed">Use this when the client signed on paper or by email. Anything still out for signature is withdrawn, then you can start the project.</p>
        <FormError message={error} />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" disabled={busy} onClick={() => run(() => markLeadSigned(leadId), "Marked as signed")}>
            {busy ? "Saving" : "Confirm Signed"}
          </Button>
          <button type="button" className="min-h-11 px-2 text-sm underline underline-offset-4" onClick={() => setMode("idle")}>
            Not Yet
          </button>
        </div>
      </div>
    );
  }
  return (
    <div data-guide="leads.actions" className="flex flex-wrap gap-3">
      <button type="button" className={quietButton} onClick={() => setMode("signed")}>
        Signed Elsewhere
      </button>
      <button type="button" className={quietButton} onClick={() => setMode("lost")}>
        Mark as Lost
      </button>
    </div>
  );
}

// Turns a signed lead into a client and a project, for one signed on paper or one whose setup did not finish.
export function StartProject({ leadId, contact, canInvite, hasFee }: { leadId: string; contact: string; canInvite: boolean; hasFee: boolean }) {
  const router = useRouter();
  const inviteId = useId();
  const depositId = useId();
  const [invite, setInvite] = useState(canInvite);
  const [deposit, setDeposit] = useState(hasFee);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = async () => {
    setBusy(true);
    setError(null);
    const result = await startProjectFromLead(leadId, { invitePortal: invite, depositInvoice: deposit }).catch(() => null);
    setBusy(false);
    if (!result) return setError(genericFailure);
    if (!result.ok) return setError("formError" in result ? result.formError : genericFailure);
    toast.success("Project started");
    router.push(`/projects/${result.projectId}`);
  };
  return (
    <div className="grid gap-4">
      <div className="grid gap-2 text-sm">
        <label htmlFor={inviteId} className="flex min-h-11 items-start gap-3">
          <input id={inviteId} type="checkbox" className="mt-0.5 size-4 accent-[var(--foreground)]" checked={invite} disabled={!canInvite} onChange={(e) => setInvite(e.target.checked)} />
          <span>{canInvite ? `Invite ${contact} to the client portal` : "Add an email to invite them to the client portal"}</span>
        </label>
        <label htmlFor={depositId} className="flex min-h-11 items-start gap-3">
          <input id={depositId} type="checkbox" className="mt-0.5 size-4 accent-[var(--foreground)]" checked={deposit} disabled={!hasFee} onChange={(e) => setDeposit(e.target.checked)} />
          <span>{hasFee ? "Create the design fee deposit invoice as a draft" : "No proposal with a fee, so no deposit invoice"}</span>
        </label>
      </div>
      <FormError message={error} />
      <div>
        <Button type="button" size="lg" disabled={busy} onClick={start}>
          {busy ? "Starting" : "Start the Project"}
        </Button>
      </div>
    </div>
  );
}

export function DeleteLead({ leadId, name }: { leadId: string; name: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!confirming)
    return (
      <button type="button" className={dangerOutline} onClick={() => setConfirming(true)}>
        Delete Lead
      </button>
    );
  return (
    <div className="grid gap-3">
      <p className="text-sm">{name} and their proposals will be deleted. This cannot be undone.</p>
      <FormError message={error} />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={dangerSolid}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const result = await deleteLead(leadId).catch(() => null);
            setBusy(false);
            if (!result?.ok) return setError(result && "formError" in result ? result.formError : genericFailure);
            toast.success("Lead deleted");
            router.push("/leads");
          }}
        >
          {busy ? "Deleting" : "Confirm Delete"}
        </button>
        <button type="button" className="min-h-11 px-2 text-sm underline underline-offset-4" onClick={() => setConfirming(false)}>
          Keep It
        </button>
      </div>
    </div>
  );
}
