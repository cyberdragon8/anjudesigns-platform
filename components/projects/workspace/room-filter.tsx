"use client";

import { ChevronDown, LayoutTemplate } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type RoomChoice = { id: string; name: string; count?: number };

/**
 * Which room a page is showing, as one button that opens a list of the rooms. The choice is the only thing kept in
 * the page address (?room=), so a link to a room's view still works. "Whole Project" is the empty choice.
 *
 * `noun` names what is counted beside each room, such as ["picture", "pictures"].
 */
export function RoomFilter({ rooms, value, total, noun, label = "Room", allLabel = "Whole Project", className }: { rooms: RoomChoice[]; value: string; total?: number; noun?: [string, string]; label?: string; allLabel?: string; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const current = rooms.find((r) => r.id === value);
  const counted = (n: number | undefined) => (n == null || !noun ? null : `${n} ${n === 1 ? noun[0] : noun[1]}`);

  const choose = (id: string) => {
    if (id === value) return;
    start(() => router.replace(id ? `${pathname}?room=${id}` : pathname, { scroll: false }));
  };

  const options = [{ id: "", name: allLabel, count: total }, ...rooms];

  return (
    <div data-guide="project.room-filter" className={cn("flex flex-wrap items-center gap-x-3 gap-y-1", className)}>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-busy={pending || undefined}
          className="inline-flex h-10 max-w-full cursor-pointer items-center gap-2 rounded-lg bg-card px-3.5 text-sm shadow-[var(--shadow-soft)] ring-1 ring-foreground/15 transition-colors outline-none hover:ring-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/60 data-popup-open:ring-foreground/40 pointer-coarse:h-11"
        >
          <LayoutTemplate aria-hidden className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.7} />
          <span className="text-muted-foreground">{label}:</span>
          <span className="truncate font-medium text-foreground">{current?.name ?? allLabel}</span>
          <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground" strokeWidth={2} />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-auto min-w-64 max-w-[min(22rem,calc(100vw-2rem))] p-1.5">
          <DropdownMenuGroup>
          <DropdownMenuLabel>Show {label}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={value} onValueChange={(v) => choose(String(v))}>
            {options.map((r) => (
              <DropdownMenuRadioItem key={r.id || "all"} value={r.id} className="min-h-10 gap-3 pr-9 pointer-coarse:min-h-11">
                <span className="min-w-0 flex-1 truncate">{r.name}</span>
                {counted(r.count) ? <span className="shrink-0 text-[12.5px] text-muted-foreground">{counted(r.count)}</span> : null}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <span className="text-[13px] text-muted-foreground">{rooms.length === 1 ? "1 room" : `${rooms.length} rooms`}</span>
    </div>
  );
}
