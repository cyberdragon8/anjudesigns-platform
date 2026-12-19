"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, ArrowLeft, ArrowRight, Check, ChevronDown, Eye, HelpCircle, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { FormProvider, useFieldArray, useForm, useFormContext, useWatch, type Path } from "react-hook-form";
import { toast } from "sonner";
import { createLead, readEnquiry, updateLead } from "@/app/(app)/leads/actions";
import { deleteAgreement, redraftAgreement, refreshStudioDetails, saveAgreement, startAgreement } from "@/app/(app)/proposals/actions";
import { applyServerErrors, EmailField, FormError, genericFailure, PhoneField, SelectField, TextAreaField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { dangerOutline, Pill } from "@/components/ui/panel";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { leadSources } from "@/lib/leads/pipeline";
import {
  agreementUpdatesFromLead,
  budgetRanges,
  checkForm,
  checkProposal,
  commonRooms,
  emptyLead,
  fillFromEnquiry,
  hasRoom,
  leadProposalPreview,
  noteKeys,
  noteLine,
  projectKinds,
  safeAgreementForm,
  setNoteLine,
  stepAfter,
  stepForLeadField,
  timings,
  toggleRoom,
  workspaceSteps,
  type FinanceFacts,
  type Readiness,
  type WorkspaceStep,
} from "@/lib/leads/workspace";
import { formatMoney, moneyInputValue, parseMoney } from "@/lib/pricing/money";
import { feeBreakdown, suggestFee } from "@/lib/proposals/fees";
import { formFromContent, roomsFromText, type AgreementForm } from "@/lib/proposals/form";
import { isProposalType, proposalTypeLabels, proposalTypes, type AgreementContent, type ProposalSettings, type ProposalType } from "@/lib/proposals/types";
import { cn } from "@/lib/utils";
import { formatAuPhone } from "@/lib/validation/common";
import { enquirySchema, leadSchema, type EnquiryInput, type LeadInput } from "@/lib/validation/leads";
import { agreementFormSchema } from "@/lib/validation/proposals";
import { FeeSummary, MoreWording, ScopeSections, WordingField } from "./agreement-builder";
import { AgreementRequests, SendAgreementForm, type AgreementRequestRow, type DayChoice } from "./send-panel";
import { PreviewSheet, ScaledPaper } from "./workspace-preview";

// The New Lead and Proposal workspace. On the left, the lead and its proposal in four steps: Client, Project,
// Proposal and Send. On the right, the agreement exactly as the client will read it, following every change.
// The same screen adds a new lead, writes the proposal for an existing one, and edits a draft proposal later.
// Saving uses the same actions as everywhere else, so the lead and proposal records and their pages are the same.

export type WorkspaceAgreement = {
  id: string;
  initial: AgreementForm;
  base: AgreementContent;
  send: {
    defaults: { name: string; email: string; days: string };
    days: DayChoice[];
  };
  requests: AgreementRequestRow[];
  canDelete: boolean;
  // Where deleting the draft goes back to.
  projectId: string | null;
};

export type WorkspaceProps = {
  title: string;
  meta?: ReactNode;
  actions?: ReactNode;
  helpHref: string | null;
  lead: { id: string; values: LeadInput } | null;
  agreement: WorkspaceAgreement | null;
  settings: ProposalSettings;
  finance: FinanceFacts;
  readiness: Readiness;
  initialStep: WorkspaceStep;
};

const typeTitle = (t: ProposalType) => proposalTypeLabels[t];
const fixMessage = "Some details need fixing. Check the fields marked in red.";

// The latest value, once typing has paused, so the preview is not redrawn on every key.
function useSettled<T>(value: T, ms = 250): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled((prev) => (JSON.stringify(prev) === JSON.stringify(value) ? prev : value)), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

// A small on or off choice, such as a room to add.
function Chip({ on, onClick, children, label }: { on: boolean; onClick: () => void; children: ReactNode; label?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center gap-1 rounded-full px-3 text-[13px] font-medium ring-1 ring-inset transition-colors pointer-coarse:h-10",
        on ? "bg-foreground text-background ring-foreground" : "bg-card text-foreground/80 ring-foreground/15 hover:text-foreground hover:ring-foreground/35",
      )}
    >
      {on ? <Check aria-hidden className="size-3.5" /> : null}
      {children}
    </button>
  );
}

function ChipGroup({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="grid gap-1.5">
      <p id={id} className="text-sm font-medium">
        {label}
        {hint ? <span className="ml-2 font-normal text-muted-foreground">{hint}</span> : null}
      </p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

// A soft highlight on a field just filled from the enquiry, until the designer changes it.
function Filled({ on, onEdit, wide, children }: { on: boolean; onEdit: () => void; wide?: boolean; children: ReactNode }) {
  return (
    <div onInput={on ? onEdit : undefined} className={cn("rounded-lg transition-colors duration-500", wide && "sm:col-span-2", on && "-mx-2 bg-brand/[0.07] px-2 pt-1 ring-1 ring-brand/20")}>
      {children}
    </div>
  );
}

function SectionTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 className="text-[1.2rem] leading-tight">{title}</h2>
      {children}
    </div>
  );
}

// ----- Step 1 and 2 for a lead -----

