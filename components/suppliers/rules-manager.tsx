"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { addRule, removeRule, updateRule } from "@/app/(app)/suppliers/actions";
import { applyServerErrors, FormError, genericFailure, SelectField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatMoney } from "@/lib/pricing/money";
import { cn } from "@/lib/utils";
import { ruleSchema, type RuleInput } from "@/lib/validation/catalogue";

export type RuleRow = { id: string; matchType: "brand" | "category"; matchValue: string; discountBps: number };

const typeLabel = { brand: "Brand", category: "Category" } as const;
const percent = (bps: number) => `${Number((bps / 100).toFixed(2))}%`;
const bpsOf = (text: string) => Math.round(Number(text) * 100);

/** What a $1,000 retail product costs at this discount, as a sentence. */
function example(bps: number) {
  return `$1,000 retail becomes ${formatMoney(10 * (10000 - bps))} trade`;
}

const th = "bg-muted/40 px-3 py-2.5 text-left text-[0.68rem] font-semibold uppercase tracking-[0.12em] whitespace-nowrap text-muted-foreground";
const td = "border-b border-border/70 px-3 py-2.5 align-middle";
const iconButton =
  "flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 pointer-coarse:size-11";
const textButton = "inline-flex h-8 items-center rounded-md px-3 text-[13px] font-medium transition-colors pointer-coarse:h-11";

function IconAction({ label, tip, onClick, children, href }: { label: string; tip: string; onClick?: () => void; children: React.ReactNode; href?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger aria-label={label} onClick={onClick} className={iconButton} render={href ? <Link href={href} /> : undefined}>
        {children}
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  );
}

/** One rule's row turned into a small form. Brand or category, the name and the discount can all change. */
function EditRule({ supplierId, rule, onDone }: { supplierId: string; rule: RuleRow; onDone: () => void }) {
  const router = useRouter();
  const id = useId();
  const [draft, setDraft] = useState({ matchType: rule.matchType, matchValue: rule.matchValue, discount: String(rule.discountBps / 100) });
  const [errors, setErrors] = useState<Partial<Record<keyof RuleInput, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const valid = ruleSchema.safeParse(draft);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!valid.success) {
      return setErrors(Object.fromEntries(valid.error.issues.map((i) => [String(i.path[0]), i.message])));
    }
    setErrors({});
    startTransition(async () => {
      const result = await updateRule(supplierId, rule.id, draft).catch(() => null);
      if (!result) return setFormError(genericFailure);
      if (!result.ok) {
        if ("fieldErrors" in result) return setErrors(Object.fromEntries(Object.entries(result.fieldErrors).map(([k, v]) => [k, v?.[0] ?? ""])));
        return setFormError(result.formError);
      }
      toast.success("Discount rule saved");
      onDone();
      router.refresh();
    });
  };

  const field = "h-9 w-full rounded-md border border-input bg-card px-2.5 text-sm aria-invalid:border-destructive";
  const message = Object.values(errors).find(Boolean) ?? formError;
  return (
    <form
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === "Escape") onDone();
      }}
      noValidate
      aria-label={`Edit rule for ${typeLabel[rule.matchType]}: ${rule.matchValue}`}
      className="grid gap-2"
    >
      <div className="grid items-center gap-2 @xl:grid-cols-[9rem_minmax(0,1fr)_8rem_auto]">
        <label className="sr-only" htmlFor={`${id}-type`}>
          Applies To
        </label>
        <select id={`${id}-type`} value={draft.matchType} onChange={(e) => setDraft((d) => ({ ...d, matchType: e.target.value as RuleRow["matchType"] }))} className={field}>
          <option value="brand">A Brand</option>
          <option value="category">A Category</option>
        </select>
        <label className="sr-only" htmlFor={`${id}-value`}>
          Brand or Category Name
        </label>
        <input id={`${id}-value`} autoFocus value={draft.matchValue} maxLength={80} autoComplete="off" aria-invalid={errors.matchValue ? true : undefined} onChange={(e) => setDraft((d) => ({ ...d, matchValue: e.target.value }))} className={field} />
        <span className="flex items-center gap-1.5">
          <label className="sr-only" htmlFor={`${id}-discount`}>
            Discount (%)
          </label>
          <input id={`${id}-discount`} value={draft.discount} inputMode="decimal" autoComplete="off" aria-invalid={errors.discount ? true : undefined} onChange={(e) => setDraft((d) => ({ ...d, discount: e.target.value }))} className={cn(field, "w-20 tabular-nums")} />
          <span className="text-[13px] text-muted-foreground">% off</span>
        </span>
        <span className="flex items-center gap-1.5">
          <Button type="submit" size="sm" disabled={pending} className="pointer-coarse:h-11">
            {pending ? "Saving" : "Save Rule"}
          </Button>
          <button type="button" onClick={onDone} className={cn(textButton, "text-muted-foreground hover:bg-muted hover:text-foreground")}>
            Cancel
          </button>
        </span>
      </div>
      {message ? (
        <p role="alert" className="text-[13px] font-medium text-destructive">
          {message}
        </p>
      ) : valid.success ? (
        <p className="text-[13px] text-muted-foreground">{example(bpsOf(valid.data.discount))}.</p>
      ) : null}
    </form>
  );
}

