"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { addPastedReply, deleteDraftRequest, saveRequestEmail, sendRequest, setLineStatus, setRequestClosed, startOrderFromRequest, startRequest } from "@/app/(app)/projects/order-actions";
import { applyServerErrors, EmailField, FormError, genericFailure, TextAreaField, TextField } from "@/components/form/field";
import { HelpTip } from "@/components/help-tip";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { lineStatusLabels, type LineStatus } from "@/lib/orders/compose";
import { pastedReplySchema, requestEmailSchema, startRequestSchema, type RequestEmailInput } from "@/lib/validation/orders";

const link = "text-sm underline underline-offset-4 disabled:text-muted-foreground disabled:no-underline";

// Starts a draft stock check for one supplier. Nothing is sent until the designer reviews it.
export function StartRequest({ projectId, supplierId, supplierName, hasLocked }: { projectId: string; supplierId: string; supplierName: string; hasLocked: boolean }) {
  const router = useRouter();
  const notesId = useId();
  const [lockedOnly, setLockedOnly] = useState(false);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      noValidate
      aria-label={`Stock check for ${supplierName}`}
      className="grid max-w-2xl gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const checked = startRequestSchema.shape.notes.safeParse(notes);
        if (!checked.success) return setError(checked.error.issues[0]?.message ?? "Check the notes and try again.");
        setError(null);
        setBusy(true);
        const result = await startRequest(projectId, { supplierId, kind: "availability", lockedOnly, notes }).catch(() => null);
        setBusy(false);
        if (!result) return setError(genericFailure);
        if (!result.ok) return setError("formError" in result ? result.formError : "Check the notes and try again.");
        router.push(`/projects/${projectId}/orders/${result.requestId}`);
        router.refresh();
      }}
    >
      <div className="grid gap-1.5">
        <div className="flex min-h-6 items-center gap-1.5">
          <label htmlFor={notesId} className="text-sm font-medium">
            Anything Extra to Ask
          </label>
          <HelpTip tip="order.notes" />
        </div>
        <Textarea id={notesId} rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional. For example, can it be delivered by 20 March?" className="bg-card" />
      </div>
      {hasLocked ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-[var(--foreground)]" checked={lockedOnly} onChange={(e) => setLockedOnly(e.target.checked)} />
          Only Include Locked and Client Approved Items
          <HelpTip tip="order.lockedOnly" />
        </label>
      ) : null}
      <FormError message={error} />
      <div>
        <Button type="submit" variant="outline" disabled={busy}>
          {busy ? "Writing the Email" : "Write a Stock Check Email"}
        </Button>
      </div>
    </form>
  );
}

export function RequestEmailForm({ requestId, projectId, initial, isOrder }: { requestId: string; projectId: string; initial: RequestEmailInput; isOrder: boolean }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const form = useForm<RequestEmailInput>({ resolver: zodResolver(requestEmailSchema), mode: "onTouched", defaultValues: initial });

  const fail = (result: { ok: false; fieldErrors?: Record<string, string[] | undefined>; formError?: string } | null) => {
    if (!result) return setFormError(genericFailure);
    if (result.fieldErrors) applyServerErrors<RequestEmailInput>(form.setError, result.fieldErrors);
    else setFormError(result.formError ?? genericFailure);
  };

  const save = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await saveRequestEmail(requestId, values).catch(() => null);
    if (!result?.ok) return fail(result);
    form.reset(values);
    toast.success("Draft saved");
    router.refresh();
  });

  const send = form.handleSubmit(async (values) => {
    setFormError(null);
    setSending(true);
    const result = await sendRequest(requestId, values).catch(() => null);
    setSending(false);
    if (!result?.ok) return fail(result);
    toast.success("Sent to the supplier", { description: result.repliesTracked ? "Their reply will appear here." : "Their reply will come to your own inbox. Paste it here to keep a record." });
    router.refresh();
  });

  return (
    <FormProvider {...form}>
      <form onSubmit={save} noValidate aria-label="Email to supplier" className="grid max-w-3xl gap-4">
        <EmailField<RequestEmailInput> name="toEmail" label="Send To" tip="order.to" />
        <TextField<RequestEmailInput> name="subject" label="Subject" maxLength={200} autoComplete="off" />
        <TextAreaField<RequestEmailInput> name="body" label="Message" rows={14} className="min-h-72" hint={isOrder ? "The purchase order is attached as a PDF when you send" : undefined} />
        <FormError message={formError} />
        <div className="flex flex-wrap items-center gap-4">
          <Button type="button" size="lg" disabled={sending || form.formState.isSubmitting} onClick={() => void send()}>
            {sending ? "Sending" : isOrder ? "Send Order to Supplier" : "Send to Supplier"}
          </Button>
          <Button type="submit" variant="outline" disabled={sending || form.formState.isSubmitting || !form.formState.isDirty}>
            {form.formState.isSubmitting ? "Saving" : "Save Draft"}
          </Button>
          {confirming ? (
            <>
              <button
                type="button"
                className="inline-flex h-9 items-center rounded-full bg-destructive px-4 text-sm font-medium text-white transition-opacity hover:opacity-90 pointer-coarse:h-11 dark:text-[#1c1a18]"
                onClick={async () => {
                  const result = await deleteDraftRequest(requestId).catch(() => null);
                  if (!result?.ok) return void toast.error(genericFailure);
                  toast.success("Draft deleted");
                  router.push(`/projects/${projectId}/orders`);
                  router.refresh();
                }}
              >
                Confirm Delete
              </button>
              <button type="button" className={link} onClick={() => setConfirming(false)}>
                Keep
              </button>
            </>
          ) : (
            <button type="button" className={link} onClick={() => setConfirming(true)}>
              Delete Draft
            </button>
          )}
        </div>
      </form>
    </FormProvider>
  );
}

