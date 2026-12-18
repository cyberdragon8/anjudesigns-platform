"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { openShareLink } from "@/app/present/actions";
import { Button } from "@/components/ui/button";

const messages = {
  invalid: "This link is not valid. Check that you copied all of it, or ask your designer for a new one.",
  used: "This link has already been opened. For your security each link works once. Ask your designer for a new one, or use the same device and browser you first opened it on.",
  expired: "This link has expired. Ask your designer for a new one.",
  revoked: "This link has been cancelled. Ask your designer for a new one.",
  unpublished: "This presentation is not available right now. Ask your designer when it will be ready.",
};

export function OpenLink({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (problem) {
    return (
      <div role="alert">
        <h1 className="text-[2.75rem] leading-[1.02] sm:text-5xl">This Link Cannot Be Opened</h1>
        <p className="mt-5 text-lg leading-relaxed text-foreground/80">{problem}</p>
      </div>
    );
  }
  return (
    <>
      <h1 className="text-[2.75rem] leading-[1.02] sm:text-6xl">Your Presentation Is Ready</h1>
      <p className="mt-5 text-lg leading-relaxed text-muted-foreground">This is a private link made for you. It opens once, on this device.</p>
      <Button
        type="button"
        size="lg"
        className="mt-10"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const result = await openShareLink(token).catch(() => null);
          if (!result) {
            setBusy(false);
            return setProblem("Something went wrong opening the link. Check your connection and try again.");
          }
          if (!result.ok) return setProblem(messages[result.reason]);
          router.replace(`/present/view/${result.presentationId}`);
        }}
      >
        {busy ? "Opening" : "Open Presentation"}
      </Button>
    </>
  );
}
