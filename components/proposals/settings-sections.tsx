"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { FormProvider, get, useFieldArray, useForm, useFormContext, useWatch, type DefaultValues, type FieldValues, type Path, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import { saveFeesSection, savePaymentSection, saveSendingSection, saveStudioSection, saveTermChoices, saveTypesSection } from "@/app/(app)/settings/proposals/actions";
import { applyServerErrors, FormError, genericFailure, SelectField, TextAreaField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Pill } from "@/components/ui/panel";
import { formatMoney, parseMoney } from "@/lib/pricing/money";
import { termChoices } from "@/lib/proposals/choices";
import { defaultProposalSettings } from "@/lib/proposals/defaults";
import { suggestFee } from "@/lib/proposals/fees";
import { fromList } from "@/lib/proposals/lists";
import { fillPlaceholders, parseBlocks } from "@/lib/proposals/render";
import { proposalTypeLabels, proposalTypes, type FeeMethod, type ProposalType } from "@/lib/proposals/types";
import { cn } from "@/lib/utils";
import {
  choicesSchema,
  feesSectionSchema,
  paymentSectionSchema,
  sendingSectionSchema,
  studioSectionSchema,
  typesSectionSchema,
  type ChoicesInput,
  type FeesSectionInput,
  type PaymentSectionInput,
  type SendingSectionInput,
  type StudioSectionInput,
  type TypesSectionInput,
} from "@/lib/validation/proposals";

// The sections of Proposal Settings. Each is one short form with a Save bar that stays in view.

type Result = { ok: true } | { ok: false; fieldErrors: Record<string, string[] | undefined> } | { ok: false; formError: string };
const iconButton = "flex size-9 items-center justify-center rounded-lg text-muted-foreground ring-1 ring-inset ring-foreground/10 transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 pointer-coarse:size-11";

function Section<T extends FieldValues>({ label, form, action, done, children }: { label: string; form: UseFormReturn<T>; action: (values: T) => Promise<Result>; done: string; children: ReactNode }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const submit = form.handleSubmit(
    async (values) => {
      setFormError(null);
      const result = await action(values).catch(() => null);
      if (!result) return setFormError(genericFailure);
      if (!result.ok) {
        if ("fieldErrors" in result) applyServerErrors<T>(form.setError, result.fieldErrors);
        return setFormError("formError" in result ? result.formError : "Some fields need fixing. Check the ones marked in red.");
      }
      form.reset(values);
      toast.success(done);
      router.refresh();
    },
    () => setFormError("Some fields need fixing. Check the ones marked in red."),
  );
  const { isDirty, isSubmitting } = form.formState;
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label={label} className="grid gap-6">
        {children}
        <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-card/95 px-5 py-3.5 shadow-[var(--shadow-lift)] ring-1 ring-foreground/10 backdrop-blur">
          <Button type="submit" disabled={isSubmitting || !isDirty}>
            {isSubmitting ? "Saving" : "Save Changes"}
          </Button>
          {isDirty ? <Pill tone="ochre">Unsaved Changes</Pill> : <span className="text-sm text-muted-foreground">All changes saved</span>}
          <FormError message={formError} />
        </div>
      </form>
    </FormProvider>
  );
}

