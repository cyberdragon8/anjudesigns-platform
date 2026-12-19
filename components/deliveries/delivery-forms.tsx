"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { deleteEvent, removeFeedToken, resetFeedToken, saveEvent, saveLineDates, sendEventEmail } from "@/app/(app)/projects/delivery-actions";
import { applyServerErrors, EmailField, FormError, genericFailure, PhoneField, SelectField, TextAreaField, TextField, DateField } from "@/components/form/field";
import { FormPage } from "@/components/form/form-page";
import { Button } from "@/components/ui/button";
import { dangerOutline, dangerSolid, quietButton } from "@/components/ui/panel";
import { destinationLabels, destinations, eventKindLabels, eventKinds, eventStatusLabels, eventStatuses } from "@/lib/deliveries/calendar";
import { eventEmailSchema, eventSchema, lineDatesSchema, type EventEmailInput, type EventInput, type LineDatesInput } from "@/lib/validation/deliveries";
import { formatAuPhone } from "@/lib/validation/common";

type Failure = { ok: false; fieldErrors?: Record<string, string[] | undefined>; formError?: string } | null;
const options = <T extends string>(values: readonly T[], labels: Record<T, string>) => values.map((value) => ({ value, label: labels[value] }));
const textLink = "inline-flex min-h-11 items-center text-sm underline underline-offset-4 pointer-fine:min-h-0";

/**
 * Adds or changes a calendar event. On the studio calendar it also asks which project the event is for.
 * The trade's details are only asked for on a trade booking.
 */
export function EventForm({ projectId, projects, people, eventId, initial, doneHref }: { projectId?: string; projects?: { id: string; name: string }[]; people: { id: string; name: string }[]; eventId?: string; initial: EventInput; doneHref: string }) {
  const router = useRouter();
  const projectFieldId = useId();
  const [project, setProject] = useState(projectId ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<EventInput>({ resolver: zodResolver(eventSchema), mode: "onTouched", defaultValues: { ...initial, tradePhone: formatAuPhone(initial.tradePhone) } });
  const kind = useWatch({ control: form.control, name: "kind" });

  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    if (!project) return setFormError("Choose the project this is for.");
    const result = (await saveEvent(project, eventId ?? null, values).catch(() => null)) as Failure | { ok: true };
    if (!result) return setFormError(genericFailure);
    if (!result.ok) {
      if (result.fieldErrors) applyServerErrors<EventInput>(form.setError, result.fieldErrors);
      return setFormError(result.formError ?? (result.fieldErrors ? "Check the highlighted fields." : genericFailure));
    }
    toast.success(eventId ? "Event saved" : "Event added");
    if (!eventId) form.reset(initial);
    router.push(doneHref);
    router.refresh();
  });

  return (
    // A compact form in place. FormPage keeps saving from the keyboard and the warning before leaving with changes.
    <FormPage form={form} onSubmit={submit} label={eventId ? "Edit event" : "Add event"} embedded className="max-w-5xl" bodyClassName="grid gap-x-3 gap-y-0.5 sm:grid-cols-2 lg:grid-cols-4">
        {projects ? (
          <div className="grid gap-1 sm:col-span-2 lg:col-span-4 lg:max-w-md">
            <label htmlFor={projectFieldId} className="flex min-h-6 items-center text-sm font-medium">
              Project
            </label>
            <select id={projectFieldId} value={project} onChange={(e) => setProject(e.target.value)} className="h-11 w-full rounded-xl border border-input bg-card px-3.5 text-sm">
              <option value="">Choose a Project</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <div className="min-h-[1.125rem]" />
          </div>
        ) : null}
        <SelectField<EventInput> name="kind" label="Kind of Event" placeholder="Choose a Kind" options={options(eventKinds, eventKindLabels)} />
        <SelectField<EventInput> name="status" label="Status" placeholder="Choose a Status" options={options(eventStatuses, eventStatusLabels)} />
        <DateField<EventInput> name="eventDate" label="Date" />
        <div className="grid grid-cols-2 gap-3">
          <TextField<EventInput> name="startTime" label="From" type="time" />
          <TextField<EventInput> name="endTime" label="To" type="time" />
        </div>
        <div className="sm:col-span-2">
          <TextField<EventInput> name="title" label="Title" maxLength={120} autoComplete="off" hint="For example, Sofa and Armchairs Delivered" />
        </div>
        <div className="sm:col-span-2">
          <TextField<EventInput> name="location" label="Address" maxLength={300} autoComplete="off" placeholder="Street, suburb, state and postcode" hint="Leave the times empty for an all day event" />
        </div>
        <SelectField<EventInput> name="responsibleUserId" label="Who Is Responsible" placeholder="Nobody Yet" allowEmpty options={people.map((p) => ({ value: p.id, label: p.name }))} />
        {kind === "trade" ? (
          <fieldset className="grid gap-x-3 gap-y-0.5 rounded-xl bg-background/60 px-4 pb-1 pt-3 ring-1 ring-foreground/[0.07] sm:col-span-2 sm:grid-cols-2 lg:col-span-4 lg:grid-cols-4">
            <legend className="px-1 text-[13px] font-semibold">The Trade</legend>
            <TextField<EventInput> name="tradeName" label="Trade Name" maxLength={120} autoComplete="off" />
            <TextField<EventInput> name="tradeCompany" label="Company" maxLength={120} autoComplete="off" />
            <EmailField<EventInput> name="tradeEmail" label="Email" />
            <PhoneField<EventInput> name="tradePhone" label="Phone" />
          </fieldset>
        ) : null}
        <div className="sm:col-span-2 lg:col-span-4 lg:max-w-3xl">
          <TextAreaField<EventInput> name="notes" label="Notes" rows={2} count={2000} hint="For the studio only. Notes are never shown to the client or put in an email" />
        </div>
        <div className="sm:col-span-2 lg:col-span-4">
          <FormError message={formError} />
        </div>
        <div className="flex flex-wrap items-center gap-4 sm:col-span-2 lg:col-span-4">
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving" : eventId ? "Save Event" : "Add Event"}
          </Button>
          {eventId ? (
            <button type="button" className={textLink} onClick={() => router.push(doneHref)}>
              Cancel
            </button>
          ) : null}
        </div>
    </FormPage>
  );
}

