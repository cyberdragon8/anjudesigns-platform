"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { signOutMySession } from "@/app/(app)/settings/security/actions";
import { signOutMemberSession } from "@/app/(app)/settings/team/actions";
import { genericFailure } from "@/components/form/field";
import { EmptyState } from "@/components/ui/panel";
import type { SessionRow } from "@/lib/team/view";
import { DeviceIcon } from "./device-icon";

const link = "inline-flex items-center text-sm underline underline-offset-4 pointer-coarse:min-h-11 disabled:text-muted-foreground disabled:no-underline";

/**
 * Devices that are signed in now. Each can be signed out, except the one you are using, which is marked This Device.
 * For a team member's page pass their userId. For your own Security page leave it out.
 */
export function SessionList({ rows, userId, label = "Signed-in devices", inset = "panel" }: { rows: SessionRow[]; userId?: string; label?: string; /** "card" lines rows up with a settings card's heading. */ inset?: "panel" | "card" }) {
  const pad = inset === "card" ? "px-5 sm:px-6" : "px-6 sm:px-8";
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  if (!rows.length) {
    return (
      <div className={`${pad} py-6`}>
        <EmptyState title="Not Signed In Anywhere">Nobody is signed in to this account on any device right now.</EmptyState>
      </div>
    );
  }
  return (
    <ul aria-label={label} className="divide-y divide-border/70">
      {rows.map((s) => (
        <li key={s.id} className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4 ${pad}`}>
          <div className="flex min-w-0 items-start gap-3">
            <DeviceIcon type={s.deviceType} className="mt-1" />
            <div className="min-w-0">
              <p className="font-medium">
                {s.device}
                {s.isCurrent ? <span className="ml-2 text-sm font-medium text-[var(--success)]">This Device</span> : null}
              </p>
              <p className="text-sm text-muted-foreground">
                {s.location}
                {s.ip ? `, ${s.ip}` : null}
              </p>
              <p className="text-sm text-muted-foreground">
                Signed in {s.signedIn}
                {s.method ? ` with ${s.method.toLowerCase()}` : ""}, last active {s.lastActive}
              </p>
            </div>
          </div>
          {s.isCurrent ? null : (
            <button
              type="button"
              className={link}
              disabled={busy === s.id}
              aria-label={`Sign Out This Device: ${s.device}, ${s.location}`}
              onClick={async () => {
                setBusy(s.id);
                const result = await (userId ? signOutMemberSession(userId, s.id) : signOutMySession(s.id)).catch(() => null);
                setBusy(null);
                if (!result?.ok) return void toast.error(result?.formError ?? genericFailure);
                toast.success("Signed out of that device");
                router.refresh();
              }}
            >
              {busy === s.id ? "Signing Out" : "Sign Out"}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
