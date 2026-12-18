"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { addOption, addSuggestedSlots, chooseOption, deleteSlot, findOptions, removeOption, saveSlot, searchCatalogue, suggestRoomSlots } from "@/app/(app)/projects/selection-actions";
import { applyServerErrors, FormError, genericFailure, TextField } from "@/components/form/field";
import { HelpTip } from "@/components/help-tip";
import { Button } from "@/components/ui/button";
import { ConfirmInline } from "@/components/ui/confirm-inline";
import { Input } from "@/components/ui/input";
import { FitLine, type FitNote } from "@/components/sourcing/fit-pill";
import { PanelList, PanelRow, Pill } from "@/components/ui/panel";
import { VariationPrompt } from "@/components/variations/variation-forms";
import { formatMoney } from "@/lib/pricing/money";
import { cn } from "@/lib/utils";
import { slotSchema, type SlotInput } from "@/lib/validation/selection";

export type OptionRow = {
  id: string;
  productId: string;
  title: string;
  detail: string;
  imageUrl: string | null;
  sell: string;
  cost: string | null;
  margin: string | null;
  fitScore: number;
  reason: string | null;
  selected: boolean;
  locked: boolean;
  warning: string | null;
  // Set when, ordered today, it would arrive after the project's target date. Says when it would arrive.
  late: string | null;
  // Set when the product is tight, will not fit through an opening on the way in, or has no size to check.
  fit: FitNote | null;
};
export type SlotRow = {
  id: string;
  name: string;
  quantity: number;
  searchTerms: string;
  notes: string;
  clientPrice: string;
  summary: string;
  late: string | null;
  total: string | null;
  margin: string | null;
  options: OptionRow[];
  // The client approved what is selected. Swapping or removing it asks whether to raise a variation first.
  approved?: boolean;
};
export type SlotRow = { id: string; name: string; quantity: number; searchTerms: string; notes: string; clientPrice: string; summary: string; late: string | null; fit: FitNote | null; total: string | null; margin: string | null; options: OptionRow[] };

const link = "text-sm underline underline-offset-4 disabled:text-muted-foreground disabled:no-underline";
const chip = "inline-flex h-8 pointer-coarse:h-11 items-center rounded-full border border-input bg-card px-3.5 text-sm font-medium transition-colors hover:border-foreground disabled:text-muted-foreground disabled:hover:border-input aria-expanded:border-foreground aria-expanded:bg-foreground aria-expanded:text-background";

function SlotForm({ projectId, roomId, slotId, initial, canSeeCosts, onDone }: { projectId: string; roomId: string; slotId: string | null; initial: SlotInput; canSeeCosts: boolean; onDone: () => void }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SlotInput>({ resolver: zodResolver(slotSchema), mode: "onTouched", defaultValues: initial });
  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await saveSlot(projectId, roomId, slotId, values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return "fieldErrors" in result ? applyServerErrors<SlotInput>(form.setError, result.fieldErrors) : setFormError(result.formError);
    toast.success(slotId ? "Item saved" : "Item added");
    router.refresh();
    onDone();
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate aria-label={slotId ? "Edit item" : "Add item"} className="grid gap-4 rounded-xl bg-background/70 p-5 ring-1 ring-foreground/[0.08] sm:p-6">
        <div className="grid gap-4 sm:grid-cols-[1.2fr_6rem_1.4fr]">
          <TextField<SlotInput> name="name" label="What Is Needed" maxLength={80} placeholder="For example, Sofa" autoComplete="off" autoFocus />
          <TextField<SlotInput> name="quantity" label="Quantity" inputMode="numeric" autoComplete="off" />
          <TextField<SlotInput> name="searchTerms" label="Search Words" tip="schedule.searchWords" maxLength={120} placeholder="For example, 3 seater linen" autoComplete="off" />
        </div>
        <div className={canSeeCosts ? "grid gap-4 sm:grid-cols-[1fr_14rem]" : ""}>
          <TextField<SlotInput> name="notes" label="Note" maxLength={500} autoComplete="off" />
          {canSeeCosts ? <TextField<SlotInput> name="clientPrice" label="Client Price Each (AUD)" tip="schedule.clientPrice" inputMode="decimal" autoComplete="off" hint="Leave empty to use the project's pricing" /> : null}
        </div>
        <FormError message={formError} />
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving" : slotId ? "Save Item" : "Add Item"}
          </Button>
          <button type="button" className={link} onClick={onDone}>
            Cancel
          </button>
        </div>
      </form>
    </FormProvider>
  );
}