export function DeleteEventButton({ eventId, doneHref }: { eventId: string; doneHref: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!confirming)
    return (
      <button type="button" className={dangerOutline} onClick={() => setConfirming(true)}>
        Delete Event
      </button>
    );
  return (
    <span className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={busy}
        className={dangerSolid}
        onClick={async () => {
          setBusy(true);
          const result = await deleteEvent(eventId).catch(() => null);
          setBusy(false);
          if (!result?.ok) return void toast.error(result && "formError" in result ? result.formError : genericFailure);
          toast.success("Event deleted");
          router.push(doneHref);
          router.refresh();
        }}
      >
        Confirm Delete
      </button>
      <button type="button" className={quietButton} onClick={() => setConfirming(false)}>
        Keep
      </button>
    </span>
  );
}

/** Emails the booking to the trade, or the delivery notice to the client. The address can be changed before sending. */
export function EventEmailForm({ eventId, audience, defaultTo, sentText }: { eventId: string; audience: "trade" | "client"; defaultTo: string; sentText: string | null }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<EventEmailInput>({ resolver: zodResolver(eventEmailSchema), mode: "onTouched", defaultValues: { audience, toEmail: defaultTo, message: "" } });
  const label = audience === "trade" ? "Email the Booking to the Trade" : "Email a Notice to the Client";
  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = (await sendEventEmail(eventId, values).catch(() => null)) as Failure | { ok: true };
    if (!result) return setFormError(genericFailure);
    if (!result.ok) {
      if (result.fieldErrors) applyServerErrors<EventEmailInput>(form.setError, result.fieldErrors);
      return setFormError(result.formError ?? null);
    }
    toast.success(audience === "trade" ? "Booking emailed to the trade" : "Notice emailed to the client");
    form.reset({ ...values, message: "" });
    router.refresh();
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label={label} className="grid max-w-2xl gap-1">
        <h3 className="font-sans text-sm font-semibold tracking-normal">{label}</h3>
        <p className="mb-1 text-[13px] text-muted-foreground">
          {audience === "trade" ? "Sends the date, time and address with a calendar file attached." : "Sends the date, time and address with a calendar file attached. It never mentions a price or a supplier."}
          {sentText ? ` Last sent ${sentText}.` : ""}
        </p>
        <EmailField<EventEmailInput> name="toEmail" label="Send To" />
        <TextAreaField<EventEmailInput> name="message" label="Anything to Add" rows={2} hint="Optional. For example, where to park or which door to use" />
        <FormError message={formError} />
        <div>
          <Button type="submit" variant="outline" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Sending" : audience === "trade" ? "Send Booking" : "Send Notice"}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

/** The dates for one order line: when it ships, when it is expected, where it is going and the booked delivery slot. */
export function LineDatesForm({ lineId, label, initial, otherLines }: { lineId: string; label: string; initial: LineDatesInput; otherLines: number }) {
  const router = useRouter();
  const wholeId = useId();
  const [wholeOrder, setWholeOrder] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<LineDatesInput>({ resolver: zodResolver(lineDatesSchema), mode: "onTouched", defaultValues: initial });
  const eta = useWatch({ control: form.control, name: "expectedDeliveryDate" });
  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = (await saveLineDates(lineId, values, wholeOrder).catch(() => null)) as Failure | { ok: true; lines: number };
    if (!result) return setFormError(genericFailure);
    if (!result.ok) {
      if (result.fieldErrors) applyServerErrors<LineDatesInput>(form.setError, result.fieldErrors);
      return setFormError(result.formError ?? null);
    }
    toast.success(result.lines > 1 ? `Dates saved for ${result.lines} items` : "Dates saved");
    form.reset({ ...values, etaReason: "" });
    router.refresh();
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label={`Dates for ${label}`} className="grid gap-x-3 gap-y-0.5 sm:grid-cols-2 lg:grid-cols-4">
        <TextField<LineDatesInput> name="expectedShipDate" label="Expected Ship Date" type="date" />
        <TextField<LineDatesInput> name="expectedDeliveryDate" label="Expected Delivery Date" type="date" hint="The date the supplier has given" />
        <SelectField<LineDatesInput> name="destination" label="Deliver To" placeholder="Choose Where" options={options(destinations, destinationLabels)} />
        <TextField<LineDatesInput> name="destinationAddress" label="Delivery Address" maxLength={300} autoComplete="off" />
        <TextField<LineDatesInput> name="bookedDate" label="Booked Delivery Date" type="date" hint="Once a slot is agreed" />
        <TextField<LineDatesInput> name="bookedFrom" label="Window From" type="time" />
        <TextField<LineDatesInput> name="bookedTo" label="Window To" type="time" />
        {eta !== initial.expectedDeliveryDate && initial.expectedDeliveryDate ? <TextField<LineDatesInput> name="etaReason" label="Why the Date Changed" maxLength={300} autoComplete="off" hint="Kept in the history" /> : null}
        <div className="sm:col-span-2 lg:col-span-4">
          <FormError message={formError} />
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 sm:col-span-2 lg:col-span-4">
          <Button type="submit" variant="outline" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving" : "Save Dates"}
          </Button>
          {otherLines > 0 ? (
            <label htmlFor={wholeId} className="flex min-h-11 items-center gap-2 text-sm pointer-fine:min-h-0">
              <input id={wholeId} type="checkbox" className="size-4 accent-[var(--foreground)]" checked={wholeOrder} onChange={(e) => setWholeOrder(e.target.checked)} />
              Use These Dates for Every Item on This Order
            </label>
          ) : null}
        </div>
      </form>
    </FormProvider>
  );
}

