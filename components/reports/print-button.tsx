"use client";

import { Printer } from "lucide-react";

/** Opens the browser's print dialog. The page's print styles leave out the menus and controls. */
export function PrintButton({ className }: { className?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={className}>
      <Printer aria-hidden className="size-4" strokeWidth={1.7} />
      Print Report
    </button>
  );
}
