"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { AgreementDocument } from "@/lib/proposals/types";
import { AgreementView } from "./agreement-view";

// The live preview beside the New Lead and Proposal workspace: the agreement as the client reads it, at a
// readable size in a column that scrolls on its own. Gaps not filled in yet are softly highlighted.

export function PreviewPaper({ doc }: { doc: AgreementDocument }) {
  return (
    <div className="rounded-2xl bg-card px-6 py-7 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] 2xl:px-9 2xl:py-9">
      <AgreementView document={doc} preview />
    </div>
  );
}

// Full screen on a phone or tablet, at the page's own width, the way a client reads it on the same screen.
export function PreviewSheet({ doc, onClose }: { doc: AgreementDocument; onClose: () => void }) {
  const close = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label="Proposal preview" className="fixed inset-0 z-50 flex flex-col bg-background">
      <div className="flex items-center justify-between gap-3 border-b border-border/70 bg-card px-4 py-2.5">
        <p className="text-sm">
          <span className="font-medium">Live Preview</span> <span className="text-muted-foreground">As the client sees it</span>
        </p>
        <button
          ref={close}
          type="button"
          onClick={onClose}
          className="inline-flex h-10 items-center gap-1.5 rounded-md px-3 text-sm font-medium ring-1 ring-inset ring-foreground/15 hover:ring-foreground/35 pointer-coarse:h-11"
        >
          <X aria-hidden className="size-4" />
          Close
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-6">
        <div className="mx-auto max-w-3xl rounded-2xl bg-card p-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-10">
          <AgreementView document={doc} preview />
        </div>
      </div>
    </div>
  );
}
