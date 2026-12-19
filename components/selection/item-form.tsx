"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { addOption, saveSlot, searchCatalogue } from "@/app/(app)/projects/selection-actions";
import { applyServerErrors, FormError, genericFailure, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/pricing/money";
import { cn } from "@/lib/utils";
import { slotSchema, type SlotInput } from "@/lib/validation/selection";
import { quietLink } from "./bits";

export const blankItem: SlotInput = { name: "", quantity: "1", searchTerms: "", notes: "", clientPrice: "" };

/** Adds an item to a room, or edits one. The same checks run here as on the server. */
export function ItemForm({ projectId, roomId, slotId, initial, canSeeCosts, onDone, className }: { projectId: string; roomId: string; slotId: string | null; initial: SlotInput; canSeeCosts: boolean; onDone: () => void; className?: string }) {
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
      <form onSubmit={onSubmit} noValidate aria-label={slotId ? "Edit item" : "Add item"} className={cn("@container grid gap-3", className)}>
        <div className="grid gap-x-4 gap-y-3 @lg:grid-cols-[1.2fr_6rem_1.4fr]">
          <TextField<SlotInput> name="name" label="What Is Needed" maxLength={80} placeholder="For example, Sofa" autoComplete="off" autoFocus />
          <TextField<SlotInput> name="quantity" label="Quantity" inputMode="numeric" autoComplete="off" />
          <TextField<SlotInput> name="searchTerms" label="Search Words" tip="schedule.searchWords" maxLength={120} placeholder="For example, 3 seater linen" autoComplete="off" />
        </div>
        <div className={canSeeCosts ? "grid gap-x-4 gap-y-3 @lg:grid-cols-[1fr_14rem]" : ""}>
          <TextField<SlotInput> name="notes" label="Note" maxLength={500} autoComplete="off" />
          {canSeeCosts ? <TextField<SlotInput> name="clientPrice" label="Client Price Each (AUD)" tip="schedule.clientPrice" inputMode="decimal" autoComplete="off" hint="Leave empty to use the project's pricing" /> : null}
        </div>
        <FormError message={formError} />
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving" : slotId ? "Save Item" : "Add Item"}
          </Button>
          <button type="button" className={quietLink} onClick={onDone}>
            Cancel
          </button>
        </div>
      </form>
    </FormProvider>
  );
}

type Found = { variantId: string; name: string; detail: string; retailCents: number };

/** Searches the studio's catalogue by name or category and adds a product to an item's options. */
export function CatalogueSearch({ projectId, slotId }: { projectId: string; slotId: string }) {
  const router = useRouter();
  const id = useId();
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Found[] | null>(null);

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
        <div className="grid min-w-48 flex-1 gap-1.5">
          <label htmlFor={id} className="text-sm font-medium">
            Add a Product From the Catalogue
          </label>
          <Input id={id} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Product name or category" maxLength={100} className="bg-card" aria-invalid={error ? true : undefined} />
        </div>
        <Button type="submit" variant="outline" className="h-11" disabled={busy}>
          {busy ? "Searching" : "Search"}
        </Button>
      </form>
      <FormError message={error} />
      {results ? (
        results.length ? (
          <ul className="divide-y divide-border/70 overflow-hidden rounded-xl bg-card text-sm ring-1 ring-foreground/[0.06]">
            {results.map((r) => (
              <li key={r.variantId} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 py-2.5">
                <span className="min-w-0">
                  <span className="font-medium">{r.name}</span>
                  {r.detail ? <span className="text-muted-foreground">, {r.detail}</span> : null}
                </span>
                <span className="flex items-baseline gap-4">
                  <span>{formatMoney(r.retailCents)}</span>
                  <button
                    type="button"
                    className={quietLink}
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