function EnquiryBox({ onFill }: { onFill: (draft: Parameters<typeof fillFromEnquiry>[1]) => void }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panel = useId();
  const enquiry = useForm<EnquiryInput>({
    resolver: zodResolver(enquirySchema),
    mode: "onTouched",
    defaultValues: { text: "" },
  });
  const read = enquiry.handleSubmit(async (values) => {
    setError(null);
    const result = await readEnquiry(values).catch(() => null);
    if (!result) return setError(genericFailure);
    if (!result.ok) return "fieldErrors" in result ? applyServerErrors<EnquiryInput>(enquiry.setError, result.fieldErrors) : undefined;
    onFill(result.draft);
    enquiry.reset({ text: "" });
    setOpen(false);
  });
  return (
    <section aria-label="Read an enquiry" className="mb-4 rounded-xl bg-background/60 ring-1 ring-foreground/[0.07]">
      <button type="button" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2 text-left">
        <span className="flex min-w-0 items-center gap-2.5">
          <Sparkles aria-hidden className="size-4 shrink-0 text-plum" strokeWidth={1.8} />
          <span className="text-sm font-medium">Paste an Enquiry</span>
          <span className="hidden truncate text-[13px] text-muted-foreground sm:inline">Fill the details from an email or website form</span>
        </span>
        <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open ? (
        <div id={panel} className="border-t border-border/70 px-4 pb-3 pt-2">
          <FormProvider {...enquiry}>
            <form onSubmit={read} noValidate aria-label="Paste an enquiry" className="grid gap-1">
              <TextAreaField<EnquiryInput> name="text" label="Enquiry Text" rows={4} className="min-h-24" />
              <FormError message={error} />
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" variant="outline" disabled={enquiry.formState.isSubmitting}>
                  {enquiry.formState.isSubmitting ? "Reading" : "Fill From Enquiry"}
                </Button>
                <p className="text-[13px] text-muted-foreground">AI reads it. Check what it fills in.</p>
              </div>
            </form>
          </FormProvider>
        </div>
      ) : null}
    </section>
  );
}

function LeadClientFields({ filled, unmark }: { filled: Set<string>; unmark: (name: string) => void }) {
  const f = (name: keyof LeadInput) => ({
    on: filled.has(name),
    onEdit: () => unmark(name),
  });
  return (
    <div className="grid gap-x-4 sm:grid-cols-2">
      <Filled {...f("clientName")}>
        <TextField<LeadInput> name="clientName" label="Client Name" maxLength={120} autoComplete="off" hint="Required. A person, a couple or a company" />
      </Filled>
      <Filled {...f("contactName")}>
        <TextField<LeadInput> name="contactName" label="Contact Name" maxLength={120} autoComplete="off" hint="Optional. The person you talk to" />
      </Filled>
      <Filled {...f("email")}>
        <EmailField<LeadInput> name="email" label="Email Address" />
      </Filled>
      <Filled {...f("phone")}>
        <PhoneField<LeadInput> name="phone" label="Mobile" />
      </Filled>
      <Filled {...f("siteAddress")}>
        <TextField<LeadInput> name="siteAddress" label="Suburb or Address" maxLength={300} autoComplete="off" hint="Where the work is" />
      </Filled>
      <Filled {...f("source")}>
        <SelectField<LeadInput> name="source" label="How They Found You" placeholder="Choose" options={leadSources} />
      </Filled>
    </div>
  );
}

function LeadProjectFields({ filled, unmark }: { filled: Set<string>; unmark: (name: string) => void }) {
  const { control, setValue, getValues } = useFormContext<LeadInput>();
  const [rooms, notes] = useWatch({ control, name: ["rooms", "notes"] });
  const f = (name: keyof LeadInput) => ({
    on: filled.has(name),
    onEdit: () => unmark(name),
  });
  const set = (name: "rooms" | "notes" | "budget", value: string) => setValue(name, value, { shouldDirty: true, shouldValidate: true });
  const answer = (key: string, value: string) => set("notes", setNoteLine(getValues("notes"), key, noteLine(getValues("notes"), key) === value ? null : value));
  const kind = noteLine(notes ?? "", noteKeys.kind);
  const range = noteLine(notes ?? "", noteKeys.budget);
  const timing = noteLine(notes ?? "", noteKeys.timing);
  return (
    <div className="grid gap-4">
      <ChipGroup label="Project Type">
        {projectKinds.map((k) => (
          <Chip key={k} on={kind === k} onClick={() => answer(noteKeys.kind, k)}>
            {k}
          </Chip>
        ))}
      </ChipGroup>
      <div className="grid gap-2">
        <ChipGroup label="Rooms" hint="Tap to add or take out">
          {commonRooms.map((r) => (
            <Chip key={r} on={hasRoom(rooms ?? "", r)} onClick={() => set("rooms", toggleRoom(getValues("rooms"), r))}>
              {r}
            </Chip>
          ))}
        </ChipGroup>
        <Filled {...f("rooms")}>
          <TextField<LeadInput> name="rooms" label="Room List" maxLength={1500} autoComplete="off" hint="Separate rooms with commas. Type any room not listed" />
        </Filled>
      </div>
      <div className="grid gap-2">
        <ChipGroup label="Budget Range">
          {budgetRanges.map((b) => (
            <Chip
              key={b.label}
              on={range === b.label}
              onClick={() => {
                const picking = range !== b.label;
                answer(noteKeys.budget, b.label);
                if (picking) set("budget", moneyInputValue(b.estimateCents));
              }}
            >
              {b.label}
            </Chip>
          ))}
        </ChipGroup>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Filled {...f("budget")}>
            <TextField<LeadInput> name="budget" label="Budget Estimate (AUD)" inputMode="decimal" before="$" hint="Including GST. A range fills the middle" />
          </Filled>
        </div>
      </div>
      <ChipGroup label="Timing">
        {timings.map((t) => (
          <Chip key={t} on={timing === t} onClick={() => answer(noteKeys.timing, t)}>
            {t}
          </Chip>
        ))}
      </ChipGroup>
      <Filled {...f("notes")}>
        <TextAreaField<LeadInput> name="notes" label="Notes" rows={5} className="min-h-28" count={6000} hint="What they want and anything from the first call. The scope is drafted from these" />
      </Filled>
    </div>
  );
}

