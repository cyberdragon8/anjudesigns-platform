"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { removeComponent, saveComponent, saveMakingCost } from "@/app/(app)/projects/[projectId]/schedule/actions";
import { applyServerErrors, FormError, genericFailure, SelectField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { buildUp, componentNeedMilli, componentTotalCost, componentUnitCost, formatMilli } from "@/lib/pricing/components";
import { formatMoney } from "@/lib/pricing/money";
import type { ComponentView, ItemView } from "@/lib/selection/view-model";
import { componentKindLabels, componentKinds, componentSchema, componentUnitLabels, componentUnits, makingCostSchema, type ComponentInput, type MakingCostInput } from "@/lib/validation/schedule-tools";
import { IconButton, quietLink, textAction } from "./bits";
import { CatalogueSearch } from "./item-form";
import { useSchedule } from "./schedule-context";

const kindOptions = componentKinds.map((k) => ({ value: k, label: componentKindLabels[k] }));
const unitOptions = componentUnits.map((u) => ({ value: u, label: componentUnitLabels[u] }));
const unitWord = (unit: string) => (unit === "each" ? "" : unit === "m2" ? " m2" : unit === "m" ? " m" : unit === "set" ? " sets" : unit === "hour" ? " hours" : ` ${unit}`);
const blank: ComponentInput = { name: "", kind: "fabric", quantity: "1", unit: "each", unitCost: "", variantId: "" };

function ComponentForm({ item, component, onDone }: { item: ItemView; component: ComponentView | null; onDone: () => void }) {
  const { projectId, refresh } = useSchedule();
  const formId = useId();
  const [formError, setFormError] = useState<string | null>(null);
  const [linked, setLinked] = useState<string | null>(component?.productName ?? null);
  const form = useForm<ComponentInput>({
    resolver: zodResolver(componentSchema),
    mode: "onTouched",
    defaultValues: component ? { name: component.name, kind: (componentKinds as readonly string[]).includes(component.kind) ? (component.kind as ComponentInput["kind"]) : "other", quantity: formatMilli(component.quantityMilli), unit: (componentUnits as readonly string[]).includes(component.unit) ? (component.unit as ComponentInput["unit"]) : "each", unitCost: component.typedCost, variantId: component.variantId ?? "" } : blank,
  });
  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await saveComponent(projectId, item.id, component?.id ?? null, values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return "fieldErrors" in result ? applyServerErrors<ComponentInput>(form.setError, result.fieldErrors) : setFormError(result.formError);
    toast.success(component ? "Component saved" : "Component added");
    refresh();
    onDone();
  });
  return (
    <FormProvider {...form}>
      {/* The catalogue search below is a form of its own, so it sits beside this one, not inside it. */}
      <div className="@container grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/[0.08]">
      <form id={formId} onSubmit={onSubmit} noValidate aria-label={component ? "Edit component" : "Add component"} className="grid gap-3">
        <div className="grid gap-x-4 gap-y-3 @md:grid-cols-[1fr_11rem]">
          <TextField<ComponentInput> name="name" label="Component" maxLength={80} placeholder="For example, Upholstery Fabric" autoComplete="off" autoFocus />
          <SelectField<ComponentInput> name="kind" label="Kind" placeholder="Choose a kind" options={kindOptions} />
        </div>
        <div className="grid gap-x-4 gap-y-3 @md:grid-cols-3">
          <TextField<ComponentInput> name="quantity" label="For Each Finished Item" inputMode="decimal" autoComplete="off" />
          <SelectField<ComponentInput> name="unit" label="Unit" placeholder="Choose a unit" options={unitOptions} />
          <TextField<ComponentInput> name="unitCost" label="Cost for One Unit (AUD)" inputMode="decimal" autoComplete="off" hint={linked ? "Empty uses the product's trade cost" : "Including GST"} />
        </div>
        <input type="hidden" {...form.register("variantId")} />
      </form>
        {linked ? (
          <p className="text-sm">
            Linked to <span className="font-medium">{linked}</span> in the catalogue.{" "}
            <button
              type="button"
              className={quietLink}
              onClick={() => {
                form.setValue("variantId", "", { shouldDirty: true });
                setLinked(null);
              }}
            >
              Remove the Link
            </button>
          </p>
        ) : (
          <CatalogueSearch
            projectId={projectId}
            label="Link a Catalogue Product (Optional)"
            actionLabel="Use This Product"
            actionName={(name) => `Use ${name} for this component`}
            onPick={(found) => {
              form.setValue("variantId", found.variantId, { shouldDirty: true });
              if (!form.getValues("name")) form.setValue("name", found.name.slice(0, 80));
              setLinked(found.name);
              return true;
            }}
          />
        )}
        <FormError message={formError ?? form.formState.errors.variantId?.message} />
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" form={formId} disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving" : component ? "Save Component" : "Add Component"}
          </Button>
          <button type="button" className={quietLink} onClick={onDone}>
            Cancel
          </button>
        </div>
      </div>
    </FormProvider>
  );
}