// A group of fields under a small heading, in two columns on wider screens.
function Group({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-1 rounded-2xl bg-card p-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-6">
      <legend className="float-left mb-1 w-full font-heading text-[1.3rem] leading-tight">{title}</legend>
      {text ? <p className="mb-3 text-sm leading-relaxed text-muted-foreground">{text}</p> : <div className="mb-2" />}
      <div className="grid gap-x-5 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

// A text box with its unit shown inside it, such as $ before an amount or days after a number.
function UnitField<T extends FieldValues>({ name, label, hint, prefix, suffix, inputMode = "decimal", className }: { name: Path<T>; label: string; hint?: string; prefix?: string; suffix?: string; inputMode?: "decimal" | "numeric"; className?: string }) {
  const { register, formState } = useFormContext<T>();
  const id = useId();
  const error = (get(formState.errors, name) as { message?: string } | undefined)?.message;
  return (
    <div className={cn("grid gap-1", className)}>
      <div className="flex min-h-6 items-center">
        <Label htmlFor={id}>{label}</Label>
      </div>
      <div className="relative">
        {prefix ? <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{prefix}</span> : null}
        <input
          id={id}
          inputMode={inputMode}
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={cn(
            "h-11 w-full rounded-xl border border-input bg-card text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm",
            prefix ? "pl-8" : "pl-3.5",
            suffix ? "pr-20" : "pr-3.5",
          )}
          {...register(name)}
        />
        {suffix ? <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{suffix}</span> : null}
      </div>
      <div className="min-h-[1.125rem] text-[13px]">
        {error ? (
          <p id={`${id}-error`} role="alert" className="font-medium text-destructive">
            {error}
          </p>
        ) : hint ? (
          <p id={`${id}-hint`} className="text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
}

// A yes or no question with a switch.
function Toggle<T extends FieldValues>({ name, label, hint }: { name: Path<T>; label: string; hint?: string }) {
  const { register } = useFormContext<T>();
  const id = useId();
  return (
    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-start justify-between gap-4 py-2 sm:col-span-2">
      <span>
        <span className="block font-medium">{label}</span>
        {hint ? <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{hint}</span> : null}
      </span>
      <input
        id={id}
        type="checkbox"
        role="switch"
        className="relative mt-0.5 h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-foreground/15 transition-colors before:absolute before:left-0.5 before:top-0.5 before:size-5 before:rounded-full before:bg-white before:shadow before:transition-transform checked:bg-[var(--success)] checked:before:translate-x-5 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        {...register(name)}
      />
    </label>
  );
}

// ----- Your Studio -----

export function StudioSection({ initial, logoUrl }: { initial: StudioSectionInput; logoUrl: string | null }) {
  const form = useForm<StudioSectionInput>({ resolver: zodResolver(studioSectionSchema), mode: "onTouched", defaultValues: initial });
  return (
    <Section label="Studio details" form={form} action={saveStudioSection} done="Studio details saved">
      <Group title="How Your Studio Appears" text="This is the Designer on every proposal, and the contacts at the foot of each page.">
        <div className="sm:col-span-2">
          <TextField<StudioSectionInput> name="legalName" label="Business Name on Proposals" maxLength={200} autoComplete="organization" hint="Your registered business or company name" />
        </div>
        <TextField<StudioSectionInput> name="abn" label="ABN" inputMode="numeric" autoComplete="off" hint="Optional. 11 digits" />
        <TextField<StudioSectionInput> name="phone" label="Phone" type="tel" inputMode="tel" autoComplete="tel" />
        <div className="sm:col-span-2">
          <TextField<StudioSectionInput> name="address" label="Studio Address" maxLength={300} autoComplete="street-address" />
        </div>
        <TextField<StudioSectionInput> name="email" label="Email" type="email" inputMode="email" autoComplete="email" />
        <TextField<StudioSectionInput> name="website" label="Website" inputMode="url" autoComplete="url" hint="Shown at the foot of every page" />
        <div className="sm:col-span-2">
          <TextField<StudioSectionInput> name="signatories" label="Who Signs for the Studio" maxLength={600} autoComplete="off" hint="One or more names, separated by commas" />
        </div>
      </Group>
      <Group title="Logo" text="Your logo sits at the top of every proposal and PDF.">
        <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
          <div className="flex h-20 w-48 items-center justify-center rounded-xl bg-white p-3 ring-1 ring-foreground/[0.08]">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- the studio's own logo
              <img src={logoUrl} alt="Your studio logo" className="max-h-14 max-w-full object-contain" />
            ) : (
              <span className="text-sm text-neutral-600">No logo yet</span>
            )}
          </div>
          <a href="/settings/branding" className="text-sm underline underline-offset-4">
            Change It in Branding
          </a>
        </div>
      </Group>
    </Section>
  );
}

// ----- Fees -----

const methods: { value: FeeMethod; label: string; text: string }[] = [
  { value: "per_room", label: "Per Room", text: "A fee for each room, by kind of proposal" },
  { value: "percent_of_budget", label: "Share of the Budget", text: "A percentage of the client's budget" },
  { value: "fixed", label: "Fixed Amount", text: "The same fee to start every proposal" },
];

function FeeExample() {
  const { control } = useFormContext<FeesSectionInput>();
  const v = useWatch({ control }) as FeesSectionInput;
  const money = (x: string | undefined) => parseMoney(x ?? "") ?? 0;
  const rules = {
    ...defaultProposalSettings.feeRules,
    method: v.feeMethod,
    perRoomCents: { furniture_styling: money(v.perRoomFurniture), interiors_finishes: money(v.perRoomInteriors), full_interior_design: money(v.perRoomFull) },
    percentBps: Math.round(Number(v.percent || 0) * 100),
    fixedCents: money(v.fixed),
    minimumCents: money(v.minimum),
  };
  const fee = suggestFee({ rules, type: "furniture_styling", roomCount: 6, budgetCents: 120_000_00 });
  return (
    <p role="status" className="rounded-xl bg-sage/10 px-4 py-3 text-[15px] leading-relaxed ring-1 ring-sage/25 sm:col-span-2">
      A 6 room Furniture and Styling project with a $120,000 budget suggests a fee of <span className="font-semibold">{formatMoney(fee.cents)}</span> before GST. You can always change it on the proposal.
    </p>
  );
}

export function FeesSection({ initial, financeDeposit }: { initial: FeesSectionInput; financeDeposit: string }) {
  const form = useForm<FeesSectionInput>({ resolver: zodResolver(feesSectionSchema), mode: "onTouched", defaultValues: initial });
  const method = useWatch({ control: form.control, name: "feeMethod" });
  const name = useId();
  return (
    <Section label="Fees" form={form} action={saveFeesSection} done="Fees saved">
      <Group title="Suggested Design Fee" text="Each new proposal starts with a suggested fee worked out this way.">
        <div role="radiogroup" aria-label="Work out the fee from" className="mb-4 grid gap-2 sm:col-span-2 sm:grid-cols-3">
          {methods.map((m) => (
            <label key={m.value} className={cn("flex cursor-pointer gap-3 rounded-xl p-3.5 ring-1 transition-colors", method === m.value ? "bg-background ring-2 ring-foreground" : "ring-foreground/10 hover:ring-foreground/25")}>
              <input type="radio" name={name} value={m.value} checked={method === m.value} onChange={() => form.setValue("feeMethod", m.value, { shouldDirty: true })} className="mt-1 size-4 accent-[var(--foreground)]" />
              <span>
                <span className="block font-medium">{m.label}</span>
                <span className="block text-[13px] leading-snug text-muted-foreground">{m.text}</span>
              </span>
            </label>
          ))}
        </div>
        {method === "per_room" ? (
          <>
            <UnitField<FeesSectionInput> name="perRoomFurniture" label="Furniture and Styling" prefix="$" suffix="a room" />
            <UnitField<FeesSectionInput> name="perRoomInteriors" label="Interiors and Finishes" prefix="$" suffix="a room" />
            <UnitField<FeesSectionInput> name="perRoomFull" label="Full Interior Design" prefix="$" suffix="a room" />
          </>
        ) : method === "percent_of_budget" ? (
          <UnitField<FeesSectionInput> name="percent" label="Share of the Budget" suffix="%" hint="Per room rates are used when there is no budget" />
        ) : (
          <UnitField<FeesSectionInput> name="fixed" label="Set Fee" prefix="$" suffix="before GST" />
        )}
        {method !== "fixed" ? <UnitField<FeesSectionInput> name="minimum" label="Never Less Than" prefix="$" suffix="before GST" /> : null}
        <FeeExample />
      </Group>
      <Group title="When the Fee Is Paid">
        <UnitField<FeesSectionInput> name="depositPercent" label="Deposit on Signing" suffix="% of the fee" hint={`Your finance settings use ${financeDeposit}`} />
        <UnitField<FeesSectionInput> name="balanceDays" label="Balance Due" inputMode="numeric" suffix="business days" hint="Before the project starts" />
      </Group>
      <Group title="Extra Work">
        <UnitField<FeesSectionInput> name="hourlyRate" label="Hourly Rate" prefix="$" suffix="an hour + GST" hint="For anything outside the agreed scope" />
        <UnitField<FeesSectionInput> name="revisionRounds" label="Design Revisions Included" inputMode="numeric" suffix="rounds" />
      </Group>
    </Section>
  );
}

// ----- Payment and Delivery -----

export function PaymentSection({ initial }: { initial: PaymentSectionInput }) {
  const form = useForm<PaymentSectionInput>({ resolver: zodResolver(paymentSectionSchema), mode: "onTouched", defaultValues: initial });
  const interest = useWatch({ control: form.control, name: "chargeInterest" });
  return (
    <Section label="Payment and delivery" form={form} action={savePaymentSection} done="Payment and delivery saved">
      <Group title="Invoices">
        <UnitField<PaymentSectionInput> name="paymentDays" label="Days to Pay an Invoice" inputMode="numeric" suffix="days" />
        <div />
        <Toggle<PaymentSectionInput> name="chargeInterest" label="Charge Interest on Late Payments" hint="Only after a written reminder, and never on an amount the client is disputing." />
        {interest ? <UnitField<PaymentSectionInput> name="interestRate" label="Interest Rate" suffix="% a year" /> : null}
      </Group>
      <Group title="Ordering and Delivery">
        <UnitField<PaymentSectionInput> name="orderDeposit" label="Deposit to Place Orders" suffix="% of the order" hint="Furniture and custom items are ordered once this is paid" />
        <UnitField<PaymentSectionInput> name="damageReportDays" label="Report Damage Within" inputMode="numeric" suffix="business days" hint="After delivery, so claims reach the carrier in time" />
        <UnitField<PaymentSectionInput> name="storageDays" label="Free Storage" inputMode="numeric" suffix="days" hint="If the client cannot take delivery. Then storage is at cost" />
      </Group>
    </Section>
  );
}

// ----- Proposal Types -----

function PointList({ name, label }: { name: `${ProposalType}.deliverables.items` | `${ProposalType}.scope.${number}.list.items`; label: string }) {
  const { control, register } = useFormContext<TypesSectionInput>();
  const points = useFieldArray({ control, name });
  return (
    <div className="grid gap-2">
      <p className="text-sm font-medium">{label}</p>
      <ul aria-label={label} className="grid gap-1.5">
        {points.fields.map((f, i) => (
          <li key={f.id} className="flex items-center gap-1.5">
            <span aria-hidden className="text-muted-foreground">•</span>
            <input aria-label={`${label}, point ${i + 1}`} className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-card px-3 text-sm pointer-coarse:h-11" {...register(`${name}.${i}.text` as Path<TypesSectionInput>)} />
            <button type="button" className={iconButton} disabled={i === 0} onClick={() => points.move(i, i - 1)} aria-label={`Move point ${i + 1} up`}>
              <ArrowUp aria-hidden className="size-4" />
            </button>
            <button type="button" className={iconButton} disabled={i === points.fields.length - 1} onClick={() => points.move(i, i + 1)} aria-label={`Move point ${i + 1} down`}>
              <ArrowDown aria-hidden className="size-4" />
            </button>
            <button type="button" className={iconButton} onClick={() => points.remove(i)} aria-label={`Remove point ${i + 1}`}>
              <X aria-hidden className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      <div>
        <button type="button" className="inline-flex min-h-11 items-center gap-1.5 text-sm underline underline-offset-4" disabled={points.fields.length >= 20} onClick={() => points.append({ text: "" })}>
          <Plus aria-hidden className="size-4" />
          Add a Point
        </button>
      </div>
    </div>
  );
}

function TypeEditor({ type }: { type: ProposalType }) {
  const { control, register } = useFormContext<TypesSectionInput>();
  const parts = useFieldArray({ control, name: `${type}.scope` });
  const values = useWatch({ control, name: type });
  return (
    <div className="grid gap-5">
      <TextField<TypesSectionInput> name={`${type}.serviceName`} label="Services Described As" maxLength={200} autoComplete="off" hint="Completes the sentence: in respect of the ... of the client's home" />
      {parts.fields.map((f, i) => (
        <div key={f.id} className="grid gap-3 rounded-xl bg-background/60 p-4 ring-1 ring-foreground/[0.06]">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <TextField<TypesSectionInput> name={`${type}.scope.${i}.heading`} label={`Part ${i + 1} of the Scope`} maxLength={120} autoComplete="off" />
            </div>
            <div className="mt-7 flex gap-1.5">
              <button type="button" className={iconButton} disabled={i === 0} onClick={() => parts.move(i, i - 1)} aria-label={`Move part ${i + 1} up`}>
                <ArrowUp aria-hidden className="size-4" />
              </button>
              <button type="button" className={iconButton} disabled={i === parts.fields.length - 1} onClick={() => parts.move(i, i + 1)} aria-label={`Move part ${i + 1} down`}>
                <ArrowDown aria-hidden className="size-4" />
              </button>
              <button type="button" className={iconButton} onClick={() => parts.remove(i)} aria-label={`Remove part ${i + 1}`}>
                <X aria-hidden className="size-4" />
              </button>
            </div>
          </div>
          <TextAreaField<TypesSectionInput> name={`${type}.scope.${i}.list.lead`} label="Opening Line" rows={2} hint="Such as: The Designer will:" />
          <PointList name={`${type}.scope.${i}.list.items`} label={`Part ${i + 1} Points`} />
          {values?.scope?.[i]?.list?.after ? <TextAreaField<TypesSectionInput> name={`${type}.scope.${i}.list.after`} label="After the Points" rows={3} /> : <input type="hidden" {...register(`${type}.scope.${i}.list.after`)} />}
        </div>
      ))}
      <div>
        <Button type="button" variant="outline" disabled={parts.fields.length >= 12} onClick={() => parts.append({ heading: "", list: { lead: "The Designer will:", items: [{ text: "" }], after: "" } })}>
          <Plus aria-hidden className="size-4" />
          Add a Part to the Scope
        </Button>
      </div>
      <div className="grid gap-3 rounded-xl bg-background/60 p-4 ring-1 ring-foreground/[0.06]">
        <TextAreaField<TypesSectionInput> name={`${type}.deliverables.lead`} label="Deliverables Opening Line" rows={2} />
        <PointList name={`${type}.deliverables.items`} label="Deliverables" />
        <input type="hidden" {...register(`${type}.deliverables.after`)} />
      </div>
    </div>
  );
}

// The scope and deliverables as they read in a proposal, with sample rooms.
function TypePreview({ type, revisionRounds }: { type: ProposalType; revisionRounds: string }) {
  const { control } = useFormContext<TypesSectionInput>();
  const v = useWatch({ control, name: type });
  const values = { roomList: "Living Room, Dining Room and Main Bedroom", revisionRounds, serviceName: v?.serviceName ?? "" };
  const list = (l?: { lead?: string; items?: { text?: string }[]; after?: string }) => parseBlocks(fillPlaceholders(fromList({ lead: l?.lead ?? "", items: (l?.items ?? []).map((i) => i?.text ?? ""), after: l?.after ?? "" }), values));
  const blocks = [...(v?.scope ?? []).flatMap((s) => [{ type: "h" as const, text: s?.heading ?? "" }, ...list(s?.list)]), { type: "h" as const, text: "Deliverables" }, ...list(v?.deliverables)];
  return (
    <aside aria-label="Preview" className="rounded-2xl bg-card p-5 text-[14px] shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] 2xl:sticky 2xl:top-6">
      <p className="eyebrow mb-3">Preview</p>
      <p className="mb-3 text-[0.72rem] font-semibold uppercase tracking-[0.18em]">Scope of Services</p>
      {blocks.map((b, i) =>
        b.type === "h" ? (
          <p key={i} className="mb-1 mt-3 font-semibold">
            {b.text}
          </p>
        ) : b.type === "p" ? (
          <p key={i} className="mb-2 leading-relaxed">
            {b.text}
          </p>
        ) : (
          <ul key={i} className="mb-2 list-disc space-y-1 pl-5 leading-relaxed">
            {b.items.map((item, j) => (
              <li key={j}>{item}</li>
            ))}
          </ul>
        ),
      )}
    </aside>
  );
}

export function TypesSection({ initial, revisionRounds }: { initial: TypesSectionInput; revisionRounds: string }) {
  const form = useForm<TypesSectionInput>({ resolver: zodResolver(typesSectionSchema), mode: "onTouched", defaultValues: initial as DefaultValues<TypesSectionInput> });
  const [type, setType] = useState<ProposalType>("furniture_styling");
  return (
    <Section label="Proposal types" form={form} action={saveTypesSection} done="Proposal types saved">
      <div role="tablist" aria-label="Kind of proposal" className="flex flex-wrap gap-2">
        {proposalTypes.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={type === t}
            onClick={() => setType(t)}
            className={cn("h-10 rounded-full px-4 text-sm font-medium ring-1 ring-inset transition-colors pointer-coarse:h-11", type === t ? "bg-foreground text-background ring-foreground" : "bg-card ring-foreground/15 hover:ring-foreground/35")}
          >
            {proposalTypeLabels[t]}
          </button>
        ))}
      </div>
      {proposalTypes.map((t) => (
        <div key={t} role="tabpanel" hidden={type !== t} aria-label={proposalTypeLabels[t]} className="grid items-start gap-5 2xl:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="rounded-2xl bg-card p-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-6">
            <p className="mb-4 text-sm leading-relaxed text-muted-foreground">
              What a {proposalTypeLabels[t]} proposal includes. Each proposal starts from this, and AI tailors it to the rooms and notes.
            </p>
            {type === t ? <TypeEditor type={t} /> : null}
          </div>
          {type === t ? <TypePreview type={t} revisionRounds={revisionRounds} /> : null}
        </div>
      ))}
    </Section>
  );
}

// ----- Sending -----

export function SendingSection({ initial, studioName }: { initial: SendingSectionInput; studioName: string }) {
  const form = useForm<SendingSectionInput>({ resolver: zodResolver(sendingSectionSchema), mode: "onTouched", defaultValues: initial });
  const [reminders, message] = useWatch({ control: form.control, name: ["reminders", "message"] });
  return (
    <Section label="Sending" form={form} action={saveSendingSection} done="Sending settings saved">
      <Group title="Signing Link">
        <SelectField<SendingSectionInput>
          name="expiryDays"
          label="Link Lasts"
          placeholder="Choose"
          options={[
            { value: "7", label: "7 days" },
            { value: "14", label: "14 days" },
            { value: "30", label: "30 days" },
            { value: "60", label: "60 days" },
          ]}
          hint="You can choose another time when sending"
        />
        <div />
        <Toggle<SendingSectionInput> name="reminders" label="Send a Reminder" hint="One email before the link runs out, if the proposal has not been signed. It comes with a fresh link." />
        {reminders ? (
          <SelectField<SendingSectionInput>
            name="reminderDays"
            label="Remind Them"
            placeholder="Choose"
            options={["1", "2", "3", "5", "7"].map((d) => ({ value: d, label: `${d} ${d === "1" ? "day" : "days"} before it runs out` }))}
          />
        ) : null}
      </Group>
      <Group title="Email Message" text="Added to the email that comes with each proposal. Leave it empty for the standard email.">
        <div className="sm:col-span-2">
          <TextAreaField<SendingSectionInput> name="message" label="Your Message" rows={4} maxLength={1500} hint="Such as a thank you for the meeting, or what happens after they sign" />
        </div>
        <div className="rounded-xl bg-background/60 p-4 text-sm leading-relaxed ring-1 ring-foreground/[0.06] sm:col-span-2">
          <p className="eyebrow mb-2">How the Email Reads</p>
          <p>Hi Alex,</p>
          <p className="mt-2">{studioName} has prepared your Interior Design Agreement for 12 Sample Street.</p>
          {message?.trim() ? <p className="mt-2 whitespace-pre-wrap">{message.trim()}</p> : null}
          <p className="mt-2 text-muted-foreground">Read it through on any device. When you are ready, tick to accept the terms, type your name and press Sign and Accept.</p>
          <p className="mt-3 inline-block rounded-full bg-foreground px-4 py-1.5 text-background">Read and Sign</p>
        </div>
      </Group>
    </Section>
  );
}

// ----- Terms -----

export function TermChoicesForm({ initial }: { initial: ChoicesInput }) {
  const form = useForm<ChoicesInput>({ resolver: zodResolver(choicesSchema), defaultValues: initial });
  return (
    <Section label="Term choices" form={form} action={saveTermChoices} done="Your choices are saved">
      <Group title="Your Choices" text="Everything else in the standard terms stays on with the recommended wording.">
        {termChoices.map((c) => (
          <Toggle<ChoicesInput> key={c.key} name={c.key} label={c.question} hint={c.hint} />
        ))}
      </Group>
    </Section>
  );
}
