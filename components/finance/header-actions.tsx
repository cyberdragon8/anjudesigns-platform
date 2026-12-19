"use client";

import { Settings } from "lucide-react";
import Link from "next/link";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** A quiet header button: an icon and a short label, one height everywhere, 44px on touch screens. */
export const quietHeaderButton = "inline-flex h-10 items-center gap-2 rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-card hover:text-foreground pointer-coarse:h-11 print:hidden";

/** The gear beside Help that opens Accounting Settings. Its name shows on hover and is read by screen readers. */
export function SettingsIconLink({ href = "/settings/accounting", label = "Accounting Settings" }: { href?: string; label?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={label}
        render={<Link href={href} />}
        className="inline-flex size-10 items-center justify-center rounded-md text-muted-foreground ring-1 ring-foreground/10 transition-colors hover:bg-card hover:text-foreground hover:ring-foreground/25 pointer-coarse:size-11 print:hidden"
      >
        <Settings aria-hidden className="size-4" strokeWidth={1.7} />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