function MakingCost({ item }: { item: ItemView }) {
  const { projectId, refresh } = useSchedule();
  const form = useForm<MakingCostInput>({ resolver: zodResolver(makingCostSchema), mode: "onTouched", defaultValues: { makingCost: item.makingCost } });
  const onSubmit = form.handleSubmit(async (values) => {
    const result = await saveMakingCost(projectId, item.id, values).catch(() => null);
    if (!result?.ok) return void toast.error(genericFailure);
    toast.success("Making cost saved");
    form.reset(values);
    refresh();
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate aria-label="Making cost" className="flex flex-wrap items-start gap-3">
        <div className="min-w-56 flex-1">
          <TextField<MakingCostInput> name="makingCost" label="Assembly or Making Cost Each (AUD)" inputMode="decimal" autoComplete="off" hint="What the maker charges for one finished item, including GST" />
        </div>
        <Button type="submit" variant="outline" className="mt-6 h-11" disabled={form.formState.isSubmitting || !form.formState.isDirty}>
          Save
        </Button>
      </form>
    </FormProvider>
  );
}

/**
 * The parts a finished item is made from, and what it costs to make. Quantities and costs are shown for one
 * finished item and for however many are on the schedule, and follow the item's quantity.
 */
export function ComponentsPanel({ item }: { item: ItemView }) {
  const { projectId, change } = useSchedule();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const totals = buildUp({ components: item.components, makingCostCents: null, finishedQuantity: item.quantity });
  const perUnit = item.buildUpCents ?? totals.perUnitCents;

  return (
    <div className="grid gap-5">
      <p className="text-sm leading-relaxed text-muted-foreground">List what one finished item is made from, such as fabric, a frame or hardware. The cost of the parts and the making is added to the item&apos;s trade cost, and follows the quantity.</p>
      {item.components.length ? (
        <ul aria-label={`Components of ${item.name}`} className="divide-y divide-border/70 overflow-hidden rounded-xl bg-card ring-1 ring-foreground/[0.06]">
          {item.components.map((c) =>
            editing === c.id ? (
              <li key={c.id} className="p-2">
                <ComponentForm item={item} component={c} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <li key={c.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0 text-sm">
                  <p className="font-medium">{c.name}</p>
                  <p className="text-[13px] text-muted-foreground">
                    {[componentKindLabels[c.kind as keyof typeof componentKindLabels] ?? "Other", c.productName ? `${c.productName}${c.supplierName ? `, ${c.supplierName}` : ""}` : null].filter(Boolean).join(", ")}
                  </p>
                  <p className="mt-1 text-[13px]">
                    {formatMilli(c.quantityMilli)}
                    {unitWord(c.unit)} each, {formatMilli(componentNeedMilli(c, item.quantity))}
                    {unitWord(c.unit)} for {item.quantity}
                  </p>
                </div>
                <div className="flex shrink-0 items-start gap-2">
                  <p className="text-right text-sm">
                    {componentUnitCost(c) == null ? (
                      <span className="text-muted-foreground">No cost yet</span>
                    ) : (
                      <>
                        <span className="block font-medium">{formatMoney(componentTotalCost(c, item.quantity))}</span>
                        <span className="block text-xs text-muted-foreground">{formatMoney(componentUnitCost(c))} each</span>
                      </>
                    )}
                  </p>
                  <span className="flex">
                    <IconButton label={`Edit ${c.name}`} onClick={() => setEditing(c.id)}>
                      <Pencil aria-hidden />
                    </IconButton>
                    <IconButton label={`Remove ${c.name}`} onClick={() => change(null, () => removeComponent(projectId, item.id, c.id), "Component removed")}>
                      <Trash2 aria-hidden />
                    </IconButton>
                  </span>
                </div>
              </li>
            ),
          )}
        </ul>
      ) : editing === "new" ? null : (
        <p className="text-sm text-muted-foreground">No components yet. Add one for anything supplied separately, such as fabric for an upholstered piece.</p>
      )}
      {editing === "new" ? (
        <ComponentForm item={item} component={null} onDone={() => setEditing(null)} />
      ) : (
        <div>
          <button type="button" className={textAction} onClick={() => setEditing("new")}>
            Add a Component
          </button>
        </div>
      )}
      <MakingCost key={item.makingCost} item={item} />
      <dl className="grid gap-1 border-t border-border/70 pt-4 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Parts and Making for One</dt>
          <dd className="font-medium">{formatMoney(perUnit)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">For All {item.quantity}</dt>
          <dd className="font-medium">{formatMoney(perUnit * item.quantity)}</dd>
        </div>
      </dl>
      {totals.unpriced ? <p className="text-[13px] text-muted-foreground">{totals.unpriced === 1 ? "1 component has" : `${totals.unpriced} components have`} no cost yet and {totals.unpriced === 1 ? "is" : "are"} left out.</p> : null}
    </div>
  );
}