// ----- Step 1 and 2 for a proposal written for a project, which has no lead -----

function AgreementClientFields() {
  return (
    <div className="grid gap-x-4 sm:grid-cols-2">
      <TextField<AgreementForm> name="client.name" label="Client Name" maxLength={160} autoComplete="off" />
      <TextField<AgreementForm> name="client.attention" label="Contact Name" maxLength={160} autoComplete="off" hint="Optional. The person to address" />
      <EmailField<AgreementForm> name="client.email" label="Email Address" />
      <PhoneField<AgreementForm> name="client.phone" label="Mobile" />
      <div className="sm:col-span-2">
        <TextField<AgreementForm> name="siteAddress" label="Suburb or Address" maxLength={300} autoComplete="off" />
      </div>
    </div>
  );
}

function AgreementProjectFields() {
  const { control, setValue, getValues } = useFormContext<AgreementForm>();
  const rooms = useWatch({ control, name: "rooms" });
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <ChipGroup label="Rooms" hint="Tap to add or take out">
          {commonRooms.map((r) => (
            <Chip
              key={r}
              on={hasRoom(rooms ?? "", r)}
              onClick={() =>
                setValue("rooms", toggleRoom(getValues("rooms"), r), {
                  shouldDirty: true,
                })
              }
            >
              {r}
            </Chip>
          ))}
        </ChipGroup>
        <TextField<AgreementForm> name="rooms" label="Room List" maxLength={1500} autoComplete="off" hint="Separate rooms with commas. Fills {roomList}" />
      </div>
      <div className="grid gap-x-4 sm:grid-cols-2">
        <TextField<AgreementForm> name="budgetAmount" label="Budget Estimate (AUD)" inputMode="decimal" before="$" hint="Including GST. Fills {budget}" />
      </div>
    </div>
  );
}

// ----- Step 3 -----

function TypeTiles({ value, onChange, settings, feeFor }: { value: ProposalType | ""; onChange: (t: ProposalType) => void; settings: ProposalSettings; feeFor: (t: ProposalType) => number }) {
  return (
    <div role="radiogroup" aria-label="Proposal Type" className="grid gap-2 sm:grid-cols-3">
      {proposalTypes.map((t) => {
        const on = value === t;
        const fee = feeFor(t);
        return (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={typeTitle(t)}
            onClick={() => onChange(t)}
            className={cn(
              "grid content-start gap-1 rounded-xl p-3.5 text-left ring-1 ring-inset transition-colors",
              on ? "bg-foreground/[0.04] ring-2 ring-foreground" : "bg-card ring-foreground/12 hover:ring-foreground/30",
            )}
          >
            <span className="flex items-start justify-between gap-2">
              <span className="text-[15px] font-medium leading-snug">{typeTitle(t)}</span>
              {on ? <Check aria-hidden className="mt-0.5 size-4 shrink-0" /> : null}
            </span>
            <span className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">{settings.types[t].serviceName}</span>
            {fee > 0 ? <span className="mt-1 text-[13px]">From {formatMoney(fee)} + GST</span> : null}
          </button>
        );
      })}
    </div>
  );
}

function ReadinessNotice({ readiness }: { readiness: Readiness }) {
  if (readiness.ready) return null;
  return (
    <p className="mb-4 flex items-start gap-2 text-sm text-clay">
      <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>
        Proposal Settings are not finished: {readiness.missing.charAt(0).toLowerCase() + readiness.missing.slice(1)}.{" "}
        <Link href={readiness.href} className="font-medium underline underline-offset-4">
          Finish Proposal Settings
        </Link>
      </span>
    </p>
  );
}

function Checks({ missing, unknown }: { missing: string[]; unknown: string[] }) {
  if (!missing.length && !unknown.length) {
    return (
      <p role="status" className="flex items-start gap-2 text-sm text-[var(--success)]">
        <Check aria-hidden className="mt-0.5 size-4 shrink-0" />
        Everything needed is filled in.
      </p>
    );
  }
  return (
    <div role="status" className="grid gap-1 text-sm text-clay">
      {missing.length ? (
        <p className="flex items-start gap-2">
          <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>Before sending, fill in {missing.join(", ")}.</span>
        </p>
      ) : null}
      {unknown.length ? (
        <p className="flex items-start gap-2">
          <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>Unknown placeholders: {unknown.map((u) => `{${u}}`).join(", ")}. Check the spelling.</span>
        </p>
      ) : null}
    </div>
  );
}

// ----- The workspace -----

