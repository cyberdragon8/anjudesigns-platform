"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { deleteLibrarySample, moveLibrarySample, saveLibrarySample, suggestSampleLabel } from "@/app/(app)/finishes/library-actions";
import { Sheet } from "@/components/finishes/sheet";
import { Swatch } from "@/components/finishes/swatch";
import { applyServerErrors, FormError, genericFailure, SelectField, TextAreaField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { ConfirmInline } from "@/components/ui/confirm-inline";
import { Pill } from "@/components/ui/panel";
import { actionsFrom, daysOverdue, sampleActionLabels, sampleDueState, sampleEventText, sampleLocationLabels, sampleLocations, type SampleAction, type SampleLocation } from "@/lib/sourcing/sample-library";
import { cn } from "@/lib/utils";
import { emptyLibrarySample, librarySampleSchema, sampleMoveSchema, type LibrarySampleInput, type SampleMoveInput } from "@/lib/validation/sourcing";

export type SampleCardView = {
  id: string;
  name: string;
  label: string | null;
  location: SampleLocation;
  notes: string | null;
  finishId: string | null;
  finishName: string | null;
  swatch: { colourHex: string | null; imageSrc: string | null } | null;
  productId: string | null;
  productName: string | null;
  supplierName: string | null;
  projectId: string | null;
  projectName: string | null;
  clientName: string | null;
  /** Dates as plain yyyy-mm-dd days. */
  checkedOutOn: string | null;
  dueBackOn: string | null;
  history: { id: string; action: string; projectName: string | null; dueBackOn: string | null; note: string | null; by: string | null; when: string }[];
};

const dateText = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "Australia/Brisbane" });
const dayText = (day: string) => dateText.format(new Date(`${day}T12:00:00+10:00`));
const chip = "inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium ring-1 ring-inset ring-foreground/15 transition-colors hover:ring-foreground/35 aria-pressed:bg-foreground aria-pressed:text-background aria-pressed:ring-foreground pointer-coarse:h-11";
const link = "inline-flex items-center text-sm underline underline-offset-4 pointer-coarse:min-h-11";
const locationTone = { in_studio: "good", with_client: "plum", with_supplier: "slate", lost: "warn" } as const;

