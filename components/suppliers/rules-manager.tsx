"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { addRule, removeRule } from "@/app/(app)/suppliers/actions";
import { applyServerErrors, FormError, genericFailure, SelectField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { ruleSchema, type RuleInput } from "@/lib/validation/catalogue";

export type RuleRow = { id: string; label: string; discount: string };

export function RulesManager({ supplierId, rules, defaultDiscount }: { supplierId: string; rules: RuleRow[]; defaultDiscount: string }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<RuleInput>({ resolver: zodResolver(ruleSchema), mode: "onTouched", defaultValues: { matchType: "brand", matchValue: "", discount: "" } });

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
    const result = await removeRule(supplierId, id).catch(() => null);
    if (!result?.ok) return void toast.error("The rule could not be removed. Try again.");
    toast.success("Discount rule removed");
    router.refresh();
  }

  return (
    <div className="grid max-w-2xl gap-4">
      <ul className="divide-y divide-border border-y border-border">
        <li className="flex items-baseline justify-between gap-4 py-3">
          <span>Everything else from this supplier</span>
          <span className="font-medium">{defaultDiscount} off retail</span>
        </li>
        {rules.map((rule) => (
          <li key={rule.id} className="flex items-baseline justify-between gap-4 py-3">
            <span>{rule.label}</span>
            <span className="flex items-baseline gap-5">
              <span className="font-medium">{rule.discount} off retail</span>
              <button type="button" className="text-sm underline underline-offset-4" aria-label={`Remove rule for ${rule.label}`} onClick={() => remove(rule.id)}>
                Remove
              </button>
            </span>
          </li>
        ))}
      </ul>
      <FormProvider {...form}>
        <form onSubmit={onSubmit} noValidate aria-label="Add a discount rule" className="grid gap-4 sm:grid-cols-[10rem_1fr_9rem_auto] sm:items-start">
          <SelectField<RuleInput> name="matchType" label="Applies To" tip="supplier.rule" placeholder="Choose" options={[{ value: "brand", label: "A Brand" }, { value: "category", label: "A Category" }]} />
          <TextField<RuleInput> name="matchValue" label="Brand or Category Name" maxLength={80} placeholder="For example, Lighting" autoComplete="off" />
          <TextField<RuleInput> name="discount" label="Discount (%)" inputMode="decimal" autoComplete="off" />
          <Button type="submit" disabled={form.formState.isSubmitting} className="sm:mt-[1.875rem]">
            {form.formState.isSubmitting ? "Saving" : "Add Rule"}
          </Button>
        </form>
      </FormProvider>
      <FormError message={formError} />
    </div>
  );
}
