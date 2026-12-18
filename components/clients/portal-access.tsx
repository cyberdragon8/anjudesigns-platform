"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { removePortalAccess, sendPortalInvite, sendPortalWelcomeFor } from "@/app/(app)/clients/actions";
import { inviteClient } from "@/app/(app)/projects/presentation-actions";
import { applyServerErrors, FormError, genericFailure, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Pill, quietButton } from "@/components/ui/panel";
import { inviteSchema, type InviteInput } from "@/lib/validation/presentations";
import { cn } from "@/lib/utils";

export type PortalPerson = { userId: string; name: string; email: string; projects: { id: string; name: string }[]; status: string; signedIn: boolean };

function Person({ clientId, person }: { clientId: string; person: PortalPerson }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"resend" | "remove" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (what: "resend" | "remove") => {
    setBusy(what);
    setError(null);
    const result = await (what === "resend" ? sendPortalInvite(clientId, person.userId) : removePortalAccess(clientId, person.userId)).catch(() => null);
    setBusy(null);
    if (!result) return setError(genericFailure);
    if (!result.ok) return setError(result.formError);
    toast.success(what === "resend" ? `Invite sent to ${person.email}` : "Access removed");
    setConfirming(false);
    router.refresh();
  };
  return (
    <li className="grid gap-2 px-6 py-4 sm:px-8">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{person.name}</span>
            <Pill tone={person.signedIn ? "good" : "neutral"}>{person.signedIn ? "Signed In" : "Invited"}</Pill>
          </p>
          <p className="truncate text-sm text-muted-foreground">{person.email}</p>
          <p className="mt-1 text-sm">
            <span className="text-muted-foreground">Can see </span>
            {person.projects.map((p) => p.name).join(", ")}
          </p>
          <p className="text-xs text-muted-foreground">{person.status}</p>
        </div>
        {confirming ? null : (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={quietButton} disabled={busy !== null} onClick={() => run("resend")} aria-label={`Resend invite to ${person.name}`}>
              {busy === "resend" ? "Sending" : "Resend Invite"}
            </button>
            <button type="button" className={quietButton} disabled={busy !== null} onClick={() => setConfirming(true)} aria-label={`Remove access for ${person.name}`}>
              Remove Access
            </button>
          </div>
        )}
      </div>
      {confirming ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-destructive/[0.04] p-3 ring-1 ring-destructive/20">
          <p className="text-sm">{person.name} will no longer be able to sign in to see these projects. Their comments and signatures are kept.</p>
          <Button type="button" variant="destructive" disabled={busy !== null} onClick={() => run("remove")}>
            {busy === "remove" ? "Removing" : "Confirm Remove Access"}
          </Button>
          <button type="button" className="min-h-11 px-2 text-sm underline underline-offset-4" onClick={() => setConfirming(false)}>
            Keep Access
          </button>
        </div>
      ) : null}
      <FormError message={error} />
    </li>
  );
}

// Who can sign in to this client's portal, and a form to give someone access to one or more of their projects.
export function PortalAccess({ clientId, people, projects, defaults }: { clientId: string; people: PortalPerson[]; projects: { id: string; name: string }[]; defaults: InviteInput }) {
  const router = useRouter();
  const [chosen, setChosen] = useState<string[]>(projects.map((p) => p.id));
  const [formError, setFormError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(people.length === 0);
  const form = useForm<InviteInput>({ resolver: zodResolver(inviteSchema), mode: "onTouched", defaultValues: defaults });

  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    if (!chosen.length) return setFormError("Tick at least one project they can see.");
    let added = 0;
    for (const projectId of chosen) {
      const result = await inviteClient(projectId, values).catch(() => null);
      if (!result) return setFormError(genericFailure);
      if (result.ok) {
        added++;
        continue;
      }
      // Already invited to this project is fine. Anything else stops here.
      const fieldErrors = "fieldErrors" in result ? result.fieldErrors : undefined;
      if (fieldErrors?.email?.[0]?.includes("already invited")) continue;
      if (fieldErrors) return applyServerErrors<InviteInput>(form.setError, fieldErrors);
      return setFormError("formError" in result ? String(result.formError) : genericFailure);
    }
    if (!added) return setFormError("They can already see every project you ticked.");
    const emailed = await sendPortalWelcomeFor(clientId, values.email).catch(() => ({ ok: false }));
    toast.success(emailed.ok ? `Access given. ${values.name} has been emailed how to sign in.` : "Access given, but the email could not be sent. Use Resend Invite.");
    form.reset({ name: "", email: "", phone: "" });
    setShowForm(false);
    router.refresh();
  });

  if (!projects.length) {
    return <p className="px-6 pb-6 text-sm leading-relaxed text-muted-foreground sm:px-8">Portal access is given for each project. Start a project for this client first. When a lead signs their agreement online, they are given access by themselves.</p>;
  }

  return (
    <div>
      {people.length ? (
        <ul aria-label="People with portal access" className="divide-y divide-border/70">
          {people.map((p) => (
            <Person key={p.userId} clientId={clientId} person={p} />
          ))}
        </ul>
      ) : null}
      <div className={cn("px-6 py-5 sm:px-8", people.length && "border-t border-border/70 bg-background/40")}>
        {showForm || people.length === 0 ? (
          <FormProvider {...form}>
            <form onSubmit={submit} noValidate aria-label="Give portal access" className="grid gap-3">
              <p className="font-medium">Give Someone Access</p>
              <div className="grid gap-x-4 sm:grid-cols-2">
                <TextField<InviteInput> name="name" label="Client Name" maxLength={120} autoComplete="off" />
                <TextField<InviteInput> name="email" label="Email Address" type="email" inputMode="email" autoComplete="off" />
                <TextField<InviteInput> name="phone" label="Mobile for Texts" type="tel" inputMode="tel" autoComplete="off" hint="Optional" />
              </div>
              <fieldset className="grid gap-1">
                <legend className="mb-1 text-sm font-medium">Projects They Can See</legend>
                {projects.map((p) => (
                  <label key={p.id} className="flex min-h-11 items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-[var(--foreground)]"
                      checked={chosen.includes(p.id)}
                      onChange={(e) => setChosen((now) => (e.target.checked ? [...now, p.id] : now.filter((id) => id !== p.id)))}
                    />
                    {p.name}
                  </label>
                ))}
              </fieldset>
              <FormError message={formError} />
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting ? "Inviting" : "Give Portal Access"}
                </Button>
                {people.length ? (
                  <button type="button" className="min-h-11 px-2 text-sm underline underline-offset-4" onClick={() => setShowForm(false)}>
                    Not Now
                  </button>
                ) : null}
              </div>
            </form>
          </FormProvider>
        ) : (
          <button type="button" className={quietButton} onClick={() => setShowForm(true)}>
            Invite Someone Else
          </button>
        )}
      </div>
    </div>
  );
}
