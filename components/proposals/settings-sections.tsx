"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDown, ArrowUp, Check, Hammer, Plus, Sofa, Sparkles, X, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { get, useFieldArray, useForm, useFormContext, useFormState, useWatch, type DefaultValues, type FieldValues, type Path, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import { saveFeesSection, savePaymentSection, saveSendingSection, saveStudioSection, saveTermChoices, saveTypesSection } from "@/app/(app)/settings/proposals/actions";
import { applyServerErrors, EmailField, genericFailure, PhoneField, SelectField, TextAreaField, TextField } from "@/components/form/field";
import { FormActions, FormPage } from "@/components/form/form-page";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { formatMoney, parseMoney } from "@/lib/pricing/money";
import { termChoices } from "@/lib/proposals/choices";
import { defaultProposalSettings } from "@/lib/proposals/defaults";
import { suggestFee } from "@/lib/proposals/fees";
import { fromList } from "@/lib/proposals/lists";
import { fillPlaceholders, parseBlocks } from "@/lib/proposals/render";
import { proposalTypeLabels, proposalTypes, type FeeMethod, type ProposalType } from "@/lib/proposals/types";
import { cn } from "@/lib/utils";
import { formatAbn, formatAuPhone } from "@/lib/validation/common";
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

// The tabs of Settings, Proposals. Each is one short form on the shared form layout (components/form/form-page.tsx):
// compact cards of fields, and one Save bar that stays in view, saying No Changes or Saved. There is no second Save
// anywhere in a tab. In the guided first run, Save and Continue saves and opens the next step.

type Result = { ok: true } | { ok: false; fieldErrors: Record<string, string[] | undefined> } | { ok: false; formError: string };
const iconButton = "flex size-9 items-center justify-center rounded-md text-muted-foreground ring-1 ring-inset ring-foreground/10 transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 pointer-coarse:size-11";

// What the Save bar says when nothing is waiting to be saved.
function SaveStatus({ saved }: { saved: boolean }) {
  const { isDirty, isSubmitting } = useFormState();
  if (isDirty || isSubmitting) return null;
  return saved ? (
    <p role="status" className="mr-auto flex items-center gap-1.5 text-sm font-medium text-[var(--success)]">
      <Check aria-hidden className="size-4" strokeWidth={2.2} />
      Saved
    </p>
  ) : (
    <p className="mr-auto text-sm text-muted-foreground">No Changes</p>
  );
}

/** Where Save and Continue goes in the guided first run. Without it, the tab saves and stays. */
export type GuideProps = { next?: string | null };

function Section<T extends FieldValues>({ label, form, action, done, next, children }: { label: string; form: UseFormReturn<T>; action: (values: T) => Promise<Result>; done: string; next?: string | null; children: ReactNode }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const submit = form.handleSubmit(
    async (values) => {
      setFormError(null);
      const result = await action(values).catch(() => null);
      if (!result) return setFormError(genericFailure);
      if (!result.ok) {
        if ("fieldErrors" in result) applyServerErrors<T>(form.setError, result.fieldErrors);
        return setFormError("formError" in result ? result.formError : "Some fields need fixing. Check the ones marked in red.");
      }
      // The fields keep what was typed. The values sent are the tidied ones, such as a phone number in its stored form.
      form.reset(form.getValues());
      setSaved(true);
      toast.success(done);
      if (next) router.push(next);
      else router.refresh();
    },
    () => setFormError("Some fields need fixing. Check the ones marked in red."),
  );
  return (
    <FormPage form={form} onSubmit={submit} label={label} className="max-w-none" bodyClassName="gap-6">
      {children}
      <FormActions submitLabel={next !== undefined ? "Save and Continue" : "Save Changes"} error={formError} requireChanges={next === undefined}>
        <SaveStatus saved={saved} />
      </FormActions>
    </FormPage>
  );
}

