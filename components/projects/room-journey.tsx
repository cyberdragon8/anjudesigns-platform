import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import type { RoomJourney } from "@/lib/projects/room-journey";
import { cn } from "@/lib/utils";

/**
 * One room's way from ideas to a render, as four small steps. Done steps carry a tick. The first step still to do
 * is a button to it. `big` adds one large button for that step under the strip, for a page that cannot go on until
 * it is done (such as Renders for a room with nothing chosen).
 */
export function RoomJourneyStrip({ journey, big, showName = true, className }: { journey: RoomJourney; big?: boolean; showName?: boolean; className?: string }) {
  return (
    <div data-guide="project.room-journey" className={cn("grid gap-3", className)}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {showName ? <p className="min-w-36 text-sm font-semibold">{journey.roomName}</p> : null}
        <ol aria-label={`Steps for the ${journey.roomName}`} className="flex flex-wrap items-center gap-1.5">
          {journey.steps.map((step, i) => {
            const isNext = journey.next?.key === step.key;
            return (
              <li key={step.key} className="flex items-center gap-1.5">
                {i > 0 ? <span aria-hidden className="h-px w-3 bg-border" /> : null}
                {isNext && !big ? (
                  <Link href={step.href} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-foreground px-3 text-[13px] font-medium text-background transition-opacity hover:opacity-90 pointer-coarse:h-10">
                    <span aria-hidden className="opacity-75">{i + 1}</span>
                    {step.action}
                    <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.8} />
                  </Link>
                ) : (
                  <span
                    aria-current={isNext ? "step" : undefined}
                    className={cn("inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px]", step.done ? "bg-muted text-foreground" : isNext ? "font-semibold text-foreground ring-2 ring-inset ring-foreground" : "text-muted-foreground ring-1 ring-inset ring-border")}
                  >
                    {step.done ? <Check aria-hidden className="size-3.5" strokeWidth={2.4} /> : <span aria-hidden>{i + 1}</span>}
                    {step.label}
                    <span className="sr-only">{step.done ? ", done" : isNext ? ", next" : ", still to come"}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      {big && journey.next ? (
        <div>
          <Link href={journey.next.href} className="inline-flex h-12 items-center gap-2 rounded-lg bg-foreground px-6 text-[15px] font-medium text-background transition-opacity hover:opacity-90">
            Next: {journey.next.action}
            <ArrowRight aria-hidden className="size-4" strokeWidth={1.8} />
          </Link>
        </div>
      ) : null}
    </div>
  );
}
