"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { rebuildSearchIndex } from "./actions";

export function RebuildButton() {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await rebuildSearchIndex();
            setMessage(result.ok ? "Rebuilding now. It usually takes a few minutes. Refresh this page to see the counts change." : result.formError);
          })
        }
      >
        {pending ? "Starting" : "Rebuild Search Index"}
      </Button>
      {message ? (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      ) : null}
    </div>
  );
}
