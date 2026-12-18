"use client";

import { CircleHelp } from "lucide-react";
import Link from "next/link";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { tips, type TipKey } from "@/lib/help/tips";

// A small question mark that explains the field or heading beside it.
// Opens on hover, keyboard and tap, so it works the same on a desktop and an iPad.
export function HelpTip({ tip }: { tip: TipKey }) {
  const { text, article } = tips[tip];
  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={150}
        aria-label="More information"
        className="relative inline-flex size-6 items-center justify-center rounded-full text-muted-foreground hover:text-foreground pointer-coarse:after:absolute pointer-coarse:after:-inset-2 pointer-coarse:after:content-['']"
      >
        <CircleHelp className="size-4" aria-hidden />
      </PopoverTrigger>
      <PopoverContent side="top" className="w-64 gap-2 p-3 text-[13px] leading-snug">
        <p>{text}</p>
        <Link href={`/help/${article}`} className="font-medium underline underline-offset-4">
          Learn More
        </Link>
      </PopoverContent>
    </Popover>
  );
}
