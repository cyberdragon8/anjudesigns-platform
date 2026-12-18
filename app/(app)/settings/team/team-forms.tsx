"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronRight, KeyRound, MonitorSmartphone } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";
import { applyServerErrors, FormError, genericFailure, SelectField, TextField } from "@/components/form/field";
import { DeviceIcon } from "@/components/team/device-icon";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/ui/panel";
import type { DeviceType } from "@/lib/auth/device";
import { initials, statusLabels, type MemberStatus } from "@/lib/team/rules";
import { teamInviteSchema, teamRoles, type TeamInviteInput } from "@/lib/validation/team";
import { cn } from "@/lib/utils";
import { changeTeamRole, inviteTeamMember, resendInvite } from "./actions";

export type TeamRow = {
  membershipId: string;
  userId: string;
  name: string;
  email: string;
  role: "studio_admin" | "designer";
  isYou: boolean;
  status: MemberStatus;
  lastActive: string;
  lastSignIn: { ago: string; device: string; deviceType: DeviceType; location: string } | null;
  passkeys: number;
  sessions: number;
};

const link = "inline-flex h-8 items-center rounded-full px-3 text-xs font-medium ring-1 ring-inset ring-foreground/15 transition-colors hover:bg-muted hover:ring-foreground/30 pointer-coarse:h-11 disabled:opacity-50";
const cols = "xl:grid-cols-[minmax(0,2fr)_minmax(10.5rem,1.1fr)_minmax(0,0.75fr)_minmax(0,0.9fr)_minmax(0,1.7fr)_minmax(0,0.7fr)_auto]";
const statusTone: Record<MemberStatus, "good" | "brand" | "neutral"> = { active: "good", invited: "brand", inactive: "neutral" };

export function StatusPill({ status }: { status: MemberStatus }) {
  return <Pill tone={statusTone[status]}>{statusLabels[status]}</Pill>;
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span aria-hidden className={cn("flex size-11 shrink-0 items-center justify-center rounded-full bg-brand/10 font-heading text-lg text-brand", className)}>
      {initials(name)}
    </span>
  );
}

/** The role picker, labelled "Role for {name}". Your own role cannot be changed. */
export function RoleSelect({ membershipId, name, role, disabled, onError }: { membershipId: string; name: string; role: TeamRow["role"]; disabled: boolean; onError: (message: string | null) => void }) {
  const router = useRouter();
  const id = useId();
  return (
    <>
      <label htmlFor={id} className="sr-only">
        Role for {name}
      </label>
      <select
        id={id}
        value={role}
        disabled={disabled}
        className="h-9 w-full max-w-52 rounded-full border border-input bg-card px-3.5 text-[13.5px] disabled:bg-muted/50 disabled:text-muted-foreground pointer-coarse:h-11"
        onChange={async (e) => {
          onError(null);
          const result = await changeTeamRole(membershipId, e.target.value).catch(() => null);
          if (!result?.ok) onError(result?.formError ?? genericFailure);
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
    </>
  );
}

function Cell({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center justify-between gap-3 text-sm xl:block", className)}>
      <span className="text-xs text-muted-foreground xl:hidden">{label}</span>
      <div className="text-right xl:text-left">{children}</div>
    </div>
  );
}

function Member({ member }: { member: TeamRow }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const href = `/settings/team/${member.userId}`;
  return (
    <li className={cn("grid gap-x-4 gap-y-3 px-5 py-4 transition-colors hover:bg-muted/30 sm:px-6 xl:items-center", cols)}>
      <div className="flex min-w-0 items-center gap-3.5">
        <Avatar name={member.name} />
        <p className="min-w-0">
          <Link href={href} className="font-heading text-[1.2rem] leading-tight underline-offset-4 hover:underline">
            {member.name}
          </Link>
          {member.isYou ? <span className="text-muted-foreground"> (you)</span> : null}
          <span className="block truncate text-sm text-muted-foreground">{member.email}</span>
        </p>
      </div>

      <Cell label="Role">
        <RoleSelect membershipId={member.membershipId} name={member.name} role={member.role} disabled={member.isYou} onError={setError} />
      </Cell>

      <Cell label="Status">
        <StatusPill status={member.status} />
      </Cell>

      <Cell label="Last Active">
        <span className={member.status === "invited" ? "text-muted-foreground" : ""}>{member.lastActive}</span>
      </Cell>

      <Cell label="Last Sign In">
        {member.lastSignIn ? (
          <span className="block">
            <span className="inline-flex items-center gap-1.5">
              <DeviceIcon type={member.lastSignIn.deviceType} />
              {member.lastSignIn.device}
            </span>
            <span className="block text-xs text-muted-foreground">
              {member.lastSignIn.location}, {member.lastSignIn.ago}
            </span>
          </span>
        ) : member.status === "invited" ? (
          <span className="inline-flex flex-wrap items-center justify-end gap-x-3 xl:justify-start">
            <span className="text-muted-foreground">Never signed in</span>
            <button
              type="button"
              className={link}
              disabled={sending}
              aria-label={`Resend Invite to ${member.name}`}
              onClick={async () => {
                setError(null);
                setSending(true);
                const result = await resendInvite(member.membershipId).catch(() => null);
                setSending(false);
                if (!result?.ok) return setError(result?.formError ?? genericFailure);
                toast.success(`Invitation sent to ${member.email}`);
                router.refresh();
              }}
            >
              {sending ? "Sending" : "Resend Invite"}
            </button>
          </span>
        ) : (
          <span className="text-muted-foreground">Not recorded</span>
        )}
      </Cell>

      <Cell label="Security">
        <span className="inline-flex items-center gap-3 text-[13px]">
          <span title={member.passkeys === 1 ? "1 passkey" : `${member.passkeys} passkeys`} className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5", member.passkeys ? "bg-sage/12 text-sage" : "bg-muted text-muted-foreground")}>
            <KeyRound aria-hidden className="size-3.5" strokeWidth={1.8} />
            {member.passkeys}
            <span className="sr-only">{member.passkeys === 1 ? " passkey" : " passkeys"}</span>
          </span>
          <span title={member.sessions === 1 ? "1 device signed in" : `${member.sessions} devices signed in`} className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
            <MonitorSmartphone aria-hidden className="size-3.5" strokeWidth={1.8} />
            {member.sessions}
            <span className="sr-only">{member.sessions === 1 ? " device signed in" : " devices signed in"}</span>
          </span>
        </span>
      </Cell>

      <div className="flex items-center justify-end">
        <Link
          href={href}
          aria-label={`Open ${member.name}`}
          className="flex size-10 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground pointer-coarse:size-11"
        >
          <ChevronRight aria-hidden className="size-5" />
        </Link>
      </div>
      {error ? (
        <div className="xl:col-span-7">
          <FormError message={error} />
        </div>
      ) : null}
    </li>
  );
}

export function TeamList({ members }: { members: TeamRow[] }) {
  return (
    <>
      <div aria-hidden className={cn("hidden gap-4 border-b border-border/70 bg-muted/40 px-6 py-3 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground xl:grid", cols)}>
        <span>Member</span>
        <span>Role</span>
        <span>Status</span>
        <span>Last Active</span>
        <span>Last Sign In</span>
        <span>Security</span>
        <span className="w-10" />
      </div>
      <ul aria-label="Team members" className="divide-y divide-border/70">
        {members.map((m) => (
          <Member key={`${m.membershipId}-${m.role}`} member={m} />
        ))}
      </ul>
    </>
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
