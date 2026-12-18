"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { saveProduct, saveVariantPrices } from "@/app/(app)/catalogue/actions";
import { applyServerErrors, FormError, genericFailure, SelectField, TextAreaField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { productSchema, variantPriceSchema, type ProductInput, type VariantPriceInput } from "@/lib/validation/catalogue";

export function ProductForm({ productId, initial, suppliers }: { productId: string | null; initial: ProductInput; suppliers: { id: string; name: string }[] }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ProductInput>({ resolver: zodResolver(productSchema), mode: "onTouched", defaultValues: initial });
  const { isSubmitting, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await saveProduct(productId, values);
      if (!result.ok) {
        if ("fieldErrors" in result) applyServerErrors<ProductInput>(form.setError, result.fieldErrors);
        else setFormError(result.formError);
        return;
      }
      toast.success(productId ? "Product saved" : "Product added");
      if (productId) {
        form.reset(values);
        router.refresh();
      } else {
        router.push(`/catalogue/${result.id}`);
        router.refresh();
      }
    } catch {
      setFormError(genericFailure);
    }
  });

  return (
    <FormProvider {...form}>
      <div className="@container">
        <form onSubmit={onSubmit} noValidate aria-label="Product details" className="grid max-w-4xl gap-4">
          {productId ? null : <SelectField<ProductInput> name="supplierId" label="Supplier" placeholder="Choose a supplier" options={suppliers.map((s) => ({ value: s.id, label: s.name }))} />}
          <TextField<ProductInput> name="name" label="Product Name" maxLength={200} autoComplete="off" />
          <div className="grid gap-x-6 gap-y-4 @lg:grid-cols-2">
            <TextField<ProductInput> name="brand" label="Brand" tip="product.brand" maxLength={120} autoComplete="off" />
            <TextField<ProductInput> name="category" label="Category" tip="product.category" maxLength={120} placeholder="For example, Sofas" autoComplete="off" />
          </div>
          {productId ? null : (
            <div className="grid gap-x-6 gap-y-4 @xl:grid-cols-3">
              <TextField<ProductInput> name="sku" label="Product Code" maxLength={80} autoComplete="off" />
              <TextField<ProductInput> name="retail" label="Retail Price (AUD)" tip="product.retail" inputMode="decimal" autoComplete="off" />
              <TextField<ProductInput> name="trade" label="Trade Price (AUD)" tip="product.trade" inputMode="decimal" autoComplete="off" />
            </div>
          )}
          <div className="grid gap-x-6 gap-y-4 @xl:grid-cols-3">
            <TextField<ProductInput> name="widthMm" label="Width (mm)" tip="product.size" inputMode="numeric" autoComplete="off" />
            <TextField<ProductInput> name="depthMm" label="Depth (mm)" inputMode="numeric" autoComplete="off" />
            <TextField<ProductInput> name="heightMm" label="Height (mm)" inputMode="numeric" autoComplete="off" />
          </div>
          <div className="grid gap-x-6 gap-y-4 @lg:grid-cols-2">
            <TextField<ProductInput> name="materials" label="Materials" maxLength={300} placeholder="For example, oak, linen" autoComplete="off" />
            <TextField<ProductInput> name="colour" label="Colour" maxLength={120} autoComplete="off" />
          </div>
          <TextAreaField<ProductInput> name="description" label="Description" rows={4} />
          <TextField<ProductInput> name="url" label="Product Page Link" type="url" inputMode="url" placeholder="https://" autoComplete="off" />
          <TextField<ProductInput> name="imageUrl" label="Image Link" type="url" inputMode="url" placeholder="https://" autoComplete="off" />
          <FormError message={formError} />
          <div className="border-t border-border/70 pt-6">
            <Button type="submit" size="lg" disabled={isSubmitting || (productId !== null && !isDirty)}>
              {isSubmitting ? "Saving" : productId ? "Save Product" : "Add Product"}
            </Button>
          </div>
        </form>
      </div>
    </FormProvider>
  );
}

export function VariantPriceForm({ productId, variantId, label, initial }: { productId: string; variantId: string; label: string; initial: VariantPriceInput }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<VariantPriceInput>({ resolver: zodResolver(variantPriceSchema), mode: "onTouched", defaultValues: initial });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await saveVariantPrices(productId, variantId, values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return "fieldErrors" in result ? applyServerErrors<VariantPriceInput>(form.setError, result.fieldErrors) : setFormError(result.formError);
    form.reset(values);
    toast.success("Prices saved");
    router.refresh();
  });

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate aria-label={`Prices for ${label}`} className="grid gap-4 @lg:grid-cols-[1fr_1fr_auto] @lg:items-start">
        <TextField<VariantPriceInput> name="retail" label="Retail Price (AUD)" inputMode="decimal" autoComplete="off" />
        <TextField<VariantPriceInput> name="trade" label="Trade Price (AUD)" tip="product.trade" inputMode="decimal" autoComplete="off" hint="Leave empty to use discount rules" />
        <Button type="submit" variant="outline" disabled={form.formState.isSubmitting || !form.formState.isDirty} className="@lg:mt-[1.875rem]">
          {form.formState.isSubmitting ? "Saving" : "Save Prices"}
        </Button>
        <div className="@lg:col-span-3">
          <FormError message={formError} />
        </div>
      </form>
    </FormProvider>
  );
}
