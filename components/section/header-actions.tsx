"use client";

import { Settings } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { PrintButton } from "@/components/reports/print-button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

// The actions at the top right of a section page, beside Help for This Page: one or two quiet actions, then a
// settings gear when the section has settings. Nothing outlined and nothing loud, so the figures lead.

/** A quiet header button: an icon and a short label, one height everywhere, 44px on touch screens. */
export const quietHeaderButton = "inline-flex h-10 items-center gap-2 rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-card hover:text-foreground pointer-coarse:h-11 print:hidden";

/** Print Report as a quiet header button. Phones do not show it, since a phone rarely prints. */
export function PrintAction() {
  return (
    <span className="contents max-sm:hidden">
      <PrintButton className={quietHeaderButton} />
    </span>
  );
}

/** A quiet header link with an icon, such as a link to a related page. */
export function QuietHeaderLink({ href, icon, children }: { href: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <Link href={href} className={`${quietHeaderButton} [&_svg]:size-4 [&_svg]:stroke-[1.7]`}>
      {icon ? <span aria-hidden className="contents">{icon}</span> : null}
      {children}
    </Link>
  );
}

/** The gear beside Help that opens the section's settings. Its name shows on hover and is read by screen readers. */
export function SettingsIconLink({ href, label }: { href: string; label: string }) {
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