// A compact card of fields under a small heading, the same as every settings card: one line under the heading,
// then fields in two equal columns that line up, 16px apart.
function Group({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 rounded-2xl bg-card px-5 pt-5 pb-3 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:px-6">
      <legend className="float-left w-full font-sans text-base font-semibold leading-6">{title}</legend>
      {text ? <p className="clear-both mt-0.5 text-sm leading-5 text-muted-foreground">{text}</p> : null}
      <div className="clear-both grid gap-x-4 gap-y-1 pt-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

// A line showing how a setting reads to the client, with the setting's own words marked.
function ReadsAs({ before, value, after, empty }: { before: string; value: string | undefined; after: string; empty: string }) {
  const text = value?.trim();
  return (
    <p className="rounded-xl bg-background/60 px-4 py-3 text-sm leading-relaxed text-muted-foreground ring-1 ring-foreground/[0.06] sm:col-span-2">
      <span className="mb-0.5 block text-xs font-medium text-foreground/70">How the Client Reads It</span>
      {before} <mark className="rounded-sm bg-ochre/15 px-1 font-medium text-foreground">{text || empty}</mark> {after}
    </p>
  );
}

// A text box with its unit shown inside it, such as $ before an amount or days after a number.
function UnitField<T extends FieldValues>({ name, label, hint, prefix, suffix, inputMode = "decimal", className }: { name: Path<T>; label: string; hint?: string; prefix?: string; suffix?: string; inputMode?: "decimal" | "numeric"; className?: string }) {
  const { register, formState } = useFormContext<T>();
  const id = useId();
  const error = (get(formState.errors, name) as { message?: string } | undefined)?.message;
  return (
    <div className={cn("grid content-start", className)}>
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
            "h-11 w-full rounded-md border border-input bg-card text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm",
            prefix ? "pl-8" : "pl-3.5",
            suffix ? "pr-20" : "pr-3.5",
          )}
          {...register(name)}
        />
        {suffix ? <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{suffix}</span> : null}
      </div>
      <div className="min-h-4 pt-1 text-[13px] leading-4">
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
    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center justify-between gap-4 py-1.5 sm:col-span-2">
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        {hint ? <span className="block text-[13px] leading-snug text-muted-foreground">{hint}</span> : null}
      </span>
      <input
        id={id}
        type="checkbox"
        role="switch"
        className="relative h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-foreground/15 transition-colors before:absolute before:left-0.5 before:top-0.5 before:size-5 before:rounded-full before:bg-white before:shadow before:transition-transform checked:bg-[var(--success)] checked:before:translate-x-5 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        {...register(name)}
      />
    </label>
  );
}

// ----- Your Studio -----

