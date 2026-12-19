"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormError, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";
import { passkeyNameSchema, type PasskeyNameInput } from "@/lib/validation/security";

type Row = { id: string; name: string; added: string | null; synced: boolean };
type Props = { passkeys: Row[]; lastUsed?: string | null };
const link = "text-sm underline underline-offset-4 disabled:text-muted-foreground disabled:no-underline";

// Whether this browser can make and use passkeys at all. Unknown until the page is running in the browser.
export function usePasskeySupport() {
  const [supported, setSupported] = useState<boolean | null>(null);
  useEffect(() => {
    // Read once the page is in the browser. On the server there is no window to ask.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(typeof window !== "undefined" && typeof window.PublicKeyCredential === "function");
  }, []);
  return supported;
}

function PasskeyRow({ row }: { row: Row }) {
  const router = useRouter();
  const [mode, setMode] = useState<"view" | "rename" | "remove">("view");
  const [error, setError] = useState<string | null>(null);
  const form = useForm<PasskeyNameInput>({ resolver: zodResolver(passkeyNameSchema), mode: "onTouched", defaultValues: { name: row.name } });

  const rename = form.handleSubmit(async (values) => {
    setError(null);
    const { error: failed } = await authClient.passkey.updatePasskey({ id: row.id, name: values.name });
    if (failed) return setError("That name was not saved. Try again.");
    toast.success("Passkey renamed");
    setMode("view");
    router.refresh();
  });

  return (
    <li className="grid gap-3 px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p>
          <span className="font-medium">{row.name}</span>
          <span className="block text-sm text-muted-foreground">
            {row.added ? `Added ${row.added}` : "Added earlier"}
            {row.synced ? ", saved to a password manager or cloud account" : ", kept on one device"}
          </span>
        </p>
        {mode === "view" ? (
          <div className="flex gap-6">
            <button type="button" className={link} aria-label={`Rename ${row.name}`} onClick={() => setMode("rename")}>
              Rename
            </button>
            <button type="button" className={link} aria-label={`Remove ${row.name}`} onClick={() => setMode("remove")}>
              Remove
            </button>
          </div>
        ) : null}
      </div>
      {mode === "rename" ? (
        <FormProvider {...form}>
          <form onSubmit={rename} noValidate aria-label={`Rename ${row.name}`} className="grid max-w-md gap-2">
            <TextField<PasskeyNameInput> name="name" label="Passkey Name" maxLength={60} autoComplete="off" />
            <div className="flex items-center gap-6">
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Saving" : "Save Name"}
              </Button>
              <button type="button" className={link} onClick={() => setMode("view")}>
                Cancel
              </button>
            </div>
          </form>
        </FormProvider>
      ) : null}
      {mode === "remove" ? (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-destructive/5 px-4 py-2">
          <p className="text-sm text-muted-foreground">You will no longer be able to sign in with this passkey. Email codes still work.</p>
          <button
            type="button"
            className={`${link} font-medium text-destructive`}
            onClick={async () => {
              setError(null);
              const { error: failed } = await authClient.passkey.deletePasskey({ id: row.id });
              if (failed) return setError("That passkey was not removed. Try again.");
              toast.success("Passkey removed");
              router.refresh();
            }}
          >
            Confirm Remove
          </button>
          <button type="button" className={link} onClick={() => setMode("view")}>
            Keep
          </button>
        </div>
      ) : null}
      <FormError message={error} />
    </li>
  );
}

export function PasskeyManager({ passkeys, lastUsed }: Props) {
  const router = useRouter();
  const supported = usePasskeySupport();
  const [formError, setFormError] = useState<string | null>(null);
  // Checked when Add is pressed, not when the box loses focus: adding a passkey is optional, so an empty box is not a mistake.
  const form = useForm<PasskeyNameInput>({ resolver: zodResolver(passkeyNameSchema), mode: "onTouched", defaultValues: { name: "" } });

  const add = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await authClient.passkey.addPasskey({ name: values.name }).catch(() => ({ error: { message: "" } }));
    if (result?.error) {
      // Closing the device's prompt is not a fault, so it gets a plain explanation.
      return setFormError("The passkey was not added. If you closed the prompt from your device, choose Add a Passkey to try again.");
    }
    toast.success("Passkey added");
    form.reset({ name: "" });
    router.refresh();
  });

  return (
    <div className="grid gap-6">
      {passkeys.length ? (
        <div className="grid gap-2">
          <ul aria-label="Your passkeys" className="divide-y divide-border/70 overflow-hidden rounded-xl ring-1 ring-foreground/[0.08]">
            {passkeys.map((row) => (
              <PasskeyRow key={row.id} row={row} />
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">{lastUsed ? `A passkey was last used to sign in ${lastUsed}.` : "No sign in with a passkey yet."}</p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">You have not added a passkey yet.</p>
      )}

      {supported === false ? (
        <p className="max-w-2xl text-sm text-muted-foreground">This browser cannot create passkeys. Try a current version of Safari, Chrome or Edge, or keep using email codes.</p>
      ) : (
        <FormProvider {...form}>
          <form id="add-passkey" onSubmit={add} noValidate aria-label="Add a passkey" className="grid max-w-md scroll-mt-24 gap-2 border-t border-border/70 pt-5">
            <TextField<PasskeyNameInput> name="name" label="Name for This Passkey" tip="security.passkey_name" maxLength={60} autoComplete="off" placeholder="For example Studio iPad" />
            <FormError message={formError} />
            <div>
              <Button type="submit" disabled={form.formState.isSubmitting || supported === null}>
                {form.formState.isSubmitting ? "Waiting for Your Device" : "Add a Passkey"}
              </Button>
            </div>
          </form>
        </FormProvider>
      )}
    </div>
  );
}