export function ProposalWorkspace({ title, meta, actions, helpHref, lead, agreement, settings, finance, readiness, initialStep }: WorkspaceProps) {
  const router = useRouter();
  const [step, setStepState] = useState<WorkspaceStep>(initialStep);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "save" | "finish" | "draft" | "redraft" | "studio" | "delete">(null);
  const [filled, setFilled] = useState<Set<string>>(new Set());
  const [redraftNotes, setRedraftNotes] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const top = useRef<HTMLDivElement | null>(null);
  const tabsId = useId();

  // The lead's details are on the left whenever there is a lead, or one is being added. A proposal written for a
  // project has no lead, so its own client details are shown instead.
  const leadMode = !agreement || Boolean(lead);
  const leadForm = useForm<LeadInput>({
    resolver: zodResolver(leadSchema),
    mode: "onTouched",
    defaultValues: lead ? { ...lead.values, phone: formatAuPhone(lead.values.phone) } : emptyLead,
  });
  const [fallback] = useState<AgreementForm>(
    () =>
      agreement?.initial ??
      formFromContent(
        leadProposalPreview({
          settings,
          finance,
          lead: emptyLead,
          type: "furniture_styling",
        }).content,
        "furniture_styling",
      ),
  );
  const agreementForm = useForm<AgreementForm>({
    resolver: zodResolver(agreementFormSchema),
    mode: "onTouched",
    defaultValues: {
      ...fallback,
      client: {
        ...fallback.client,
        phone: formatAuPhone(fallback.client.phone),
      },
    },
  });
  // One list of terms, shared by the quick choices and the full list, so both always agree.
  const clauseArray = useFieldArray({
    control: agreementForm.control,
    name: "clauses",
  });

  const leadValues = useWatch({ control: leadForm.control }) as LeadInput;
  const agreementValues = useWatch({
    control: agreementForm.control,
  }) as AgreementForm;
  const leadDirty = leadForm.formState.isDirty;
  const agreementDirty = agreementForm.formState.isDirty;
  const dirty = (leadMode && leadDirty) || (Boolean(agreement) && agreementDirty);

  // Once a proposal is started, a change to the lead's details is copied into the proposal, so the preview follows.
  useEffect(() => {
    if (!agreement || !lead) return;
    let prev = { ...leadForm.getValues() };
    return leadForm.subscribe({
      formState: { values: true },
      callback: ({ values }) => {
        const next = { ...values };
        const updates = agreementUpdatesFromLead(prev, next, {
          clientAddress: agreementForm.getValues("client.address"),
          siteAddress: agreementForm.getValues("siteAddress"),
        });
        for (const [path, value] of updates) agreementForm.setValue(path, value, { shouldDirty: true });
        prev = next;
      },
    });
  }, [agreement, lead, leadForm, agreementForm]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const closePreview = useCallback(() => setPreviewOpen(false), []);

  const setStep = useCallback((next: WorkspaceStep) => {
    setStepState(next);
    setFormError(null);
    const url = new URL(window.location.href);
    url.searchParams.set("step", next);
    window.history.replaceState(window.history.state, "", url);
    const el = top.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
  }, []);

  // ----- What the preview shows -----
  const leadType: ProposalType | "" = isProposalType(leadValues.proposalType) ? leadValues.proposalType : "";
  const type: ProposalType | "" = agreement ? agreementValues.type : leadType;
  const settledLead = useSettled(leadValues);
  const settledAgreement = useSettled(agreementValues);
  const check = useMemo(() => {
    if (agreement) return checkForm(safeAgreementForm(settledAgreement, agreement.base, agreement.initial), agreement.base);
    const t = isProposalType(settledLead.proposalType) ? settledLead.proposalType : "furniture_styling";
    return checkProposal(
      leadProposalPreview({
        settings,
        finance,
        lead: { ...emptyLead, ...settledLead },
        type: t,
      }).content,
      t,
    );
  }, [agreement, settledAgreement, settledLead, settings, finance]);

  // The fee the studio's fee rules suggest, for each type, from the rooms and budget as they are now.
  const roomCount = roomsFromText((agreement ? agreementValues.rooms : leadValues.rooms) ?? "").length;
  const budgetText = (agreement ? agreementValues.budgetAmount : leadValues.budget) ?? "";
  const budgetCents = budgetText.trim() ? parseMoney(budgetText) : null;
  const feeFor = useCallback((t: ProposalType) => suggestFee({ rules: settings.feeRules, type: t, roomCount, budgetCents }), [settings.feeRules, roomCount, budgetCents]);
  const suggestion = feeFor(type || "furniture_styling");

  // ----- Saving -----

  // Checks and saves whatever has changed: the lead, then the proposal. Opens the step with any problem.
  const saveAll = async (): Promise<{
    leadId: string | null;
    created: boolean;
  } | null> => {
    setFormError(null);
    if (leadMode && !(await leadForm.trigger())) {
      const first = Object.keys(leadForm.formState.errors)[0];
      if (first) setStep(stepForLeadField(first));
      setFormError(fixMessage);
      return null;
    }
    if (agreement && !(await agreementForm.trigger())) {
      const errors = agreementForm.formState.errors;
      setStep(!lead && (errors.client || errors.siteAddress) ? "client" : !lead && (errors.rooms || errors.budgetAmount) ? "project" : "proposal");
      setFormError(fixMessage);
      return null;
    }
    let leadId = lead?.id ?? null;
    let created = false;
    if (leadMode && (!leadId || leadForm.formState.isDirty)) {
      const values = leadForm.getValues();
      const result = await (leadId ? updateLead(leadId, values) : createLead(values)).catch(() => null);
      if (!result) {
        setFormError(genericFailure);
        return null;
      }
      if (!result.ok) {
        if ("fieldErrors" in result) {
          applyServerErrors<LeadInput>(leadForm.setError, result.fieldErrors);
          const first = Object.keys(result.fieldErrors)[0];
          if (first) setStep(stepForLeadField(first));
          setFormError(fixMessage);
        } else setFormError(result.formError);
        return null;
      }
      if (!leadId && "id" in result && typeof result.id === "string") {
        leadId = result.id;
        created = true;
      }
      leadForm.reset(values);
    }
    if (agreement && agreementForm.formState.isDirty) {
      const values = agreementForm.getValues();
      const result = await saveAgreement(agreement.id, values).catch(() => null);
      if (!result) {
        setFormError(genericFailure);
        return null;
      }
      if (!result.ok) {
        if ("fieldErrors" in result) applyServerErrors<AgreementForm>(agreementForm.setError, result.fieldErrors);
        setFormError("formError" in result ? result.formError : fixMessage);
        return null;
      }
      agreementForm.reset(values);
    }
    return { leadId, created };
  };

  const save = async () => {
    setBusy("save");
    const done = await saveAll();
    setBusy(null);
    if (!done) return;
    if (done.created && done.leadId) {
      toast.success("Lead added");
      router.replace(`/leads/${done.leadId}/proposal?step=${step}`);
      return;
    }
    toast.success(agreement ? "Proposal saved" : "Lead saved");
    router.refresh();
  };

  const finishLater = async () => {
    setBusy("finish");
    const done = await saveAll();
    setBusy(null);
    if (!done) return;
    toast.success(done.created ? "Lead added" : "Saved");
    router.push(done.leadId ? `/leads/${done.leadId}` : agreement?.projectId ? `/projects/${agreement.projectId}/proposal` : "/leads");
  };

  // Starts the proposal through the usual path: the lead is saved, then the proposal is written from the studio's
  // standard wording with the scope drafted from the notes.
  const draftScope = async () => {
    if (!leadType) return setFormError("Choose the kind of proposal first.");
    setBusy("draft");
    const done = await saveAll();
    if (!done?.leadId) return setBusy(null);
    const result = await startAgreement({ leadId: done.leadId }, { type: leadType, notes: "" }).catch(() => null);
    if (!result?.ok) {
      setBusy(null);
      setFormError(result && "formError" in result ? result.formError : genericFailure);
      // The lead was added on the way, so carry on from its own address rather than adding it twice.
      if (done.created) router.replace(`/leads/${done.leadId}/proposal?step=proposal`);
      return;
    }
    toast.success(result.drafted ? "Scope drafted. Read it through and edit anything." : "Proposal started from your standard wording.");
    router.push(`/proposals/${result.id}?step=proposal`);
  };

  const redraft = async () => {
    if (!agreement) return;
    setBusy("redraft");
    const done = await saveAll();
    if (!done) return setBusy(null);
    const result = await redraftAgreement(agreement.id, {
      notes: redraftNotes,
    }).catch(() => null);
    setBusy(null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return setFormError("formError" in result ? result.formError : genericFailure);
    toast.success("Scope drafted again. Read it through.");
    router.refresh();
  };

  const refreshStudio = async () => {
    if (!agreement) return;
    setBusy("studio");
    const result = await refreshStudioDetails(agreement.id).catch(() => null);
    setBusy(null);
    if (!result?.ok) return setFormError(result && "formError" in result ? result.formError : genericFailure);
    toast.success("Studio details updated from Proposal Settings");
    router.refresh();
  };

  const removeDraft = async () => {
    if (!agreement) return;
    setBusy("delete");
    const result = await deleteAgreement(agreement.id).catch(() => null);
    setBusy(null);
    if (!result?.ok) return setFormError(result && "formError" in result ? result.formError : genericFailure);
    toast.success("Draft deleted");
    router.push(result.leadId ? `/leads/${result.leadId}` : result.projectId ? `/projects/${result.projectId}/proposal` : "/leads");
  };

  const chooseType = (t: ProposalType) => {
    if (leadMode) leadForm.setValue("proposalType", t, { shouldDirty: true });
    if (agreement) agreementForm.setValue("type", t, { shouldDirty: true });
  };

  const applyStandardWording = () => {
    if (!agreement || !type) return;
    const t = settings.types[type];
    agreementForm.setValue("serviceName", t.serviceName, { shouldDirty: true });
    agreementForm.setValue("scopeIntro", t.scopeIntro, { shouldDirty: true });
    agreementForm.setValue(
      "scope",
      t.scope.map((s) => ({ ...s })),
      { shouldDirty: true },
    );
    agreementForm.setValue("deliverables", t.deliverables, {
      shouldDirty: true,
    });
    agreementForm.setValue("budgetLabel", t.budgetLabel, { shouldDirty: true });
    agreementForm.setValue("budgetText", t.budgetText, { shouldDirty: true });
    toast.success(`Standard ${typeTitle(type)} wording added. Save to keep it.`);
  };

  const onFill = (draft: Parameters<typeof fillFromEnquiry>[1]) => {
    const { values, filled: keys } = fillFromEnquiry(leadForm.getValues(), draft);
    for (const key of keys)
      leadForm.setValue(key as Path<LeadInput>, values[key], {
        shouldDirty: true,
        shouldValidate: true,
      });
    setFilled(new Set(keys));
    toast.success(keys.length ? "Filled from the enquiry. Check the details." : "Nothing new found in the enquiry.");
  };
  const unmark = (name: string) =>
    setFilled((prev) => {
      if (!prev.has(name)) return prev;
      const next = new Set(prev);
      next.delete(name);
      return next;
    });

  // ----- Steps -----

  const done: Record<WorkspaceStep, boolean> = {
    client: leadMode ? (leadValues.clientName ?? "").trim().length >= 2 : (agreementValues.client?.name ?? "").trim().length >= 2,
    project: roomCount > 0 || Boolean(budgetCents) || Boolean(leadMode && (leadValues.notes ?? "").trim()),
    proposal: Boolean(agreement),
    send: false,
  };
  const current = workspaceSteps.find((s) => s.key === step)!;
  const index = workspaceSteps.indexOf(current);
  const saveLabel = agreement ? "Save Proposal" : "Save Lead";
  const fee = agreement ? feeBreakdown(parseMoney(agreementValues.feeExGst) ?? 0, agreement.base.fee.gstRegistered, agreement.base.fee.depositBps) : null;

  const leadFormLabel = lead ? "Lead details" : "New lead";
  const submitSave = (e: React.FormEvent) => {
    e.preventDefault();
    void save();
  };

  let body: ReactNode;
  if (step === "client") {
    body = leadMode ? (
      <>
        {!agreement ? <EnquiryBox onFill={onFill} /> : null}
        <FormProvider {...leadForm}>
          <form onSubmit={submitSave} noValidate aria-label={leadFormLabel}>
            <LeadClientFields filled={filled} unmark={unmark} />
          </form>
        </FormProvider>
      </>
    ) : (
      <FormProvider {...agreementForm}>
        <form onSubmit={submitSave} noValidate aria-label="Client details">
          <AgreementClientFields />
        </form>
      </FormProvider>
    );
  } else if (step === "project") {
    body = leadMode ? (
      <FormProvider {...leadForm}>
        <form onSubmit={submitSave} noValidate aria-label={leadFormLabel}>
          <LeadProjectFields filled={filled} unmark={unmark} />
        </form>
      </FormProvider>
    ) : (
      <FormProvider {...agreementForm}>
        <form onSubmit={submitSave} noValidate aria-label="Project details">
          <AgreementProjectFields />
        </form>
      </FormProvider>
    );
  } else if (step === "proposal") {
    body = (
      <>
        <ReadinessNotice readiness={readiness} />
        <section aria-label="Proposal type" className="mb-6">
          <SectionTitle title="Proposal Type">
            {agreement && type ? (
              <button type="button" className="text-[13px] text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={applyStandardWording}>
                Use the Standard {typeTitle(type)} Wording
              </button>
            ) : null}
          </SectionTitle>
          <TypeTiles value={type} onChange={chooseType} settings={settings} feeFor={(t) => feeFor(t).cents} />
        </section>
        {agreement ? (
          <FormProvider {...agreementForm}>
            <form onSubmit={submitSave} noValidate aria-label="Edit proposal" className="grid gap-6">
              <section aria-label="Design fee">
                <SectionTitle title="Design Fee" />
                <div className="grid gap-x-4 sm:grid-cols-3">
                  <TextField<AgreementForm> name="feeExGst" label="Design Fee Before GST (AUD)" inputMode="decimal" autoComplete="off" />
                  <TextField<AgreementForm> name="depositPercent" label="Deposit on Signing (%)" inputMode="decimal" autoComplete="off" />
                  <TextField<AgreementForm> name="balanceBusinessDays" label="Balance Due, Business Days Before" inputMode="numeric" autoComplete="off" />
                </div>
                <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="text-muted-foreground">
                    Suggested <span className="font-medium text-foreground">{formatMoney(suggestion.cents)}</span>. {suggestion.basis}
                  </span>
                  {moneyInputValue(suggestion.cents) !== agreementValues.feeExGst ? (
                    <button
                      type="button"
                      className="text-sm underline underline-offset-4"
                      onClick={() => agreementForm.setValue("feeExGst", moneyInputValue(suggestion.cents), { shouldDirty: true, shouldValidate: true })}
                    >
                      Use the Suggested Fee
                    </button>
                  ) : null}
                </div>
                <FeeSummary base={agreement.base} />
              </section>
              <section aria-label="Scope of services">
                <SectionTitle title="Scope of Services" />
                <div className="mb-4 grid gap-2 rounded-xl bg-background/60 p-3.5 ring-1 ring-foreground/[0.07]">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <Textarea
                      value={redraftNotes}
                      onChange={(e) => setRedraftNotes(e.target.value)}
                      rows={1}
                      aria-label="Anything to add for the draft"
                      placeholder="Anything to add, such as the outdoor area"
                      className="min-h-10 flex-1 bg-card"
                      maxLength={4000}
                    />
                    <Button type="button" variant="outline" disabled={busy !== null} onClick={redraft}>
                      <Sparkles aria-hidden className="size-4" />
                      {busy === "redraft" ? "Drafting" : "Draft Scope Again"}
                    </Button>
                  </div>
                  <p className="text-[13px] text-muted-foreground">
                    {busy === "redraft" ? "Drafting from your notes. This can take up to a minute." : "AI drafts the summary, scope and deliverables from your notes. Your terms stay as they are."}
                  </p>
                </div>
                <div className="grid gap-3">
                  <WordingField name="scopeIntro" label="Introduction" rows={3} />
                  <ScopeSections />
                </div>
              </section>
              <section aria-label="More of the proposal">
                <SectionTitle title="More of the Proposal" />
                <MoreWording clauses={clauseArray} />
              </section>
            </form>
          </FormProvider>
        ) : (
          <>
            <section aria-label="Design fee" className="mb-6">
              <SectionTitle title="Design Fee" />
              <p className="text-sm text-muted-foreground">
                Suggested <span className="font-medium text-foreground">{formatMoney(suggestion.cents)} + GST</span>. {suggestion.basis} You can change it once the proposal is drafted.
              </p>
            </section>
            <section aria-label="Scope of services">
              <SectionTitle title="Scope of Services" />
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <Button type="button" size="lg" disabled={busy !== null} onClick={draftScope}>
                  <Sparkles aria-hidden className="size-4" />
                  {busy === "draft" ? "Drafting" : "Draft Scope"}
                </Button>
                <p role="status" className="text-sm text-muted-foreground">
                  {busy === "draft" ? "Drafting from your notes. This can take up to a minute." : "Saves the lead and drafts the scope from your notes."}
                </p>
              </div>
              <p className="mt-3 text-[13px] text-muted-foreground">Until then, the preview shows your standard wording for {typeTitle(type || "furniture_styling")}.</p>
            </section>
          </>
        )}
      </>
    );
  } else {
    const rooms = roomsFromText((agreement ? agreementValues.rooms : leadValues.rooms) ?? "");
    const review: [string, string][] = [
      ["Client", (agreement ? agreementValues.client?.name : leadValues.clientName) || "Not added"],
      ["Email", (agreement ? agreementValues.client?.email : leadValues.email) || "Not added"],
      ["Site", (agreement ? agreementValues.siteAddress : leadValues.siteAddress) || "Not added"],
      ["Rooms", rooms.length ? rooms.join(", ") : "None yet"],
      ["Proposal Type", type ? typeTitle(type) : "Not chosen"],
      ["Design Fee", fee ? (fee.exGstCents ? `${formatMoney(fee.exGstCents)} + GST` : "Not set") : `${formatMoney(suggestion.cents)} + GST suggested`],
      ...(fee && fee.exGstCents ? ([["Deposit on Signing", formatMoney(fee.depositCents)]] as [string, string][]) : []),
      ["Scope", `${check.content.scope.filter((s) => s.heading.trim() || s.body.trim()).length} sections, ${check.doc.terms.length} terms`],
    ];
    body = (
      <div className="grid gap-6">
        <section aria-label="Review">
          <SectionTitle title="Review" />
          <dl className="grid overflow-hidden rounded-xl ring-1 ring-foreground/[0.07]">
            {review.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 border-b border-border/60 bg-background/60 px-3.5 py-2 text-sm last:border-b-0">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="break-words">{value}</dd>
              </div>
            ))}
          </dl>
          {agreement ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 text-[13px] text-muted-foreground">
              <span>
                Designer: <span className="text-foreground">{agreement.base.studio.legalName || "Not set yet"}</span>
              </span>
              <button type="button" className="min-h-10 underline underline-offset-4 hover:text-foreground disabled:opacity-50" disabled={busy !== null || dirty} onClick={refreshStudio}>
                {busy === "studio" ? "Updating" : "Refresh From Proposal Settings"}
              </button>
            </div>
          ) : null}
        </section>
        <section aria-label="Send for signature">
          <SectionTitle title="Send to Sign" />
          {agreement ? (
            <div className="grid gap-4">
              <Checks missing={check.missing} unknown={check.unknown} />
              <p className="text-sm text-muted-foreground">The client gets a private link by email. They read the agreement on any device and sign with their name. No account needed.</p>
              {agreement.requests.length ? (
                <div className="overflow-hidden rounded-xl ring-1 ring-foreground/[0.07] [&_li]:px-4! [&_li]:py-3!">
                  <AgreementRequests rows={agreement.requests} days={agreement.send.days} defaultDays={agreement.send.defaults.days} />
                </div>
              ) : null}
              <SendAgreementForm agreementId={agreement.id} defaults={agreement.send.defaults} days={agreement.send.days} disabledReason={dirty ? "Save your changes before sending." : null} />
            </div>
          ) : (
            <p className="flex items-start gap-2 text-sm text-clay">
              <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>
                Draft the proposal first.{" "}
                <button type="button" className="font-medium underline underline-offset-4" onClick={() => setStep("proposal")}>
                  Go to Proposal
                </button>
              </span>
            </p>
          )}
        </section>
        {leadMode ? (
          <section aria-label="Finish later" className="flex flex-wrap items-center gap-3 border-t border-border/70 pt-5">
            <Button type="button" variant="outline" disabled={busy !== null} onClick={finishLater}>
              {busy === "finish" ? "Saving" : "Save Lead and Finish Later"}
            </Button>
            <p className="text-sm text-muted-foreground">Everything is kept. Come back from the lead.</p>
          </section>
        ) : null}
        {agreement?.canDelete ? (
          <section aria-label="Delete draft" className="flex flex-wrap items-center gap-3 border-t border-border/70 pt-5">
            {confirmDelete ? (
              <>
                <p className="text-sm">This draft will be deleted. This cannot be undone.</p>
                <Button type="button" variant="destructive" disabled={busy !== null} onClick={removeDraft}>
                  {busy === "delete" ? "Deleting" : "Confirm Delete"}
                </Button>
                <button type="button" className="min-h-11 px-2 text-sm underline underline-offset-4" onClick={() => setConfirmDelete(false)}>
                  Keep It
                </button>
              </>
            ) : (
              <>
                <button type="button" className={dangerOutline} onClick={() => setConfirmDelete(true)}>
                  Delete This Draft
                </button>
                <p className="text-sm text-muted-foreground">Only a draft never sent can be deleted.</p>
              </>
            )}
          </section>
        ) : null}
      </div>
    );
  }

  return (
    <div ref={top} className="scroll-mt-4">
      <header className="rise mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="truncate text-[1.9rem] leading-tight sm:text-[2.1rem]">{title}</h1>
          {meta ? <div className="text-sm text-muted-foreground">{meta}</div> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {actions}
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-card px-4 font-medium ring-1 ring-inset ring-foreground/12 hover:ring-foreground/30 pointer-coarse:h-11 xl:hidden"
          >
            <Eye aria-hidden className="size-4" />
            Preview
          </button>
          {helpHref ? (
            <Link
              href={helpHref}
              className="inline-flex h-10 items-center gap-2 rounded-md px-3 text-muted-foreground ring-1 ring-inset ring-foreground/10 hover:text-foreground hover:ring-foreground/25 pointer-coarse:h-11"
            >
              <HelpCircle aria-hidden className="size-4" strokeWidth={1.7} />
              Help
            </Link>
          ) : null}
        </div>
      </header>

      <div className="rise grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <div role="tablist" aria-label="Steps" className="mb-4 grid grid-cols-4 gap-1 rounded-xl bg-card p-1 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
            {workspaceSteps.map((s, i) => {
              const on = s.key === step;
              return (
                <Tooltip key={s.key}>
                  <TooltipTrigger
                    type="button"
                    role="tab"
                    id={`${tabsId}-${s.key}`}
                    aria-selected={on}
                    aria-controls={`${tabsId}-panel`}
                    onClick={() => setStep(s.key)}
                    className={cn(
                      "flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-lg px-1.5 text-[13px] font-medium transition-colors pointer-coarse:h-11 sm:text-sm",
                      on ? "bg-foreground text-background" : "text-foreground/70 hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {done[s.key] && !on ? (
                      <Check aria-hidden className="size-4 shrink-0 text-[var(--success)]" />
                    ) : (
                      <span aria-hidden className={cn("shrink-0", on ? "text-background/70" : "text-muted-foreground")}>
                        {i + 1}
                      </span>
                    )}
                    <span className="truncate">{s.label}</span>
                  </TooltipTrigger>
                  <TooltipContent>{s.text}</TooltipContent>
                </Tooltip>
              );
            })}
          </div>

          <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${step}`} className="rounded-2xl bg-card p-4 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-5">
            {body}
          </div>

          <div className="sticky bottom-3 z-10 mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl bg-card/95 px-4 py-3 shadow-[var(--shadow-lift)] ring-1 ring-foreground/10 backdrop-blur">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
              <Button type="button" variant="outline" disabled={busy !== null || (Boolean(lead || agreement) && !dirty)} onClick={save}>
                {busy === "save" ? "Saving" : saveLabel}
              </Button>
              {dirty ? <Pill tone="ochre">Unsaved Changes</Pill> : lead || agreement ? <span className="text-sm text-muted-foreground">All changes saved</span> : null}
            </div>
            <div className="flex items-center gap-2">
              {index > 0 ? (
                <Button type="button" variant="ghost" onClick={() => setStep(stepAfter(step, -1))} aria-label={`Back to ${workspaceSteps[index - 1].label}`}>
                  <ArrowLeft aria-hidden className="size-4" />
                  Back
                </Button>
              ) : null}
              {index < workspaceSteps.length - 1 ? (
                <Button type="button" onClick={() => setStep(stepAfter(step, 1))}>
                  Next: {workspaceSteps[index + 1].label}
                  <ArrowRight aria-hidden className="size-4" />
                </Button>
              ) : null}
            </div>
            <div className="basis-full empty:hidden">
              <FormError message={formError} />
            </div>
          </div>
        </div>

        <aside aria-label="Live preview" className="hidden min-w-0 xl:sticky xl:top-6 xl:flex xl:h-[calc(100dvh-3rem)] xl:flex-col xl:overflow-hidden xl:rounded-2xl xl:bg-muted/50 xl:ring-1 xl:ring-foreground/[0.06]">
          <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-2.5 text-sm">
            <span className="font-medium">Live Preview</span>
            <span className="text-muted-foreground">As the client sees it</span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
            <ScaledPaper doc={check.doc} />
          </div>
        </aside>
      </div>

      {previewOpen ? <PreviewSheet doc={check.doc} onClose={closePreview} /> : null}
    </div>
  );
}
