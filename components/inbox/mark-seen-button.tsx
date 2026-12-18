"use client";

import { CheckCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { markInboxSeen } from "@/app/(app)/inbox/actions";

/** Marks every item as seen, then reloads the page and the bell so the New labels and the count clear. */
export function MarkSeenButton({ disabled }: { disabled?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={disabled || pending}
      onClick={() =>
        start(async () => {
          const result = await markInboxSeen();
          if (!result.ok) {
            toast.error("That did not work. Try again.");
            return;
          }
          toast.success("All marked as seen");
          router.refresh();
        })
      }
      className="inline-flex h-11 items-center gap-2 rounded-full bg-card px-5 font-medium text-foreground shadow-[0_1px_2px_rgb(20_19_17/0.06)] ring-1 ring-foreground/12 transition-colors hover:ring-foreground/30 disabled:opacity-50 pointer-fine:h-10"
    >
      <CheckCheck aria-hidden className="size-4" />
      {pending ? "Marking..." : "Mark All as Seen"}
    </button>
  );
}
