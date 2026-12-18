"use client";

import { useState } from "react";
import { startCardPayment } from "@/app/(app)/portal/pay-actions";
import { genericFailure } from "@/components/form/field";

// Opens the secure checkout page for what is still owing on an invoice. Card details are entered there, not here.
export function PayByCard({ invoiceId, label }: { invoiceId: string; label: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="grid justify-items-end gap-1">
      <button
        type="button"
        disabled={busy}
        aria-label={`Pay by Card: ${label}`}
        className="inline-flex h-11 items-center rounded-full bg-foreground px-5 text-sm font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-60"
        onClick={async () => {
          setBusy(true);
          setError(null);
          const result = await startCardPayment(invoiceId).catch(() => null);
          if (result?.ok) {
            window.location.assign(result.url);
            return;
          }
          setBusy(false);
          setError(result?.formError ?? genericFailure);
        }}
      >
        {busy ? "Opening" : "Pay by Card"}
      </button>
      {error ? (
        <span role="alert" className="max-w-xs text-right text-sm font-medium text-destructive">
          {error}
        </span>
      ) : null}
    </span>
  );
}
