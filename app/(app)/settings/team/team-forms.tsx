"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { applyServerErrors, FormError, genericFailure, SelectField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { teamInviteSchema, teamRoles, type TeamInviteInput } from "@/lib/validation/team";
import { changeTeamRole, inviteTeamMember, removeTeamMember } from "./actions";

export type TeamRow = { membershipId: string; name: string; email: string; role: "studio_admin" | "designer"; isYou: boolean };
const link = "text-sm underline underline-offset-4 disabled:text-muted-foreground disabled:no-underline";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function Member({ member }: { member: TeamRow }) {
  const router = useRouter();
  const id = useId();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <li className="grid gap-2 px-6 py-4 sm:px-8 sm:py-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-4">
          <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand/10 font-heading text-lg text-brand">
            {initials(member.name)}
          </span>
          <p className="min-w-0">
            <span className="font-heading text-xl leading-tight">{member.name}</span>
            {member.isYou ? <span className="text-muted-foreground"> (you)</span> : null}
            <span className="block truncate text-sm text-muted-foreground">{member.email}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 sm:ml-auto">
          <label htmlFor={id} className="sr-only">
            Role for {member.name}
          </label>
          <select
            id={id}
            value={member.role}
            disabled={member.isYou}
            className="h-10 rounded-full border border-input bg-card px-4 text-sm disabled:bg-muted/50 disabled:text-muted-foreground"
            onChange={async (e) => {
              setError(null);
              const result = await changeTeamRole(member.membershipId, e.target.value).catch(() => null);
              if (!result?.ok) setError(result?.formError ?? genericFailure);
              else toast.success("Role changed");
              router.refresh();
            }}
          >
            {teamRoles.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          {member.isYou ? null : confirming ? (
            <>
              <button
                type="button"
                className={`${link} font-medium text-destructive`}
                onClick={async () => {
                  setError(null);
                  const result = await removeTeamMember(member.membershipId).catch(() => null);
                  if (!result?.ok) return setError(result?.formError ?? genericFailure);
                  toast.success("Removed from the team and signed out");
                  router.refresh();
                }}
              >
                Confirm Remove
              </button>
              <button type="button" className={link} onClick={() => setConfirming(false)}>
                Keep
              </button>
            </>
          ) : (
            <button type="button" className={link} aria-label={`Remove ${member.name}`} onClick={() => setConfirming(true)}>
              Remove
            </button>
          )}
        </div>
      </div>
      <FormError message={error} />
    </li>
  );
}

export function TeamList({ members }: { members: TeamRow[] }) {
  return (
    <ul aria-label="Team members" className="divide-y divide-border/70">
      {members.map((m) => (
        <Member key={`${m.membershipId}-${m.role}`} member={m} />
      ))}
    </ul>
  );
}

export function InviteTeamMember() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<TeamInviteInput>({ resolver: zodResolver(teamInviteSchema), mode: "onTouched", defaultValues: { name: "", email: "", role: "designer" } });
  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const result = await inviteTeamMember(values).catch(() => null);
    if (!result) return setFormError(genericFailure);
    if (!result.ok) return applyServerErrors<TeamInviteInput>(form.setError, result.fieldErrors);
    if (result.emailed) toast.success("Added to the team and emailed");
    else toast.warning("Added to the team, but the email could not be sent", { description: "Let them know they can sign in with their email address." });
    form.reset({ name: "", email: "", role: values.role });
    router.refresh();
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate aria-label="Add a team member" className="@container grid gap-4">
        <div className="grid gap-x-6 gap-y-4 @2xl:grid-cols-[1fr_1.2fr_11rem]">
          <TextField<TeamInviteInput> name="name" label="Name" maxLength={120} autoComplete="off" />
          <TextField<TeamInviteInput> name="email" label="Email Address" type="email" inputMode="email" autoComplete="off" />
          <SelectField<TeamInviteInput> name="role" label="Role" tip="team.role" placeholder="Choose" options={teamRoles} />
        </div>
        <FormError message={formError} />
        <div>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Adding" : "Add to Team"}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}