function SampleForm({ sample, finishes, onDone }: { sample: SampleCardView | null; finishes: { id: string; name: string }[]; onDone: () => void }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<LibrarySampleInput>({
    resolver: zodResolver(librarySampleSchema),
    mode: "onTouched",
    defaultValues: sample ? { name: sample.name, label: sample.label ?? "", finishId: sample.finishId ?? "", notes: sample.notes ?? "" } : emptyLibrarySample,
  });
  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await saveLibrarySample(sample?.id ?? null, values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return "fieldErrors" in result ? applyServerErrors<LibrarySampleInput>(form.setError, result.fieldErrors) : setFormError(result.formError);
    toast.success(sample ? "Sample saved" : "Sample added");
    router.refresh();
    onDone();
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate aria-label={sample ? "Edit sample" : "Add a sample"} className="@container grid gap-3">
        <TextField<LibrarySampleInput> name="name" label="What It Is" maxLength={160} placeholder="For example, Oatmeal Linen Cutting" autoComplete="off" />
        <div className="grid items-start gap-x-6 gap-y-3 @md:grid-cols-[1fr_auto]">
          <TextField<LibrarySampleInput> name="label" label="Label" maxLength={16} hint="A short code to write on the sample, like S-014" autoComplete="off" autoCapitalize="characters" />
          <Button
            type="button"
            variant="outline"
            className="pointer-coarse:h-11 @md:mt-7"
            onClick={async () => {
              const result = await suggestSampleLabel().catch(() => null);
              if (result?.ok) form.setValue("label", result.label, { shouldDirty: true, shouldValidate: true });
            }}
          >
            Suggest a Label
          </Button>
        </div>
        <SelectField<LibrarySampleInput> name="finishId" label="Finish" placeholder="Not linked to a finish" allowEmpty options={finishes.map((f) => ({ value: f.id, label: f.name }))} />
        <TextAreaField<LibrarySampleInput> name="notes" label="Notes" rows={3} maxLength={1000} />
        <FormError message={formError} />
        <div className="flex flex-wrap gap-3 border-t border-border/70 pt-5">
          <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving" : sample ? "Save Sample" : "Add Sample"}
          </Button>
          <Button type="button" size="lg" variant="outline" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

function CheckOutForm({ sample, projects, defaultProjectId, onDone }: { sample: SampleCardView; projects: { id: string; name: string }[]; defaultProjectId: string; onDone: () => void }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SampleMoveInput>({ resolver: zodResolver(sampleMoveSchema), mode: "onTouched", defaultValues: { action: "check_out", projectId: defaultProjectId, dueBackOn: "", note: "" } });
  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await moveLibrarySample(sample.id, values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return "fieldErrors" in result ? applyServerErrors<SampleMoveInput>(form.setError, result.fieldErrors) : setFormError(result.formError);
    toast.success("Checked out");
    router.refresh();
    onDone();
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate aria-label="Check out a sample" className="grid gap-3">
        <SelectField<SampleMoveInput> name="projectId" label="Project" placeholder="Choose a project" options={projects.map((p) => ({ value: p.id, label: p.name }))} hint="The sample goes to this project's client" />
        <TextField<SampleMoveInput> name="dueBackOn" label="Due Back By" type="date" hint="Leave empty if there is no date" />
        <TextField<SampleMoveInput> name="note" label="Note" maxLength={300} autoComplete="off" />
        <FormError message={formError} />
        <div className="flex flex-wrap gap-3 border-t border-border/70 pt-5">
          <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Checking Out" : "Check Out"}
          </Button>
          <Button type="button" size="lg" variant="outline" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

function Due({ sample, today }: { sample: SampleCardView; today: string }) {
  if (!sample.dueBackOn || (sample.location !== "with_client" && sample.location !== "with_supplier")) return null;
  const state = sampleDueState(sample.location, sample.dueBackOn, today);
  const days = daysOverdue(sample.dueBackOn, today);
  if (state === "overdue") return <Pill tone="warn">Overdue by {days === 1 ? "1 Day" : `${days} Days`}</Pill>;
  if (state === "soon") return <Pill tone="brand">Due Back {dayText(sample.dueBackOn)}</Pill>;
  return <Pill>Due Back {dayText(sample.dueBackOn)}</Pill>;
}

/**
 * The studio's physical samples: where each one is, who has it and when it is due back, with Check Out and
 * Check In that work on a phone. On a project it lists only the samples with that project's client.
 */
export function SampleLibrary({
  samples,
  projects,
  finishes,
  today,
  projectId,
}: {
  samples: SampleCardView[];
  projects: { id: string; name: string }[];
  finishes: { id: string; name: string }[];
  today: string;
  /** Set on a project's own view, so Check Out goes to this project. */
  projectId?: string;
}) {
  const router = useRouter();
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState<SampleLocation | null>(null);
  const [sheet, setSheet] = useState<{ kind: "add" } | { kind: "edit"; sample: SampleCardView } | { kind: "check_out"; sample: SampleCardView } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const term = query.trim().toLowerCase();
  const matches = (s: SampleCardView) => !term || [s.label, s.name, s.finishName, s.productName, s.projectName, s.clientName].some((v) => v?.toLowerCase().includes(term));
  const found = samples.filter(matches);
  const shown = found.filter((s) => !location || s.location === location);

  async function move(sample: SampleCardView, action: Exclude<SampleAction, "check_out">) {
    setBusy(sample.id);
    const result = await moveLibrarySample(sample.id, { action, projectId: "", dueBackOn: "", note: "" }).catch(() => null);
    setBusy(null);
    if (!result?.ok) return void toast.error(result && "formError" in result ? result.formError : genericFailure);
    toast.success(action === "check_in" ? "Checked in" : action === "to_supplier" ? "Sent to the supplier" : action === "lost" ? "Marked lost" : "Back in the studio");
    router.refresh();
  }

  return (
    <>
      <div className="rise flex flex-wrap items-end gap-3">
        <div className="grid min-w-56 flex-1 gap-1 sm:max-w-sm">
          <label htmlFor={searchId} className="text-sm font-medium">
            Find a Sample
          </label>
          <input id={searchId} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Label or name" autoComplete="off" className="h-11 w-full rounded-xl border border-input bg-card px-3.5 text-sm" />
        </div>
        {projectId ? null : (
          <Button type="button" className="h-11" onClick={() => setSheet({ kind: "add" })}>
            Add a Sample
          </Button>
        )}
      </div>

      {projectId ? null : (
        <div role="group" aria-label="Where samples are" className="rise mt-5 flex flex-wrap gap-2">
          <button type="button" aria-pressed={location === null} className={chip} onClick={() => setLocation(null)}>
            All <span className="font-normal opacity-70">{found.length}</span>
          </button>
          {sampleLocations.map((l) => (
            <button key={l} type="button" aria-pressed={location === l} className={chip} onClick={() => setLocation(l)}>
              {sampleLocationLabels[l]} <span className="font-normal opacity-70">{found.filter((s) => s.location === l).length}</span>
            </button>
          ))}
        </div>
      )}

      {shown.length ? (
        <ul aria-label="Samples" className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((s) => {
            const actions = actionsFrom(s.location);
            return (
              <li key={s.id} aria-label={s.label ? `${s.label}, ${s.name}` : s.name} className="flex flex-col gap-2.5 rounded-[0.875rem] bg-card p-4 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
                <div className="flex items-start gap-3">
                  {s.swatch ? (
                    <span className="w-12 shrink-0 overflow-hidden rounded-lg">
                      <Swatch colourHex={s.swatch.colourHex} imageSrc={s.swatch.imageSrc} />
                    </span>
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium leading-snug">{s.name}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {[s.label ? `Label ${s.label}` : "No label", s.finishName && s.finishName !== s.name ? s.finishName : null, s.productName && s.productName !== s.name ? s.productName : null, s.supplierName].filter(Boolean).join(", ")}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Pill tone={locationTone[s.location]}>{sampleLocationLabels[s.location]}</Pill>
                  <Due sample={s} today={today} />
                </div>
                {s.location === "with_client" || (s.location === "lost" && s.projectName) ? (
                  <p className="text-sm text-muted-foreground">
                    {s.location === "lost" ? "Last with " : "With "}
                    {s.clientName ?? "the client"}
                    {s.projectId && s.projectName ? (
                      <>
                        , for{" "}
                        <Link href={`/projects/${s.projectId}/samples`} className="underline underline-offset-4 hover:text-foreground">
                          {s.projectName}
                        </Link>
                      </>
                    ) : null}
                    {s.checkedOutOn ? `, since ${dayText(s.checkedOutOn)}` : ""}.
                  </p>
                ) : null}
                {s.notes ? <p className="text-sm leading-relaxed whitespace-pre-line">{s.notes}</p> : null}

                <div className="mt-auto flex flex-wrap gap-2 pt-1">
                  {actions.includes("check_in") ? (
                    <Button type="button" className="pointer-coarse:h-11" disabled={busy === s.id} aria-label={`Check in ${s.name}`} onClick={() => move(s, "check_in")}>
                      Check In
                    </Button>
                  ) : null}
                  {actions.includes("check_out") ? (
                    <Button type="button" className="pointer-coarse:h-11" aria-label={`Check out ${s.name}`} onClick={() => setSheet({ kind: "check_out", sample: s })}>
                      Check Out
                    </Button>
                  ) : null}
                  {actions.includes("found") ? (
                    <Button type="button" className="pointer-coarse:h-11" disabled={busy === s.id} aria-label={`Mark ${s.name} found`} onClick={() => move(s, "found")}>
                      Mark Found
                    </Button>
                  ) : null}
                  {actions.includes("to_supplier") ? (
                    <Button type="button" variant="outline" className="pointer-coarse:h-11" disabled={busy === s.id} aria-label={`Send ${s.name} to the supplier`} onClick={() => move(s, "to_supplier")}>
                      {sampleActionLabels.to_supplier}
                    </Button>
                  ) : null}
                </div>

                <details className="text-sm">
                  <summary className="inline-flex min-h-11 cursor-pointer items-center underline underline-offset-4 pointer-fine:min-h-8">
                    History<span className="sr-only"> of {s.name}</span>
                  </summary>
                  <ol aria-label={`History of ${s.name}`} className="mt-1 grid gap-2 border-l border-border pl-4">
                    {s.history.map((h) => (
                      <li key={h.id}>
                        <span className="font-medium">{sampleEventText[h.action as keyof typeof sampleEventText] ?? h.action}</span>
                        {h.projectName ? `, ${h.projectName}` : ""}
                        {h.dueBackOn ? `, due back ${dayText(h.dueBackOn)}` : ""}
                        <span className="block text-muted-foreground">
                          {h.when}
                          {h.by ? ` by ${h.by}` : ""}
                          {h.note ? `. ${h.note}` : ""}
                        </span>
                      </li>
                    ))}
                  </ol>
                </details>

                <div className={cn("flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-border/70 pt-3")}>
                  <button type="button" className={link} aria-label={`Edit ${s.name}`} onClick={() => setSheet({ kind: "edit", sample: s })}>
                    Edit
                  </button>
                  {actions.includes("lost") ? (
                    <ConfirmInline label="Mark Lost" ariaLabel={`Mark ${s.name} lost`} confirmLabel="Confirm Lost" message="The sample is marked lost. It keeps who had it last, and can be marked found later." onConfirm={() => move(s, "lost")} />
                  ) : null}
                  <ConfirmInline
                    label="Remove"
                    ariaLabel={`Remove ${s.name}`}
                    confirmLabel="Confirm Remove"
                    triggerClassName="text-muted-foreground"
                    message="The sample and its history are removed from the library."
                    onConfirm={async () => {
                      const result = await deleteLibrarySample(s.id).catch(() => null);
                      if (!result?.ok) return void toast.error(result?.formError ?? genericFailure);
                      toast.success("Sample removed");
                      router.refresh();
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-5 max-w-xl text-sm text-muted-foreground">
          {samples.length ? "No samples match." : projectId ? "No samples are with this client. Check one out to this project from the Sample Library." : "No samples yet. Add each physical sample the studio holds, write its label on it, and check it out when it leaves."}
        </p>
      )}

      <Sheet open={sheet !== null} onClose={() => setSheet(null)} eyebrow="Sample Library" title={sheet?.kind === "check_out" ? `Check Out ${sheet.sample.label ?? sheet.sample.name}` : sheet?.kind === "edit" ? "Edit Sample" : "Add a Sample"}>
        {sheet?.kind === "check_out" ? (
          <CheckOutForm sample={sheet.sample} projects={projects} defaultProjectId={projectId ?? ""} onDone={() => setSheet(null)} />
        ) : sheet ? (
          <SampleForm sample={sheet.kind === "edit" ? sheet.sample : null} finishes={finishes} onDone={() => setSheet(null)} />
        ) : null}
      </Sheet>
    </>
  );
}
