"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { markTermsReviewed } from "@/app/(app)/settings/proposals/actions";
import { genericFailure } from "@/components/form/field";
import { Button } from "@/components/ui/button";

// For a studio that has read the standard terms and is happy with them as they are.
export function MarkTermsReviewed() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const result = await markTermsReviewed().catch(() => null);
        setBusy(false);
        if (!result?.ok) return void toast.error(genericFailure);
        toast.success("Terms marked as reviewed");
        router.refresh();
      }}
    >
      {busy ? "Saving" : "I Have Read the Terms"}
    </Button>
  );
}
