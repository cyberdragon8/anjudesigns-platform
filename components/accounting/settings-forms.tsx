"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { checkXeroNow, disconnectXero, saveCardAccount, saveMapping } from "@/app/(app)/settings/accounting/actions";
import { applyServerErrors, CheckboxField, FormError, genericFailure, SelectField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { cardAccountSchema, mappingSchema, type CardAccountInput, type MappingInput } from "@/lib/validation/accounting";
import type { XeroChoices } from "@/lib/xero/sync";

const link = "text-sm underline underline-offset-4 disabled:text-muted-foreground disabled:no-underline";

export function AccountingForms({ connected, live }: { connected: boolean; live: boolean }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mt-6 grid gap-3 border-t border-border/70 pt-6">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        {/* A plain link, because connecting leaves the app for Xero and comes back. */}
        {live ? null : (
          <a href="/api/xero/connect" className="inline-flex h-10 items-center rounded-full bg-foreground px-5 text-sm font-medium text-background shadow-sm transition-colors hover:bg-foreground/85">
            {connected ? "Reconnect Xero" : "Connect Xero"}
          </a>
        )}
        {live ? (
          <button
            type="button"
            className={link}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              const result = await checkXeroNow().catch(() => null);
              setBusy(false);
              if (!result?.ok) return setError(result?.formError ?? genericFailure);
              toast.success(result.checked === 0 ? "Nothing is waiting on Xero" : `Checked ${result.checked} against Xero`);
              router.refresh();
            }}
          >
            {busy ? "Checking" : "Check Xero for Payments Now"}
          </button>
        ) : null}
        {connected ? (
          confirming ? (
            <>
              <button
                type="button"
                className={`${link} font-medium text-destructive`}
                onClick={async () => {
                  setError(null);
                  const result = await disconnectXero().catch(() => null);
                  if (!result?.ok) return setError(genericFailure);
                  toast.success("Xero disconnected");
                  setConfirming(false);
                  router.replace("/settings/accounting");
                  router.refresh();
                }}
              >
                Confirm Disconnect
              </button>
              <button type="button" className={link} onClick={() => setConfirming(false)}>
                Keep Connected
              </button>
            </>
          ) : (
            <button type="button" className={link} onClick={() => setConfirming(true)}>
              Disconnect Xero
            </button>
          )
        ) : null}
      </div>
      {confirming ? <p className="max-w-2xl text-sm text-muted-foreground">Invoices and bills already sent stay in Xero and stay listed here, but their payment status will stop updating.</p> : null}
      <FormError message={error} />
    </div>
  );
}

export function MappingForm({ choices, initial }: { choices: XeroChoices; initial: MappingInput }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<MappingInput>({ resolver: zodResolver(mappingSchema), mode: "onTouched", defaultValues: initial });
  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await saveMapping(values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) {
      if ("fieldErrors" in result) applyServerErrors<MappingInput>(form.setError, result.fieldErrors);
      else setFormError(result.formError);
      return;
    }
    toast.success("Accounting settings saved");
    form.reset(values);
    router.refresh();
  });

  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label="Accounts and tax" className="grid max-w-4xl gap-x-6 gap-y-4 sm:grid-cols-2">
        <SelectField<MappingInput> name="salesAccountCode" label="Account for Client Invoices" tip="xero.sales_account" placeholder="Choose an account" options={choices.revenueAccounts} />
        <SelectField<MappingInput> name="salesTaxType" label="Tax Rate for Client Invoices" placeholder="Choose a tax rate" options={choices.salesTaxes} />
        <SelectField<MappingInput> name="purchasesAccountCode" label="Account for Supplier Bills" tip="xero.purchases_account" placeholder="Choose an account" options={choices.costAccounts} />
        <SelectField<MappingInput> name="purchasesTaxType" label="Tax Rate for Supplier Bills" placeholder="Choose a tax rate" options={choices.purchaseTaxes} />
        <SelectField<MappingInput> name="bankAccountId" label="Bank Account for Paying Suppliers" tip="xero.bank_account" placeholder="Not chosen" allowEmpty options={choices.bankAccounts} hint="Needed only to pay bills in a batch." />
        <SelectField<MappingInput> name="trackingCategoryName" label="Tracking Category for Projects" tip="xero.tracking" placeholder="Do not track by project" allowEmpty options={choices.trackingCategories} />
        <SelectField<MappingInput> name="brandingThemeId" label="Invoice Design" placeholder="Xero's default" allowEmpty options={choices.brandingThemes} />
        <div className="self-center sm:col-span-2">
          <CheckboxField<MappingInput> name="approveInvoices" label="Approve Client Invoices as They Are Sent" tip="xero.approve_invoices" />
        </div>
        <div className="grid gap-3 border-t border-border/70 pt-6 sm:col-span-2">
          <FormError message={formError} />
          <div>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Saving" : "Save Accounting Settings"}
            </Button>
          </div>
        </div>
      </form>
    </FormProvider>
  );
}

export function CardAccountForm({ options, initial }: { options: { value: string; label: string }[]; initial: CardAccountInput }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CardAccountInput>({ resolver: zodResolver(cardAccountSchema), defaultValues: initial });
  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await saveCardAccount(values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) {
      if ("fieldErrors" in result) applyServerErrors<CardAccountInput>(form.setError, result.fieldErrors);
      else setFormError(result.formError);
      return;
    }
    toast.success(result.sent ? `Card account saved. ${result.sent === 1 ? "1 waiting payment" : `${result.sent} waiting payments`} sent to Xero.` : "Card account saved");
    form.reset(values);
    router.refresh();
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={submit} noValidate aria-label="Card payments account" className="grid max-w-xl gap-3">
        <SelectField<CardAccountInput>
          name="cardAccountId"
          label="Card Payments Account"
          placeholder="Not chosen"
          allowEmpty
          options={options}
          hint="Usually a clearing account for your payment provider. Card payments are recorded here in Xero."
        />
        <FormError message={formError} />
        <div>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Saving" : "Save Card Payments Account"}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}
