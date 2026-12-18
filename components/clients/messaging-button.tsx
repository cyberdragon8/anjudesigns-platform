"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { setClientOptionalMessages } from "@/app/(app)/clients/messaging-actions";
import { genericFailure } from "@/components/form/field";

/** Stops or allows optional messages to one of a client's addresses. */
export function MessagingButton({ clientId, channel, address, allow, label, done }: { clientId: string; channel: "email" | "sms"; address: string; allow: boolean; label: string; done: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      aria-label={`${label}: ${address}`}
      className="inline-flex h-10 items-center rounded-full bg-card px-4 text-sm font-medium ring-1 ring-foreground/12 hover:ring-foreground/30 disabled:opacity-50 pointer-coarse:h-11"
      onClick={async () => {
        setBusy(true);
        const result = await setClientOptionalMessages(clientId, channel, address, allow).catch(() => null);
        setBusy(false);
        if (!result?.ok) return void toast.error(result?.formError ?? genericFailure);
        toast.success(done);
        router.refresh();
      }}
    >
      {label}
    </button>
  );
}