export function RulesManager({ supplierId, rules, defaultBps }: { supplierId: string; rules: RuleRow[]; defaultBps: number }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const form = useForm<RuleInput>({ resolver: zodResolver(ruleSchema), mode: "onTouched", defaultValues: { matchType: "brand", matchValue: "", discount: "" } });
  const defaultDiscount = percent(defaultBps);
  // In the order they are applied: brands, then categories, then the supplier default.
  const sorted = [...rules].sort((a, b) => (a.matchType === b.matchType ? a.matchValue.localeCompare(b.matchValue) : a.matchType === "brand" ? -1 : 1));

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await addRule(supplierId, values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return "fieldErrors" in result ? applyServerErrors<RuleInput>(form.setError, result.fieldErrors) : setFormError(result.formError);
    toast.success("Discount rule saved");
    form.reset({ matchType: values.matchType, matchValue: "", discount: "" });
    router.refresh();
  });

  async function remove(id: string) {
    setRemoving(true);
    const result = await removeRule(supplierId, id).catch(() => null);
    setRemoving(false);
    setConfirming(null);
    if (!result?.ok) return void toast.error("The rule could not be removed. Try again.");
    toast.success("Discount rule removed");
    router.refresh();
  }

  return (
    <div className="@container grid gap-5">
      <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/[0.08]">
        <table aria-label="Trade discount rules" className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th scope="col" className={cn(th, "hidden border-b border-border/70 pl-4 @xl:table-cell")}>
                Applies To
              </th>
              <th scope="col" className={cn(th, "border-b border-border/70 pl-4 @xl:pl-3")}>
                Name
              </th>
              <th scope="col" className={cn(th, "border-b border-border/70")}>
                Discount
              </th>
              <th scope="col" className={cn(th, "hidden border-b border-border/70 @xl:table-cell")}>
                Example
              </th>
              <th scope="col" className={cn(th, "w-px border-b border-border/70 pr-3")}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((rule) => {
              const label = `${typeLabel[rule.matchType]}: ${rule.matchValue}`;
              if (editing === rule.id) {
                return (
                  <tr key={rule.id} className="bg-muted/20">
                    <td colSpan={5} className={cn(td, "px-4 py-3")}>
                      <EditRule supplierId={supplierId} rule={rule} onDone={() => setEditing(null)} />
                    </td>
                  </tr>
                );
              }
              return [
                <tr key={rule.id} className="hover:bg-muted/30">
                  <td className={cn(td, "hidden pl-4 text-muted-foreground @xl:table-cell")}>{typeLabel[rule.matchType]}</td>
                  <td className={cn(td, "pl-4 @xl:pl-3")}>
                    <span className="font-medium">{rule.matchValue}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground @xl:hidden">
                      {typeLabel[rule.matchType]}. {example(rule.discountBps)}
                    </span>
                  </td>
                  <td className={cn(td, "whitespace-nowrap tabular-nums")}>{percent(rule.discountBps)} off</td>
                  <td className={cn(td, "hidden text-[13px] text-muted-foreground @xl:table-cell")}>{example(rule.discountBps)}</td>
                  <td className={cn(td, "pr-3")}>
                    <span className="flex items-center justify-end gap-0.5">
                      <IconAction
                        label={`Edit rule for ${label}`}
                        tip="Edit Rule"
                        onClick={() => {
                          setConfirming(null);
                          setEditing(rule.id);
                        }}
                      >
                        <Pencil aria-hidden className="size-4" />
                      </IconAction>
                      <IconAction label={`Remove rule for ${label}`} tip="Remove Rule" onClick={() => setConfirming(confirming === rule.id ? null : rule.id)}>
                        <Trash2 aria-hidden className="size-4" />
                      </IconAction>
                    </span>
                  </td>
                </tr>,
                confirming === rule.id ? (
                  <tr key={`${rule.id}-confirm`} className="bg-destructive/[0.04]">
                    <td colSpan={5} className={cn(td, "px-4 py-3")}>
                      <div role="group" aria-label={`Remove rule for ${label}`} className="flex flex-wrap items-center gap-x-4 gap-y-2">
                        <p className="min-w-0 flex-1 basis-64 text-[13px] text-muted-foreground">
                          Removing this rule puts these products back on the standard {defaultDiscount} off retail.
                        </p>
                        <span className="flex items-center gap-1.5">
                          <button type="button" disabled={removing} onClick={() => void remove(rule.id)} className={cn(textButton, "bg-destructive/10 text-destructive hover:bg-destructive/15 disabled:opacity-50")}>
                            {removing ? "Removing" : "Confirm Remove"}
                          </button>
                          {/* Keep has focus, so a second Enter or a double tap does not remove by accident. */}
                          <button type="button" autoFocus onClick={() => setConfirming(null)} className={cn(textButton, "ring-1 ring-inset ring-foreground/15 hover:ring-foreground/35")}>
                            Keep
                          </button>
                        </span>
                      </div>
                    </td>
                  </tr>
                ) : null,
              ];
            })}
            <tr className="bg-muted/25 hover:bg-muted/40">
              <td className={cn(td, "hidden pl-4 text-muted-foreground @xl:table-cell")}>Default</td>
              <td className={cn(td, "pl-4 @xl:pl-3")}>
                <span>Everything else from this supplier</span>
                <span className="mt-0.5 block text-xs text-muted-foreground @xl:hidden">{example(defaultBps)}</span>
              </td>
              <td className={cn(td, "whitespace-nowrap tabular-nums")}>{defaultDiscount} off</td>
              <td className={cn(td, "hidden text-[13px] text-muted-foreground @xl:table-cell")}>{example(defaultBps)}</td>
              <td className={cn(td, "pr-3")}>
                <span className="flex justify-end">
                  <IconAction label="Change the supplier's default discount in Details" tip="Change in Details" href="#details">
                    <Pencil aria-hidden className="size-4" />
                  </IconAction>
                </span>
              </td>
            </tr>
          </tbody>
        </table>

        <FormProvider {...form}>
          <form onSubmit={onSubmit} noValidate aria-label="Add a discount rule" className="grid gap-x-3 bg-muted/20 px-4 pb-2 pt-3.5 @xl:grid-cols-[10rem_minmax(0,1fr)_8rem_auto] @xl:items-start">
            <SelectField<RuleInput> name="matchType" label="Applies To" tip="supplier.rule" placeholder="Choose" options={[{ value: "brand", label: "A Brand" }, { value: "category", label: "A Category" }]} />
            <TextField<RuleInput> name="matchValue" label="Brand or Category Name" maxLength={80} placeholder="For example, Lighting" autoComplete="off" />
            <TextField<RuleInput> name="discount" label="Discount (%)" inputMode="decimal" after="%" autoComplete="off" />
            {/* Framed like a field: a label sized gap above, so the button sits on the same line as the inputs. */}
            <div className="grid gap-1">
              <span aria-hidden className="hidden min-h-6 @xl:block" />
              <Button type="submit" disabled={form.formState.isSubmitting} className="h-11">
                {form.formState.isSubmitting ? "Saving" : "Add Rule"}
              </Button>
            </div>
          </form>
        </FormProvider>
      </div>
      <FormError message={formError} />

      <div>
        <p className="text-xs font-medium text-muted-foreground">Which Discount Applies</p>
        <ol aria-label="Which discount applies" className="mt-2 grid gap-2 @xl:grid-cols-4">
          {[
            ["A Trade Price on the Product", "From a price list, a trade portal or typed in. Always wins."],
            ["A Brand Rule", "When the product's brand matches."],
            ["A Category Rule", "When its category matches."],
            ["The Supplier Default", `${defaultDiscount} off retail for everything else.`],
          ].map(([title, text], i) => (
            <li key={title} className="flex gap-2.5 rounded-lg bg-background/70 px-3 py-2.5 ring-1 ring-foreground/[0.06]">
              <span aria-hidden className="flex size-5 shrink-0 items-center justify-center rounded-md bg-muted text-[11px] font-semibold text-foreground/70">
                {i + 1}
              </span>
              <span className="min-w-0 text-[13px] leading-snug">
                <span className="block font-medium">{title}</span>
                <span className="block text-muted-foreground">{text}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-[13px] text-muted-foreground">
          Rules match the brand or category written on each product, ignoring capitals.{" "}
          <Link href="/help/trade-pricing" className="text-foreground underline decoration-brand underline-offset-4">
            How trade pricing works
          </Link>
        </p>
      </div>
    </div>
  );
}
