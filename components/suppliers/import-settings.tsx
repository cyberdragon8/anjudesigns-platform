"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { removeCredentials, saveCredentials, saveScrapeConfig, startImport } from "@/app/(app)/suppliers/actions";
import { applyServerErrors, CheckboxField, FormError, genericFailure, SelectField, TextAreaField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { credentialsSchema, scheduleLabels, scrapeConfigSchema, tierLabels, type CredentialsInput, type ScrapeConfigInput } from "@/lib/validation/catalogue";

const options = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));

export function ImportSettingsForm({ supplierId, initial, proxyAvailable }: { supplierId: string; initial: ScrapeConfigInput; proxyAvailable: boolean }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ScrapeConfigInput>({ resolver: zodResolver(scrapeConfigSchema), mode: "onTouched", defaultValues: initial });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await saveScrapeConfig(supplierId, values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return "fieldErrors" in result ? applyServerErrors<ScrapeConfigInput>(form.setError, result.fieldErrors) : setFormError(result.formError);
    form.reset(values);
    toast.success("Import settings saved");
    router.refresh();
  });

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate aria-label="Import settings" className="@container grid gap-5">
        <TextAreaField<ScrapeConfigInput> name="startUrls" label="Pages to Start From" tip="import.startUrls" rows={3} className="min-h-20" hint="One per line. Usually just the shop's home page, or a collection page" spellCheck={false} />
        <div className="grid gap-x-6 gap-y-4 @lg:grid-cols-2">
          <SelectField<ScrapeConfigInput> name="tier" label="How to Read the Site" tip="import.tier" placeholder="Choose" options={options(tierLabels)} />
          <SelectField<ScrapeConfigInput> name="schedule" label="Check for Changes" tip="import.schedule" placeholder="Choose" options={options(scheduleLabels)} />
          <TextField<ScrapeConfigInput> name="maxProducts" label="Most Products per Import" tip="import.limit" inputMode="numeric" autoComplete="off" />
        </div>
        <div className="grid gap-1.5">
          <CheckboxField<ScrapeConfigInput> name="useProxy" label="Use the Proxy for This Supplier" tip="import.proxy" />
          <FormError message={form.formState.errors.useProxy?.message} />
          {!proxyAvailable ? <p className="text-sm text-muted-foreground">The proxy is not connected yet, so this cannot be switched on.</p> : null}
        </div>
        <FormError message={formError} />
        <div>
          <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isDirty}>
            {form.formState.isSubmitting ? "Saving" : "Save Import Settings"}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

// Starts an import, and refreshes the page while one is running so the log updates by itself.
export function RunControls({ supplierId, running, canRun }: { supplierId: string; running: boolean; canRun: boolean }) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(timer);
  }, [running, router]);

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button
        type="button"
        disabled={starting || running || !canRun}
        onClick={async () => {
          setStarting(true);
          const result = await startImport(supplierId).catch(() => null);
          setStarting(false);
          if (!result?.ok) toast.error(result?.formError ?? "The import could not be started. Try again.");
          else toast.success("Import started");
          router.refresh();
        }}
      >
        {running ? "Import Running" : starting ? "Starting" : "Import Products Now"}
      </Button>
      <p role="status" className="text-sm text-muted-foreground">
        {running ? "This page updates by itself. You can leave and come back." : canRun ? "" : "Save the import settings first."}
      </p>
    </div>
  );
}

export function CredentialsForm({ supplierId, savedText }: { supplierId: string; savedText: string | null }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CredentialsInput>({ resolver: zodResolver(credentialsSchema), mode: "onTouched", defaultValues: { loginUrl: "", username: "", password: "" } });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await saveCredentials(supplierId, values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return "fieldErrors" in result ? applyServerErrors<CredentialsInput>(form.setError, result.fieldErrors) : setFormError(result.formError);
    form.reset();
    toast.success("Trade login saved");
    router.refresh();
  });

  return (
    <div className="@container grid gap-5">
      {savedText ? (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-background/70 px-4 py-2 ring-1 ring-foreground/[0.06]">
          <span>{savedText}</span>
          <button
            type="button"
            className="text-sm underline underline-offset-4"
            onClick={async () => {
              const result = await removeCredentials(supplierId).catch(() => null);
              if (!result?.ok) return void toast.error("The login could not be removed. Try again.");
              toast.success("Trade login removed");
              router.refresh();
            }}
          >
            Remove Saved Login
          </button>
        </p>
      ) : null}
      <FormProvider {...form}>
        <form onSubmit={onSubmit} noValidate aria-label="Trade login" className="grid gap-5">
          <TextField<CredentialsInput> name="loginUrl" label="Trade Portal Sign In Page" type="url" inputMode="url" placeholder="https://" autoComplete="off" />
          <div className="grid gap-5 @md:grid-cols-2">
            <TextField<CredentialsInput> name="username" label="Username or Email" tip="import.credentials" autoComplete="off" />
            <TextField<CredentialsInput> name="password" label="Password" type="password" autoComplete="new-password" />
          </div>
          <FormError message={formError} />
          <div>
            <Button type="submit" variant="outline" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Saving" : savedText ? "Replace Saved Login" : "Save Trade Login"}
            </Button>
          </div>
        </form>
      </FormProvider>
    </div>
  );
}
