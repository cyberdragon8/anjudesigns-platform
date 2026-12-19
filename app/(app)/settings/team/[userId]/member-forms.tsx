"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { FormError, genericFailure } from "@/components/form/field";
import { ConfirmInline } from "@/components/ui/confirm-inline";
import { EmptyState, dangerOutline, dangerSolid, quietButton } from "@/components/ui/panel";
import { memberNameSchema } from "@/lib/validation/team";
import { RoleSelect } from "../team-forms";
import { removeMemberPasskey, removeTeamMember, renameMember, resendInvite, signOutMemberEverywhere } from "../actions";

/** The person's name, which turns into a field when clicked. Enter or leaving the field saves, Escape cancels. */
export function NameEditor({ userId, name }: { userId: string; name: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const errorId = useId();
  // The same check the server makes, shown under the field before anything is sent.
  const problem = (value: string) => {
    const result = memberNameSchema.safeParse(value);
    return result.success ? null : (result.error.issues[0]?.message ?? "Enter their name");
  };

  const save = () => {
    if (draft.trim() === name) {
      setError(null);
      return setEditing(false);
    }
    const wrong = problem(draft);
    if (wrong) return setError(wrong);
    startTransition(async () => {
      const result = await renameMember(userId, draft).catch(() => null);
      if (!result?.ok) {
        setError(result?.formError ?? genericFailure);
        input.current?.focus();
        return;
      }
      setError(null);
      setEditing(false);
      toast.success("Name saved");
      router.refresh();
    });
  };

  if (!editing) {
    return (
      <button
        type="button"
        aria-label={`Edit the name of ${name}`}
        onClick={() => {
          setDraft(name);
          setError(null);
          setEditing(true);
          requestAnimationFrame(() => input.current?.select());
        }}
        className="group/edit -mx-2 inline-flex min-h-9 items-center gap-2 rounded-md px-2 text-left transition-colors hover:bg-muted pointer-coarse:min-h-11"
      >
        {name}
        <Pencil aria-hidden className="size-3.5 text-muted-foreground opacity-60 transition-opacity group-hover/edit:opacity-100" />
      </button>
    );
  }
  return (
    <span className="grid gap-1">
      <input
        ref={input}
        aria-label="Name"
        value={draft}
        maxLength={120}
        autoComplete="off"
        disabled={pending}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(e) => {
          setDraft(e.target.value);
          if (error) setError(problem(e.target.value));
        }}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            save();
          }
          if (e.key === "Escape") {
            setError(null);
            setEditing(false);
          }
        }}
        className="h-10 w-full max-w-sm rounded-md border border-input bg-card px-3 text-[15px] aria-invalid:border-destructive pointer-coarse:h-11"
      />
      <span id={errorId}>
        <FormError message={error} />
      </span>
    </span>
  );
}

export function MemberRole({ membershipId, name, role, disabled }: { membershipId: string; name: string; role: "studio_admin" | "designer"; disabled: boolean }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="grid gap-1">
      <RoleSelect membershipId={membershipId} name={name} role={role} disabled={disabled} onError={setError} />
      <FormError message={error} />
    </span>
  );
}

export function ResendInviteButton({ membershipId, email, label }: { membershipId: string; email: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      className={quietButton}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const result = await resendInvite(membershipId).catch(() => null);
        setBusy(false);
        if (!result?.ok) return void toast.error(result?.formError ?? genericFailure);
        toast.success(`Invitation sent to ${email}`);
      }}
    >
      {busy ? "Sending" : "Resend Invite"}
    </button>
  );
}

export function SignOutEverywhere({ userId, isYou, count }: { userId: string; isYou: boolean; count: number }) {
  const router = useRouter();
  if (!count || (isYou && count <= 1)) return null;
  const label = isYou ? "Sign Out Other Devices" : "Sign Out Everywhere";
  return (
    <ConfirmInline
      label={label}
      confirmLabel={isYou ? "Confirm Sign Out of Other Devices" : "Confirm Sign Out Everywhere"}
      message={isYou ? "Every other device signed in to your account is signed out. This device stays signed in." : "They are signed out on every device and need an email code or passkey to get back in."}
      onConfirm={async () => {
        const result = await signOutMemberEverywhere(userId).catch(() => null);
        if (!result?.ok) return void toast.error(result?.formError ?? genericFailure);
        toast.success(result.count === 1 ? "Signed out of 1 device" : `Signed out of ${result.count} devices`);
        router.refresh();
      }}
    />
  );
}

export type PasskeyView = { id: string; name: string; added: string | null; synced: boolean };

export function MemberPasskeys({ userId, name, rows }: { userId: string; name: string; rows: PasskeyView[] }) {
  const router = useRouter();
  if (!rows.length) {
    return (
      <div className="px-6 py-6 sm:px-8">
        <EmptyState title="No Passkeys">{name} signs in with an email code. They can add a passkey under Settings, Security.</EmptyState>
      </div>
    );
  }
  return (
    <ul aria-label={`Passkeys for ${name}`} className="divide-y divide-border/70">
      {rows.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-4 sm:px-8">
          <p>
            <span className="font-medium">{p.name}</span>
            <span className="block text-sm text-muted-foreground">
              {p.added ? `Added ${p.added}` : "Added earlier"}
              {p.synced ? ", saved to a password manager or cloud account" : ", kept on one device"}
            </span>
          </p>
          <ConfirmInline
            label="Remove"
            ariaLabel={`Remove passkey ${p.name}`}
            confirmLabel="Confirm Remove Passkey"
            message="This passkey will no longer sign them in. Their email code still works."
            onConfirm={async () => {
              const result = await removeMemberPasskey(userId, p.id).catch(() => null);
              if (!result?.ok) return void toast.error(result?.formError ?? genericFailure);
              toast.success("Passkey removed");
              router.refresh();
            }}
          />
        </li>
      ))}
    </ul>
  );
}

export function RemoveFromStudio({ membershipId, name, blocked }: { membershipId: string; name: string; blocked: string | null }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (blocked) return <p className="text-sm text-muted-foreground">{blocked}</p>;
  if (!confirming) {
    return (
      <button type="button" className={dangerOutline} onClick={() => setConfirming(true)}>
        <Trash2 aria-hidden className="size-4" strokeWidth={1.8} />
        Remove From Studio
      </button>
    );
  }
  return (
    <div className="grid gap-3">
      <p className="text-sm font-medium text-destructive">{name} loses access at once and is signed out on every device.</p>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={dangerSolid}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            const result = await removeTeamMember(membershipId).catch(() => null);
            setBusy(false);
            if (!result?.ok) return setError(result?.formError ?? genericFailure);
            toast.success("Removed from the team and signed out");
            router.push("/settings/team");
            router.refresh();
          }}
        >
          {busy ? "Removing" : "Confirm Remove"}
        </button>
        <button type="button" autoFocus className={quietButton} onClick={() => setConfirming(false)}>
          Keep
        </button>
      </div>
      <FormError message={error} />
    </div>
  );
}