export function StudioSection({ initial, logoUrl, next }: { initial: StudioSectionInput; logoUrl: string | null } & GuideProps) {
  // A saved phone number and ABN are shown the way people write them. They are stored tidied.
  const form = useForm<StudioSectionInput>({ resolver: zodResolver(studioSectionSchema), mode: "onTouched", defaultValues: { ...initial, phone: formatAuPhone(initial.phone), abn: formatAbn(initial.abn) } });
  return (
    <Section label="Studio details" form={form} action={saveStudioSection} done="Studio details saved" next={next}>
      <Group title="How Your Studio Appears" text="You are the Designer on every proposal. These sit at the foot of each page.">
        <div className="sm:col-span-2">
          <TextField<StudioSectionInput> name="legalName" label="Business Name on Proposals" maxLength={200} autoComplete="organization" hint="Your registered business name" />
        </div>
        <TextField<StudioSectionInput> name="abn" label="ABN" inputMode="numeric" maxLength={14} autoComplete="off" hint="Optional, 11 digits" />
        <PhoneField<StudioSectionInput> name="phone" label="Phone" autoComplete="tel" />
        <div className="sm:col-span-2">
          <TextField<StudioSectionInput> name="address" label="Studio Address" maxLength={300} autoComplete="street-address" />
        </div>
        <EmailField<StudioSectionInput> name="email" label="Email" autoComplete="email" />
        <TextField<StudioSectionInput> name="website" label="Website" inputMode="url" autoComplete="url" hint="Shown at the foot of every page" />
        <div className="sm:col-span-2">
          <TextField<StudioSectionInput> name="signatories" label="Who Signs for the Studio" maxLength={600} autoComplete="off" hint="One or more names, separated by commas" />
        </div>
        <StudioReadsAs />
      </Group>
      <Group title="Logo" text="Your logo sits at the top of every proposal.">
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

function StudioReadsAs() {
  const { control } = useFormContext<StudioSectionInput>();
  const [name, address] = useWatch({ control, name: ["legalName", "address"] });
  const text = [name?.trim(), address?.trim() && `of ${address.trim()}`].filter(Boolean).join(" ");
  return <ReadsAs before="This agreement is between the Client and" value={text} after="(the Designer)." empty="your business name and address" />;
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

export function FeesSection({ initial, financeDeposit, next }: { initial: FeesSectionInput; financeDeposit: string } & GuideProps) {
  const form = useForm<FeesSectionInput>({ resolver: zodResolver(feesSectionSchema), mode: "onTouched", defaultValues: initial });
  const method = useWatch({ control: form.control, name: "feeMethod" });
  const name = useId();
  return (
    <Section label="Fees" form={form} action={saveFeesSection} done="Fees saved" next={next}>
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
        <UnitField<FeesSectionInput> name="depositPercent" label="Deposit on Signing" suffix="% of the fee" hint={`Finance uses ${financeDeposit} unless you change it here`} />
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

export function PaymentSection({ initial, next }: { initial: PaymentSectionInput } & GuideProps) {
  const form = useForm<PaymentSectionInput>({ resolver: zodResolver(paymentSectionSchema), mode: "onTouched", defaultValues: initial });
  const interest = useWatch({ control: form.control, name: "chargeInterest" });
  return (
    <Section label="Payment and delivery" form={form} action={savePaymentSection} done="Payment and delivery saved" next={next}>
      <Group title="Invoices">
        <UnitField<PaymentSectionInput> name="paymentDays" label="Invoices Due Within" inputMode="numeric" suffix="days" />
        <div />
        <Toggle<PaymentSectionInput> name="chargeInterest" label="Charge Interest on Late Payments" hint="Only after a written reminder, never on an amount in dispute" />
        {interest ? <UnitField<PaymentSectionInput> name="interestRate" label="Interest Rate" suffix="% a year" /> : null}
      </Group>
      <Group title="Ordering and Delivery">
        <UnitField<PaymentSectionInput> name="orderDeposit" label="Deposit to Place Orders" suffix="% of the order" hint="Items are ordered once this is paid" />
        <UnitField<PaymentSectionInput> name="damageReportDays" label="Report Damage Within" inputMode="numeric" suffix="business days" hint="After delivery" />
        <UnitField<PaymentSectionInput> name="storageDays" label="Free Storage" inputMode="numeric" suffix="days" hint="Then storage is charged at cost" />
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
            <input aria-label={`${label}, point ${i + 1}`} className="h-10 min-w-0 flex-1 rounded-md border border-input bg-card px-3 text-sm pointer-coarse:h-11" {...register(`${name}.${i}.text` as Path<TypesSectionInput>)} />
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
      <div className="grid gap-1">
        <TextField<TypesSectionInput> name={`${type}.serviceName`} label="What the Service Is Called" maxLength={200} autoComplete="off" />
        <ReadsAs before="This agreement is made in respect of the" value={values?.serviceName} after="of the client's home." empty="your service" />
      </div>
      {parts.fields.map((f, i) => (
        <div key={f.id} className="grid gap-3 rounded-xl bg-background/60 p-4 ring-1 ring-foreground/[0.06]">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <TextField<TypesSectionInput> name={`${type}.scope.${i}.heading`} label={`Part ${i + 1} of the Scope`} maxLength={120} autoComplete="off" />
            </div>
            <div className="mt-6 flex gap-1.5">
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
          <TextAreaField<TypesSectionInput> name={`${type}.scope.${i}.list.lead`} label="Opening Line" rows={2} />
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
    <aside aria-label="Preview" className="rounded-2xl bg-card px-5 py-5 text-[14px] shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:px-6 xl:sticky xl:top-20">
      <p className="mb-1 text-xs font-medium text-muted-foreground">How the Client Reads It</p>
      <p className="mb-3 text-sm font-semibold">Scope of Services</p>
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

const typeTiles: Record<ProposalType, { icon: LucideIcon; line: string }> = {
  furniture_styling: { icon: Sofa, line: "Furniture, decor and styling for rooms" },
  interiors_finishes: { icon: Hammer, line: "Finishes, fixtures and surfaces" },
  full_interior_design: { icon: Sparkles, line: "Both, from the first idea to the last cushion" },
};

export function TypesSection({ initial, revisionRounds, next }: { initial: TypesSectionInput; revisionRounds: string } & GuideProps) {
  const form = useForm<TypesSectionInput>({ resolver: zodResolver(typesSectionSchema), mode: "onTouched", defaultValues: initial as DefaultValues<TypesSectionInput> });
  const [type, setType] = useState<ProposalType>("furniture_styling");
  return (
    <Section label="Proposal types" form={form} action={saveTypesSection} done="Proposal types saved" next={next}>
      <div role="tablist" aria-label="Kind of proposal" className="grid gap-2 sm:grid-cols-3">
        {proposalTypes.map((t) => {
          const Icon = typeTiles[t].icon;
          const on = type === t;
          return (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setType(t)}
              className={cn("flex min-h-11 items-start gap-3 rounded-xl bg-card p-3.5 text-left ring-1 transition-colors", on ? "ring-2 ring-foreground" : "ring-foreground/10 hover:ring-foreground/25")}
            >
              <Icon aria-hidden className={cn("mt-0.5 size-5 shrink-0", on ? "text-foreground" : "text-muted-foreground")} strokeWidth={1.6} />
              <span className="min-w-0">
                <span className="block text-sm font-medium">{proposalTypeLabels[t]}</span>
                <span className="block text-[13px] leading-snug text-muted-foreground">{typeTiles[t].line}</span>
              </span>
            </button>
          );
        })}
      </div>
      {proposalTypes.map((t) => (
        <div key={t} role="tabpanel" hidden={type !== t} aria-label={proposalTypeLabels[t]} className="grid items-start gap-6 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div className="rounded-2xl bg-card px-5 py-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:px-6">
            <p className="mb-4 text-sm leading-5 text-muted-foreground">Each proposal starts from this. AI then fits it to the rooms and notes.</p>
            {type === t ? <TypeEditor type={t} /> : null}
          </div>
          {type === t ? <TypePreview type={t} revisionRounds={revisionRounds} /> : null}
        </div>
      ))}
    </Section>
  );
}

// ----- Sending -----

export function SendingSection({ initial, studioName, next }: { initial: SendingSectionInput; studioName: string } & GuideProps) {
  const form = useForm<SendingSectionInput>({ resolver: zodResolver(sendingSectionSchema), mode: "onTouched", defaultValues: initial });
  const [reminders, message] = useWatch({ control: form.control, name: ["reminders", "message"] });
  return (
    <Section label="Sending" form={form} action={saveSendingSection} done="Sending settings saved" next={next}>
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
        <Toggle<SendingSectionInput> name="reminders" label="Send a Reminder" hint="One email with a fresh link before it runs out, if not signed" />
        {reminders ? (
          <SelectField<SendingSectionInput>
            name="reminderDays"
            label="Remind Them"
            placeholder="Choose"
            options={["1", "2", "3", "5", "7"].map((d) => ({ value: d, label: `${d} ${d === "1" ? "day" : "days"} before it runs out` }))}
          />
        ) : null}
      </Group>
      <Group title="Email Message" text="Added to the email with each proposal. Leave empty for the standard email.">
        <div className="sm:col-span-2">
          <TextAreaField<SendingSectionInput> name="message" label="Your Message" rows={4} maxLength={1500} hint="Such as a thank you for the meeting" />
        </div>
        <div className="rounded-xl bg-background/60 p-4 text-sm leading-relaxed ring-1 ring-foreground/[0.06] sm:col-span-2">
          <p className="mb-1 text-xs font-medium text-foreground/70">How the Email Reads</p>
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
      <Group title="Your Choices" text="Everything else in the standard terms keeps the recommended wording.">
        {termChoices.map((c) => (
          <Toggle<ChoicesInput> key={c.key} name={c.key} label={c.question} hint={c.hint} />
        ))}
      </Group>
    </Section>
  );
}
