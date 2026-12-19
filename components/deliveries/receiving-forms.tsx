"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { upload } from "@vercel/blob/client";
import { Camera, Check, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { recordReceipt, removeReceipt, saveClaimEmail, sendClaimEmail, updateClaim } from "@/app/(app)/projects/delivery-actions";
import { applyServerErrors, FormError, genericFailure, SelectField, TextAreaField, TextField } from "@/components/form/field";
import { secondAction } from "@/components/projects/workspace/ui";
import { Button } from "@/components/ui/button";
import { destinationLabels, destinations, type Destination } from "@/lib/deliveries/calendar";
import { claimStatusLabels, claimStatuses, conditionLabels, conditions } from "@/lib/deliveries/receiving";
import { checkImageUpload } from "@/lib/inspiration/image-type";
import { claimEmailSchema, claimUpdateSchema, MAX_RECEIPT_PHOTOS, receiptSchema, type ClaimEmailInput, type ClaimUpdateInput, type ReceiptInput } from "@/lib/validation/deliveries";

type Failure = { ok: false; fieldErrors?: Record<string, string[] | undefined>; formError?: string } | null;
const options = <T extends string>(values: readonly T[], labels: Record<T, string>) => values.map((value) => ({ value, label: labels[value] }));
const textLink = "inline-flex min-h-11 items-center text-sm underline underline-offset-4 pointer-fine:min-h-0";
const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

/**
 * Ticks an order line off as received. One tap receives everything outstanding in good condition. The fuller form
 * handles a part delivery, a different date or place, photos, and anything that arrived damaged or wrong.
 */
export function ReceiveLine({ projectId, lineId, uploadPrefix, label, outstanding, defaultLocation, today }: { projectId: string; lineId: string; uploadPrefix: string; label: string; outstanding: number; defaultLocation: Destination; today: string }) {
  const router = useRouter();
  const photoId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  // Photos that reached the store are remembered, so a second try after a failed save does not send them again.
  const [uploaded] = useState(() => new Map<File, string>());
  const [formError, setFormError] = useState<string | null>(null);
  const blank: ReceiptInput = { quantity: String(Math.max(1, outstanding)), receivedOn: today, location: defaultLocation, condition: "good", notes: "", photos: [] };
  const form = useForm<ReceiptInput>({ resolver: zodResolver(receiptSchema), mode: "onTouched", defaultValues: blank });
  const condition = useWatch({ control: form.control, name: "condition" });

  const finish = (result: Failure | { ok: true; claimId: string | null }) => {
    if (!result) return setFormError(genericFailure);
    if (!result.ok) {
      if (result.fieldErrors) applyServerErrors<ReceiptInput>(form.setError, result.fieldErrors);
      setOpen(true);
      return setFormError(result.formError ?? (result.fieldErrors ? "Check the highlighted fields." : genericFailure));
    }
    if (result.claimId) {
      toast.success("Recorded. A claim has been opened", { description: "Check the drafted email, then send it to the supplier." });
      router.push(`/projects/${projectId}/receiving/claims/${result.claimId}`);
    } else toast.success("Received");
    router.refresh();
  };

  const receiveAll = async () => {
    setFormError(null);
    setBusy(true);
    const result = (await recordReceipt(lineId, blank).catch(() => null)) as Failure | { ok: true; claimId: string | null };
    setBusy(false);
    finish(result);
  };

  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    setBusy(true);
    try {
      const photos: string[] = [];
      for (const file of files) {
        const existing = uploaded.get(file);
        const pathname = existing ?? (await upload(`${uploadPrefix}receiving/${lineId}/photo.${extensions[file.type] ?? "jpg"}`, file, { access: "private", handleUploadUrl: "/api/uploads", clientPayload: `${projectId}|image`, contentType: file.type })).pathname;
        uploaded.set(file, pathname);
        photos.push(pathname);
      }
      finish((await recordReceipt(lineId, { ...values, photos }).catch(() => null)) as Failure | { ok: true; claimId: string | null });
    } catch {
      setFormError("A photo could not be uploaded. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  });

  const addFiles = (list: FileList | null) => {
    if (!list?.length) return;
    const next = [...files];
    for (const file of Array.from(list)) {
      const problem = checkImageUpload(file);
      if (problem) toast.error(problem);
      else if (next.length >= MAX_RECEIPT_PHOTOS) toast.error(`Add up to ${MAX_RECEIPT_PHOTOS} photos`);
      else next.push(file);
    }
    setFiles(next);
    if (fileInput.current) fileInput.current.value = "";
  };

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {outstanding > 0 ? (
          <Button type="button" disabled={busy} onClick={receiveAll} aria-label={outstanding === 1 ? `Receive ${label}` : `Receive All ${outstanding} of ${label}`}>
            <Check aria-hidden strokeWidth={2} />
            {busy && !open ? "Saving" : outstanding === 1 ? "Receive" : `Receive All ${outstanding}`}
          </Button>
        ) : null}
        <Button type="button" variant="outline" aria-expanded={open} onClick={() => setOpen((o) => !o)} aria-label={`Part delivery or a problem with ${label}`}>
          {open ? "Close" : "Part Delivery or a Problem"}
        </Button>
      </div>
      {!open && formError ? <FormError message={formError} /> : null}

      {open ? (
        <FormProvider {...form}>
          <form onSubmit={submit} noValidate aria-label={`Receive ${label}`} className="grid max-w-4xl gap-x-3 gap-y-0.5 rounded-xl bg-background/60 p-4 ring-1 ring-foreground/[0.07] sm:grid-cols-2 lg:grid-cols-[9rem_10.5rem_minmax(0,1fr)_minmax(0,1fr)]">
            <TextField<ReceiptInput> name="quantity" label="How Many Arrived" inputMode="numeric" autoComplete="off" hint={outstanding > 0 ? `${outstanding} still to arrive` : undefined} />
            <TextField<ReceiptInput> name="receivedOn" label="Date Received" type="date" />
            <SelectField<ReceiptInput> name="location" label="Where It Was Received" placeholder="Choose Where" options={options(destinations, destinationLabels)} />
            <SelectField<ReceiptInput> name="condition" label="Condition" placeholder="Choose the Condition" options={options(conditions, conditionLabels)} />
            <div className="sm:col-span-2 lg:col-span-4">
              <TextAreaField<ReceiptInput> name="notes" label={condition === "good" ? "Notes" : "What Is Wrong"} rows={2} hint={condition === "good" ? "Optional" : "This goes into the email drafted for the supplier"} />
            </div>
            <div className="grid gap-1.5 sm:col-span-2 lg:col-span-4">
              <label htmlFor={photoId} className="text-[13px] font-medium">
                Photos
              </label>
              <input ref={fileInput} id={photoId} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple className="sr-only" onChange={(e) => addFiles(e.target.files)} />
              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}>
                  <Camera aria-hidden strokeWidth={1.8} />
                  Add Photos
                </Button>
                <span className="text-sm text-muted-foreground">{files.length === 0 ? (condition === "good" ? "Optional" : "Photos help the supplier act quickly") : files.length === 1 ? "1 photo added" : `${files.length} photos added`}</span>
              </div>
              {files.length ? (
                <ul aria-label="Photos to add" className="flex flex-wrap gap-2">
                  {files.map((file, i) => (
                    <li key={`${file.name}-${i}`} className="inline-flex items-center gap-1 rounded-full bg-card py-1 pl-3 pr-1 text-sm ring-1 ring-foreground/10">
                      <span className="max-w-[10rem] truncate">{file.name}</span>
                      <button type="button" className="flex size-11 items-center justify-center rounded-full hover:bg-muted pointer-fine:size-7" onClick={() => setFiles(files.filter((_, j) => j !== i))}>
                        <X aria-hidden className="size-3.5" strokeWidth={2} />
                        <span className="sr-only">Remove {file.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <FormError message={formError} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-4">
              <Button type="submit" disabled={busy}>
                {busy ? "Saving" : condition === "good" ? "Record Receipt" : "Record and Open a Claim"}
              </Button>
              <button type="button" className={secondAction} onClick={() => setOpen(false)}>
                Cancel
              </button>
            </div>
          </form>
        </FormProvider>
      ) : null}
    </div>
  );
}

export function RemoveReceiptButton({ receiptId, label }: { receiptId: string; label: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  if (!confirming)
    return (
      <button type="button" className={textLink} onClick={() => setConfirming(true)} aria-label={`Undo ${label}`}>
        Undo
      </button>
    );
  return (
    <span className="inline-flex flex-wrap items-center gap-x-4">
      <button
        type="button"
        className={`${textLink} font-medium text-destructive`}
        onClick={async () => {
          const result = await removeReceipt(receiptId).catch(() => null);
          if (!result?.ok) return void toast.error(result && "formError" in result ? result.formError : genericFailure);
          toast.success("Receipt removed");
          router.refresh();
        }}
      >
        Confirm Undo
      </button>
      <button type="button" className={textLink} onClick={() => setConfirming(false)}>
        Keep
      </button>
    </span>
  );
}

/** The email to the supplier about a claim. Nothing is sent until the designer has read it and pressed Send. */
export function ClaimEmailForm({ claimId, initial, sentText, finished, photoCount }: { claimId: string; initial: ClaimEmailInput; sentText: string | null; finished: boolean; photoCount: number }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const form = useForm<ClaimEmailInput>({ resolver: zodResolver(claimEmailSchema), mode: "onTouched", defaultValues: initial });
  const fail = (result: Failure) => {
    if (!result) return setFormError(genericFailure);
    if (result.fieldErrors) applyServerErrors<ClaimEmailInput>(form.setError, result.fieldErrors);
    else setFormError(result.formError ?? genericFailure);
  };
  const save = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = (await saveClaimEmail(claimId, values).catch(() => null)) as Failure | { ok: true };
    if (!result?.ok) return fail(result);
    form.reset(values);
    toast.success("Draft saved");
    router.refresh();
  });
  const send = form.handleSubmit(async (values) => {
    setFormError(null);
    setSending(true);
    const result = (await sendClaimEmail(claimId, values).catch(() => null)) as Failure | { ok: true; attached: number };
    setSending(false);
    if (!result?.ok) return fail(result);
    form.reset(values);
    toast.success("Sent to the supplier", { description: result.attached ? `${result.attached === 1 ? "1 photo was" : `${result.attached} photos were`} attached.` : undefined });
    router.refresh();
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={save} noValidate aria-label="Claim email to supplier" className="grid max-w-3xl gap-1">
        <TextField<ClaimEmailInput> name="toEmail" label="Send To" type="email" inputMode="email" autoComplete="off" />
        <TextField<ClaimEmailInput> name="subject" label="Subject" maxLength={200} autoComplete="off" />
        <TextAreaField<ClaimEmailInput> name="body" label="Message" rows={12} className="min-h-60" hint={photoCount ? `Up to 5 of the photos are attached when you send${sentText ? `. Last sent ${sentText}` : ""}` : sentText ? `Last sent ${sentText}` : undefined} />
        <FormError message={formError} />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" disabled={finished || sending || form.formState.isSubmitting} onClick={() => void send()}>
            {sending ? "Sending" : sentText ? "Send Again to Supplier" : "Send Claim to Supplier"}
          </Button>
          <Button type="submit" variant="outline" disabled={sending || form.formState.isSubmitting || !form.formState.isDirty}>
            {form.formState.isSubmitting ? "Saving" : "Save Draft"}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

export function ClaimStatusForm({ claimId, initial }: { claimId: string; initial: ClaimUpdateInput }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ClaimUpdateInput>({ resolver: zodResolver(claimUpdateSchema), mode: "onTouched", defaultValues: initial });
  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = (await updateClaim(claimId, values).catch(() => null)) as Failure | { ok: true };
    if (!result) return setFormError(genericFailure);
    if (!result.ok) {
      if (result.fieldErrors) applyServerErrors<ClaimUpdateInput>(form.setError, result.fieldErrors);
      return setFormError(result.formError ?? null);
    }
    form.reset(values);
    toast.success("Claim updated");
    router.refresh();
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label="Claim status" className="grid max-w-2xl gap-1">
        <SelectField<ClaimUpdateInput> name="status" label="Status" placeholder="Choose a Status" options={options(claimStatuses, claimStatusLabels)} hint="Open, Supplier Contacted and Replacement Coming hold the item as not delivered" />
        <TextAreaField<ClaimUpdateInput> name="description" label="What Is Wrong" rows={3} />
        <FormError message={formError} />
        <div>
          <Button type="submit" variant="outline" disabled={form.formState.isSubmitting || !form.formState.isDirty}>
            {form.formState.isSubmitting ? "Saving" : "Save Claim"}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}