export function LineStatusSelect({ requestId, lineId, label, status, note, statuses }: { requestId: string; lineId: string; label: string; status: LineStatus; note: string; statuses: LineStatus[] }) {
  const router = useRouter();
  const id = useId();
  const [value, setValue] = useState(status);
  const [text, setText] = useState(note);
  const [busy, setBusy] = useState(false);
  const dirty = value !== status || text !== note;
  return (
    <form
      noValidate
      aria-label={`Supplier's answer for ${label}`}
      className="flex flex-wrap items-end gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const result = await setLineStatus(requestId, lineId, { status: value, note: text }).catch(() => null);
        setBusy(false);
        if (!result?.ok) return void toast.error(result && "formError" in result ? result.formError : genericFailure);
        toast.success("Updated");
        router.refresh();
      }}
    >
      <div className="grid gap-1">
        <label htmlFor={id} className="text-sm font-medium">
          Status
        </label>
        <select id={id} value={value} onChange={(e) => setValue(e.target.value as LineStatus)} className="h-10 rounded-xl border border-input bg-card px-3 text-sm">
          {statuses.map((s) => (
            <option key={s} value={s}>
              {lineStatusLabels[s]}
            </option>
          ))}
        </select>
      </div>
      <div className="grid min-w-48 flex-1 gap-1">
        <label htmlFor={`${id}-note`} className="text-sm font-medium">
          Note
        </label>
        <input id={`${id}-note`} value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder="For example, 6 weeks" className="h-10 rounded-xl border border-input bg-card px-3 text-sm" />
      </div>
      <Button type="submit" variant="outline" disabled={busy || !dirty}>
        {busy ? "Saving" : "Save"}
      </Button>
    </form>
  );
}

export function RequestActions({ requestId, projectId, canOrder, closed }: { requestId: string; projectId: string; canOrder: boolean; closed: boolean }) {
  const router = useRouter();
  const replyId = useId();
  const [reply, setReply] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="grid max-w-3xl gap-8">
      {closed ? null : (
        <form
          noValidate
          aria-label="Record a reply"
          className="grid gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const checked = pastedReplySchema.safeParse({ text: reply });
            if (!checked.success) {
              setError(checked.error.issues[0]?.message ?? "Paste the supplier's reply first");
              document.getElementById(replyId)?.focus();
              return;
            }
            setError(null);
            const result = await addPastedReply(requestId, { text: reply }).catch(() => null);
            if (!result?.ok) return setError(result && "formError" in result ? result.formError : genericFailure);
            setReply("");
            toast.success("Reply recorded");
            router.refresh();
          }}
        >
          <div className="flex min-h-6 items-center gap-1.5">
            <label htmlFor={replyId} className="text-sm font-medium">
              Record a Reply You Received Elsewhere
            </label>
            <HelpTip tip="order.pasteReply" />
          </div>
          <Textarea id={replyId} rows={3} maxLength={20000} value={reply} onChange={(e) => setReply(e.target.value)} aria-invalid={error ? true : undefined} className="bg-card" />
          <FormError message={error} />
          <div>
            <Button type="submit" variant="outline">
              Record Reply
            </Button>
          </div>
        </form>
      )}
      <div className="flex flex-wrap items-center gap-5">
        {canOrder ? (
          <Button
            type="button"
            size="lg"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const result = await startOrderFromRequest(requestId).catch(() => null);
              setBusy(false);
              if (!result?.ok) return void toast.error(result && "formError" in result ? result.formError : genericFailure);
              router.push(`/projects/${projectId}/orders/${result.requestId}`);
              router.refresh();
            }}
          >
            {busy ? "Preparing" : "Prepare an Order for In Stock Items"}
          </Button>
        ) : null}
        <button
          type="button"
          className={link}
          onClick={async () => {
            const result = await setRequestClosed(requestId, !closed).catch(() => null);
            if (!result?.ok) return void toast.error(result && "formError" in result ? result.formError : genericFailure);
            toast.success(closed ? "Reopened" : "Closed");
            router.refresh();
          }}
        >
          {closed ? "Reopen This Request" : "Close This Request"}
        </button>
      </div>
    </div>
  );
}
