"use client";

import { ChevronDown, Download } from "lucide-react";
import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

// The schedule PDF in its three copies, for the whole project or one room.
export function DownloadSchedule({ projectId, room, canSeeCosts, size = "default" }: { projectId: string; room?: { id: string; name: string }; canSeeCosts: boolean; size?: "default" | "sm" }) {
  const [suppliers, setSuppliers] = useState(false);
  const href = (copy: "client" | "studio" | "trade", extra = "") => `/api/projects/${projectId}/schedule-pdf?copy=${copy}${room ? `&room=${room.id}` : ""}${extra}`;
  const copies = [
    { copy: "client" as const, name: "Client Copy", text: suppliers ? "Client prices and supplier names. No trade cost or margin." : "Client prices only. No trade cost, margin or supplier names.", href: href("client", suppliers ? "&suppliers=1" : "") },
    ...(canSeeCosts ? [{ copy: "studio" as const, name: "Studio Copy", text: "Everything, including trade cost and margin. Keep it in the studio.", href: href("studio") }] : []),
    { copy: "trade" as const, name: "Trade Copy", text: "Sizes, materials and finishes for builders and trades. No prices.", href: href("trade") },
  ];
  const label = room ? `Download ${room.name} Schedule` : "Download Schedule";
  return (
    <Popover>
      <PopoverTrigger className={cn(buttonVariants({ variant: "outline", size: size === "sm" ? "sm" : "default" }), "h-11 pointer-fine:h-10")} aria-label={label}>
        <Download aria-hidden />
        {size === "sm" ? "Schedule" : "Download Schedule"}
        <ChevronDown aria-hidden className="opacity-60" />
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-80 gap-1 p-2">
        <PopoverTitle className="px-2 pt-1 font-heading text-[1.2rem] font-normal leading-tight">{room ? `${room.name} Schedule` : "Furniture and Finishes Schedule"}</PopoverTitle>
        <ul className="grid gap-1">
          {copies.map((c) => (
            <li key={c.copy}>
              <a href={c.href} download className="grid min-h-11 gap-0.5 rounded-lg px-2 py-2 hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
                <span className="text-sm font-medium">{c.name}</span>
                <span className="text-[13px] leading-snug text-muted-foreground">{c.text}</span>
              </a>
            </li>
          ))}
        </ul>
        <label className="mt-1 flex min-h-11 items-center gap-2.5 border-t border-border/70 px-2 pt-2 text-[13px]">
          <input type="checkbox" className="size-4 accent-foreground" checked={suppliers} onChange={(e) => setSuppliers(e.target.checked)} />
          Show supplier names on the Client Copy
        </label>
      </PopoverContent>
    </Popover>
  );
}
