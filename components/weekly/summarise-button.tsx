"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { summariseThisWeek } from "@/app/(app)/projects/weekly-actions";
import { genericFailure } from "@/components/form/field";
import { Button } from "@/components/ui/button";

/** Writes up this week so far for one project, replacing any summary already made for this week. */
export function SummariseButton({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      className="pointer-coarse:h-11"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const result = await summariseThisWeek(projectId).catch(() => null);
        setBusy(false);
        if (!result || !result.ok) return void toast.error(result?.formError ?? genericFailure);
        toast.success("This week is summarised");
        router.refresh();
      }}
    >
      {busy ? "Summarising" : "Summarise This Week"}
    </Button>
  );
}