function CatalogueSearch({ projectId, slotId }: { projectId: string; slotId: string }) {
  const router = useRouter();
  const id = useId();
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<{ variantId: string; name: string; detail: string; retailCents: number }[] | null>(null);

  return (
    <div className="grid gap-3">
      <form
        role="search"
        aria-label="Search the catalogue"
        className="flex flex-wrap items-end gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          setBusy(true);
          const result = await searchCatalogue(projectId, { q }).catch(() => null);
          setBusy(false);
          if (!result) return setError(genericFailure);
          if (!result.ok) return setError("fieldErrors" in result ? (result.fieldErrors.q?.[0] ?? "Check the search") : result.formError);
          setResults(result.results);
        }}
      >
        <div className="grid min-w-56 flex-1 gap-1.5">
          <label htmlFor={id} className="text-sm font-medium">
            Add a Product From the Catalogue
          </label>
          <Input id={id} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Product name or category" maxLength={100} className="bg-card" aria-invalid={error ? true : undefined} />
        </div>
        <Button type="submit" variant="outline" disabled={busy}>
          {busy ? "Searching" : "Search"}
        </Button>
      </form>
      <FormError message={error} />
      {results ? (
        results.length ? (
          <ul className="divide-y divide-border/70 overflow-hidden rounded-xl bg-card text-sm ring-1 ring-foreground/[0.06]">
            {results.map((r) => (
              <li key={r.variantId} className="flex flex-wrap items-baseline justify-between gap-3 px-4 py-3">
                <span>
                  <span className="font-medium">{r.name}</span>
                  {r.detail ? <span className="text-muted-foreground">, {r.detail}</span> : null}
                </span>
                <span className="flex items-baseline gap-4">
                  <span>{formatMoney(r.retailCents)}</span>
                  <button
                    type="button"
                    className={link}
                    aria-label={`Add ${r.name} as an option`}
                    onClick={async () => {
                      const result = await addOption(projectId, slotId, r.variantId).catch(() => null);
                      if (!result?.ok) return void toast.error(result?.formError ?? genericFailure);
                      toast.success("Option added");
                      setResults(null);
                      setQ("");
                      router.refresh();
                    }}
                  >
                    Add as an Option
                  </button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No current, priced products match that search.</p>
        )
      ) : null}
    </div>
  );
}

function SlotCard({ projectId, roomId, slot, canSeeCosts }: { projectId: string; roomId: string; slot: SlotRow; canSeeCosts: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [finding, setFinding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // A change to an approved item that is waiting on the designer's answer: raise a variation, or go ahead.
  const [held, setHeld] = useState<{ toOptionId: string | null; proceedLabel: string; run: () => void } | null>(null);
  const panel = useId();
  // Runs a change straight away, unless the client approved what is selected. Then it asks first.
  const guard = (toOptionId: string | null, proceedLabel: string, run: () => void) => (slot.approved ? setHeld({ toOptionId, proceedLabel, run }) : run());

  const act = async (work: () => Promise<{ ok: boolean; formError?: string } | null>, done?: string) => {
    const result = await work().catch(() => null);
    if (!result?.ok) return void toast.error(result?.formError ?? genericFailure);
    if (done) toast.success(done);
    router.refresh();
  };

  async function find() {
    setFinding(true);
    setNotice(null);
    const result = await findOptions(projectId, slot.id).catch(() => null);
    setFinding(false);
    if (!result) return void toast.error(genericFailure);
    if (!result.ok) return void toast.error(result.formError);
    if (result.added) toast.success(result.added === 1 ? "1 option found" : `${result.added} options found`);
    setNotice(result.message);
    setOpen(true);
    router.refresh();
  }

  if (editing) {
    return <SlotForm projectId={projectId} roomId={roomId} slotId={slot.id} initial={{ name: slot.name, quantity: String(slot.quantity), searchTerms: slot.searchTerms, notes: slot.notes, clientPrice: slot.clientPrice }} canSeeCosts={canSeeCosts} onDone={() => setEditing(false)} />;
  }

  const chosenImage = slot.options.find((o) => o.selected)?.imageUrl ?? null;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-4">
          {chosenImage ? (
            // eslint-disable-next-line @next/next/no-img-element -- supplier's own product image
            <img src={chosenImage} alt="" referrerPolicy="no-referrer" loading="lazy" className="size-12 shrink-0 rounded-lg bg-muted object-cover" />
          ) : (
            <span aria-hidden className="size-12 shrink-0 rounded-lg border border-dashed border-foreground/15 bg-background" />
          )}
          <div className="min-w-0">
            <p className="font-medium">
              {slot.name}
              {slot.quantity > 1 ? <span className="font-normal text-muted-foreground"> × {slot.quantity}</span> : null}
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">{slot.summary}</p>
            {slot.late ? (
              <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                <Pill tone="warn">Arrives After Target Date</Pill>
                <span>{slot.late}</span>
              </p>
            ) : null}
            {slot.fit ? <FitLine note={slot.fit} projectId={projectId} /> : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          {slot.total ? <span className="font-heading text-xl leading-none">{slot.total}</span> : null}
          {canSeeCosts && slot.margin ? <span className="text-muted-foreground">Margin {slot.margin}</span> : null}
          <button type="button" className={chip} aria-expanded={open} aria-controls={panel} onClick={() => setOpen((o) => !o)}>
            {open ? "Hide Options" : slot.options.length === 1 ? "1 Option" : `${slot.options.length} Options`}
          </button>
          <button type="button" className={cn(chip, "border-brand/30 bg-brand/10 text-brand hover:border-brand")} disabled={finding} onClick={find} aria-label={`Find options for ${slot.name}`}>
            {finding ? "Finding" : "Find Options"}
          </button>
        </div>
      </div>

      {open ? (
        <div id={panel} className="mt-5 grid gap-5 rounded-xl bg-background/70 p-4 ring-1 ring-foreground/[0.06] sm:p-6">
          {notice ? (
            <p role="status" className="rounded-lg border-l-2 border-brand bg-card px-4 py-3 text-sm">
              {notice}
            </p>
          ) : null}
          {held ? (
            <VariationPrompt
              projectId={projectId}
              slotId={slot.id}
              itemName={slot.name}
              toOptionId={held.toOptionId}
              proceedLabel={held.proceedLabel}
              onCancel={() => setHeld(null)}
              onProceed={() => {
                held.run();
                setHeld(null);
              }}
            />
          ) : null}
          {slot.options.length ? (
            <ul aria-label={`Options for ${slot.name}`} className="grid gap-3">
              {slot.options.map((o) => (
                <li key={o.id} className={cn("grid gap-4 rounded-xl bg-card p-4 sm:grid-cols-[6rem_1fr]", o.selected ? "ring-2 ring-foreground" : "ring-1 ring-foreground/[0.08]")}>
                  {o.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- supplier's own product image
                    <img src={o.imageUrl} alt="" referrerPolicy="no-referrer" loading="lazy" className="aspect-square w-24 rounded-lg bg-muted object-cover" />
                  ) : (
                    <span className="flex aspect-square w-24 items-center justify-center rounded-lg bg-muted text-xs text-muted-foreground">No image</span>
                  )}
                  <div className="min-w-0">
                    <p>
                      <a href={`/catalogue/${o.productId}`} className="font-medium underline-offset-4 hover:underline">
                        {o.title}
                      </a>
                      {o.selected ? (
                        <span className="ml-2 align-middle">
                          <Pill tone="ink">{o.locked ? "Selected and Locked" : "Selected"}</Pill>
                        </span>
                      ) : null}
                    </p>
                    <p className="text-sm text-muted-foreground">{o.detail}</p>
                    <p className="mt-1 text-sm">
                      {o.sell} each{canSeeCosts && o.cost ? `, costs you ${o.cost}` : ""}
                      {canSeeCosts && o.margin ? `, margin ${o.margin}` : ""}. Style fit {o.fitScore} of 100.
                    </p>
                    {o.reason ? <p className="mt-1 text-sm text-muted-foreground">{o.reason}</p> : null}
                    {o.warning ? <p className="mt-1 text-sm font-medium text-destructive">{o.warning}</p> : null}
                    {o.late ? (
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                        <Pill tone="warn">Arrives After Target Date</Pill>
                        <span>{o.late}</span>
                      </p>
                    ) : null}
                    {o.fit ? <FitLine note={o.fit} /> : null}
                    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
                      {o.selected ? (
                        <>
                          <button type="button" className={link} onClick={() => act(() => chooseOption(projectId, slot.id, o.id, !o.locked), o.locked ? "Unlocked" : "Locked")}>
                            {o.locked ? "Unlock" : "Lock This Choice"}
                          </button>
                          <button type="button" className={link} onClick={() => guard(null, "Clear Without a Variation", () => act(() => chooseOption(projectId, slot.id, null, false), "Selection cleared"))}>
                            Clear Selection
                          </button>
                        </>
                      ) : (
                        <button type="button" className="inline-flex h-8 pointer-coarse:h-11 items-center rounded-full bg-foreground px-4 text-sm font-medium text-background transition-opacity hover:opacity-90" aria-label={`Select ${o.title}`} onClick={() => guard(o.id, "Change Without a Variation", () => act(() => chooseOption(projectId, slot.id, o.id, false), "Selected"))}>
                          Select
                        </button>
                      )}
                      <a href={`/catalogue/similar?product=${o.productId}&project=${projectId}&slot=${slot.id}`} className={link} aria-label={`Find similar to ${o.title}`}>
                        Find Similar
                      </a>
                      <ConfirmInline
                        label="Remove Option"
                        ariaLabel={`Remove option ${o.title}`}
                        confirmLabel="Confirm Remove"
                        message={o.selected ? `${o.title} is the selected choice. Removing it leaves ${slot.name} with nothing selected, and clients will no longer see it.` : `${o.title} comes off the options for ${slot.name}.`}
                        onConfirm={() => (o.selected ? guard(null, "Remove Without a Variation", () => act(() => removeOption(projectId, slot.id, o.id))) : act(() => removeOption(projectId, slot.id, o.id)))}
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No options yet. Choose Find Options to search the catalogue by style, or add a product yourself below.</p>
          )}
          <CatalogueSearch projectId={projectId} slotId={slot.id} />
          <p className="text-sm text-muted-foreground">
            Found it on a supplier&apos;s website?{" "}
            <a href={`/catalogue/add-from-link?project=${projectId}&slot=${slot.id}`} className="font-medium text-foreground underline underline-offset-4" aria-label={`Add a product from a link for ${slot.name}`}>
              Add From a Link
            </a>
          </p>
          <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-border/70 pt-4">
            <button type="button" className={link} onClick={() => setEditing(true)}>
              Edit Item
            </button>
            {confirming ? (
              <>
                <button
                  type="button"
                  className={cn(link, "font-medium text-destructive")}
                  onClick={() => {
                    setConfirming(false);
                    guard(null, "Remove Without a Variation", () => act(() => deleteSlot(projectId, slot.id), "Item removed"));
                  }}
                >
                  Confirm Remove
                </button>
                <button type="button" className={link} onClick={() => setConfirming(false)}>
                  Keep
                </button>
              </>
            ) : (
              <button type="button" className={link} onClick={() => setConfirming(true)}>
                Remove Item
              </button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function RoomItems({ projectId, roomId, roomName, slots, canSeeCosts }: { projectId: string; roomId: string; roomName: string; slots: SlotRow[]; canSeeCosts: boolean }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [ideas, setIdeas] = useState<{ name: string; quantity: number; searchTerms: string; on: boolean }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function suggest() {
    setError(null);
    setSuggesting(true);
    const result = await suggestRoomSlots(projectId, roomId).catch(() => null);
    setSuggesting(false);
    if (!result) return setError(genericFailure);
    if (!result.ok) return setError(result.formError);
    if (!result.suggestions.length) return setError("No further items to suggest for this room.");
    setIdeas(result.suggestions.map((s) => ({ ...s, on: true })));
  }

  async function addIdeas() {
    const chosen = (ideas ?? []).filter((i) => i.on).map(({ name, quantity, searchTerms }) => ({ name, quantity, searchTerms }));
    if (!chosen.length) return setError("Tick at least one item to add.");
    const result = await addSuggestedSlots(projectId, roomId, chosen).catch(() => null);
    if (!result?.ok) return setError(result?.formError ?? genericFailure);
    toast.success(result.added === 1 ? "1 item added" : `${result.added} items added`);
    setIdeas(null);
    router.refresh();
  }

  return (
    <div>
      {slots.length ? (
        <PanelList>
          {slots.map((slot) => (
            <PanelRow key={slot.id} className="block py-5">
              <SlotCard projectId={projectId} roomId={roomId} slot={slot} canSeeCosts={canSeeCosts} />
            </PanelRow>
          ))}
        </PanelList>
      ) : (
        <p className="px-6 py-6 text-muted-foreground sm:px-8">Nothing listed for this room yet. Add what it needs, or ask for suggestions.</p>
      )}

      <div className="grid gap-4 rounded-b-2xl border-t border-border/70 bg-background/40 px-6 py-5 sm:px-8">
        {ideas ? (
          <fieldset className="rounded-xl bg-card p-5 ring-1 ring-foreground/[0.08]">
            <legend className="flex items-center gap-2 px-1 font-medium">
              Suggested for {roomName} <HelpTip tip="schedule.suggest" />
            </legend>
            <ul className="grid gap-2.5 sm:grid-cols-2">
              {ideas.map((idea, i) => (
                <li key={idea.name}>
                  <label className="flex items-center gap-3">
                    <input type="checkbox" className="size-4 accent-[var(--foreground)]" checked={idea.on} onChange={() => setIdeas((list) => list!.map((x, j) => (j === i ? { ...x, on: !x.on } : x)))} />
                    <span>
                      {idea.name}
                      {idea.quantity > 1 ? ` × ${idea.quantity}` : ""}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <Button type="button" onClick={addIdeas}>
                Add Ticked Items
              </Button>
              <button type="button" className={link} onClick={() => setIdeas(null)}>
                Cancel
              </button>
            </div>
          </fieldset>
        ) : null}

        <FormError message={error} />
        {adding ? (
          <SlotForm projectId={projectId} roomId={roomId} slotId={null} initial={{ name: "", quantity: "1", searchTerms: "", notes: "", clientPrice: "" }} canSeeCosts={canSeeCosts} onDone={() => setAdding(false)} />
        ) : ideas ? null : (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" onClick={() => setAdding(true)} aria-label={`Add an item to ${roomName}`}>
              Add an Item
            </Button>
            <Button type="button" variant="outline" onClick={suggest} disabled={suggesting} aria-label={`Suggest items for ${roomName}`}>
              {suggesting ? "Thinking" : "Suggest Items"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
