"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { genericFailure } from "@/components/form/field";
import { signOutMySession } from "./actions";

/** Signs out every device but the one in use, one at a time with the same action as each row's Sign Out. */
export function SignOutOthers({ ids }: { ids: string[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  if (!ids.length) return null;
  const run = async () => {
    setBusy(true);
    let failed = 0;
    for (const id of ids) {
      const result = await signOutMySession(id).catch(() => null);
      if (!result?.ok) failed++;
    }
    setBusy(false);
    setAsking(false);
    if (failed === ids.length) toast.error(genericFailure);
    else toast.success(ids.length - failed === 1 ? "Signed out of 1 other device" : `Signed out of ${ids.length - failed} other devices`);
    router.refresh();
  };
  const link = "inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4 pointer-fine:min-h-0 disabled:text-muted-foreground disabled:no-underline";
  return asking ? (
    <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      <span className="text-muted-foreground">Sign out {ids.length === 1 ? "1 other device" : `${ids.length} other devices`}?</span>
      <button type="button" className={`${link} text-destructive`} disabled={busy} onClick={run}>
        {busy ? "Signing Out" : "Confirm Sign Out"}
      </button>
      <button type="button" className={link} disabled={busy} onClick={() => setAsking(false)}>
        Keep
      </button>
    </span>
  ) : (
    <button type="button" className={link} onClick={() => setAsking(true)}>
      Sign Out Everywhere Else
    </button>
  );
}
