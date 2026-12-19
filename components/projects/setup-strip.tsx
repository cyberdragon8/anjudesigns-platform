"use client";

import { Check, CircleDashed, FileText, Images, Info, LayoutTemplate, ListChecks, Receipt, Ruler, UserCheck, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { dismissSetupChecklist } from "@/app/(app)/projects/setup-actions";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { ChecklistItem } from "@/lib/setup/wizard";
import { cn } from "@/lib/utils";

const icons: Record<string, LucideIcon> = { brief: FileText, rooms: Ruler, plans: LayoutTemplate, inspiration: Images, portal: UserCheck, deposit: Receipt };

// Why each step matters, in one sentence, for its tooltip.
const why: Record<string, string> = {
  brief: "Every scheme and selection follows the brief, so it comes first.",
  rooms: "Room sizes let schemes, plans and the fit check work.",
  plans: "A floor plan shows where each piece goes and that it fits.",
  inspiration: "Pictures of the look the client loves guide every choice.",
  portal: "The client can see the project, approve and pay in one place.",
  deposit: "A deposit confirms the job before design time is spent.",
};

// A short verb for each step's button.
const verb: Record<string, string> = { brief: "Write Brief", rooms: "Measure Rooms", plans: "Upload Plan", inspiration: "Add Inspiration", portal: "Invite Client", deposit: "Raise Deposit" };

// Short names for the strip. The full name is read out.
const short: Record<string, string> = { brief: "Brief", rooms: "Rooms", plans: "Plans", inspiration: "Inspiration", portal: "Portal", deposit: "Deposit" };

/**
 * The Setup Checklist on a project's overview, as one slim strip: "Setup 2 of 6" and six small steps, each ticked
 * or with a link to do it. It ticks itself from the project's own records. Once every step is done it folds away
 * behind Show Setup. Hide puts it away for this project.
 */
export function SetupStrip({ projectId, items, done }: { projectId: string; items: ChecklistItem[]; done: number }) {
  const router = useRouter();
  const allDone = done === items.length;
  const [open, setOpen] = useState(!allDone);
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;

  if (!open) {
    return (
      <p className="rise text-sm">
        <span className="inline-flex items-center gap-1 font-medium text-sage">
          <Check aria-hidden className="size-4" strokeWidth={2.4} />
          Setup done
        </span>{" "}
        <button type="button" onClick={() => setOpen(true)} className="cursor-pointer font-medium underline decoration-foreground/25 underline-offset-4 hover:decoration-foreground">
          Show Setup
        </button>
      </p>
    );
  }

  const hide = async () => {
    setBusy(true);
    const result = await dismissSetupChecklist(projectId).catch(() => null);
    setBusy(false);
    if (!result?.ok) return toast.error("The checklist could not be hidden. Try again.");
    setHidden(true);
    router.refresh();
  };

  return (
    <section aria-label={`Setup Checklist, ${done} of ${items.length} done`} data-guide="wizard.checklist.card" className="rise rounded-2xl bg-card px-4 py-4 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:px-5">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <ListChecks aria-hidden className="size-4 text-muted-foreground" strokeWidth={1.7} />
        <p className="text-[15px]">
          <span className="font-semibold">Setup</span>{" "}
          <span className="text-muted-foreground">
            {done} of {items.length}
          </span>
        </p>
        <span aria-hidden className="h-1.5 min-w-24 flex-1 overflow-hidden rounded-full bg-muted sm:max-w-56">
          <span className="block h-full rounded-full bg-sage" style={{ width: `${(done / items.length) * 100}%` }} />
        </span>
        <p className="text-[13px] text-muted-foreground max-lg:basis-full lg:flex-1">Six things every project needs before design starts. Each ticks itself as you go.</p>
        <button type="button" disabled={busy} onClick={allDone ? () => setOpen(false) : hide} className="cursor-pointer text-[13px] text-muted-foreground hover:text-foreground disabled:opacity-60">
          {busy ? "Hiding" : "Hide"}
        </button>
      </div>
      <ul aria-label="Setup checklist" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {items.map((item) => {
          const Icon = icons[item.key] ?? CircleDashed;
          return (
            <li key={item.key} className={cn("flex min-w-0 flex-col gap-2 rounded-xl p-3", item.done ? "bg-sage/10" : "bg-background/60 ring-1 ring-inset ring-border")}>
              <div className="flex items-center justify-between gap-1">
                <span aria-hidden className={cn("flex size-8 items-center justify-center rounded-lg", item.done ? "bg-sage/15 text-sage" : "bg-muted text-muted-foreground")}>
                  {item.done ? <Check className="size-4" strokeWidth={2.6} /> : <Icon className="size-4" strokeWidth={1.7} />}
                </span>
                {why[item.key] ? (
                  <Tooltip>
                    <TooltipTrigger aria-label={`Why ${short[item.key] ?? item.label} matters`} className="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground hover:text-foreground">
                      <Info aria-hidden className="size-3.5" strokeWidth={1.8} />
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs">{why[item.key]}</TooltipContent>
                  </Tooltip>
                ) : null}
              </div>
              <span className="text-[13px] font-medium leading-tight">
                <span aria-hidden>{short[item.key] ?? item.label}</span>
                <span className="sr-only">
                  {item.label}
                  {item.done ? ", done" : ", not done yet"}
                </span>
              </span>
              {item.done ? (
                <span className="mt-auto text-[12px] font-medium text-sage">Done</span>
              ) : (
                <Link href={item.href} aria-label={item.action} className="mt-auto inline-flex h-8 items-center justify-center rounded-md bg-card px-2 text-[12.5px] font-medium ring-1 ring-inset ring-foreground/15 transition-colors hover:bg-muted pointer-coarse:h-10">
                  {verb[item.key] ?? item.action}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