/** A person's own address for subscribing to the studio calendar in Google Calendar, Outlook or Apple Calendar. */
export function FeedLink({ url }: { url: string | null }) {
  const router = useRouter();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<{ ok: boolean }>, done: string) => {
    setBusy(true);
    const result = await action().catch(() => null);
    setBusy(false);
    if (!result?.ok) return void toast.error(genericFailure);
    toast.success(done);
    router.refresh();
  };
  if (!url)
    return (
      <Button type="button" variant="outline" disabled={busy} onClick={() => run(resetFeedToken, "Calendar link created")}>
        {busy ? "Creating" : "Create My Calendar Link"}
      </Button>
    );
  return (
    <div className="grid max-w-3xl gap-3">
      <div className="grid gap-1">
        <label htmlFor={id} className="text-sm font-medium">
          Your Calendar Link
        </label>
        <input id={id} readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="h-11 w-full rounded-xl border border-input bg-background/60 px-3.5 text-sm" />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              toast.success("Link copied");
            } catch {
              toast.error("Copy the link from the box above");
            }
          }}
        >
          Copy Link
        </Button>
        <button type="button" disabled={busy} className={quietButton} onClick={() => run(resetFeedToken, "New link created. The old one has stopped working")}>
          Replace With a New Link
        </button>
        <button type="button" disabled={busy} className={textLink} onClick={() => run(removeFeedToken, "Calendar link turned off")}>
          Turn Off
        </button>
      </div>
    </div>
  );
}
