"use client";

import { ChevronDown, Flag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { setStage } from "@/app/(app)/projects/actions";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { stages, type Stage } from "@/lib/validation/projects";

/** A small menu at the end of the stage bar to move the project to another stage by hand. */
export function ChangeStageMenu({ projectId, stage }: { projectId: string; stage: Stage }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const choose = (next: string) => {
    if (next === stage) return;
    start(async () => {
      const result = await setStage(projectId, next).catch(() => null);
      if (!result?.ok) return void toast.error("The stage could not be changed. Try again.");
      toast.success("Stage updated");
      router.refresh();
    });
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-busy={pending || undefined}
        className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium ring-1 ring-inset ring-foreground/15 outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60"
      >
        <Flag aria-hidden className="size-3.5 text-muted-foreground" strokeWidth={1.8} />
        {pending ? "Changing" : "Change Stage"}
        <ChevronDown aria-hidden className="size-3.5 text-muted-foreground" strokeWidth={2} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Move the Project To</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={stage} onValueChange={(v) => choose(String(v))}>
            {stages.map((s) => (
              <DropdownMenuRadioItem key={s.value} value={s.value} className="min-h-9 pr-9">
                {s.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
