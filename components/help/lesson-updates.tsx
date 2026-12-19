import { GraduationCap } from "lucide-react";
import Link from "next/link";
import { allSteps, getModule } from "@/content/learn/modules";

/** The Learn steps that changed on a day, so a What's New entry links straight to each 30 second refresher. */
export function stepsChangedOn(date: string) {
  return allSteps.filter((s) => s.changed === date && !getModule(s.module)?.pendingCapture);
}

export function LessonUpdates({ date }: { date: string }) {
  const steps = stepsChangedOn(date);
  if (!steps.length) return null;
  return (
    <div className="not-prose my-6 rounded-xl bg-muted/50 px-5 py-4 ring-1 ring-foreground/[0.06]">
      <p className="flex items-center gap-2 text-sm font-medium">
        <GraduationCap aria-hidden className="size-4 text-clay" strokeWidth={1.7} />
        Lessons Updated
      </p>
      <ul className="mt-2 grid gap-1 text-sm">
        {steps.map((s) => (
          <li key={s.id}>
            <Link href={`/learn/${s.module}/${s.slug}`} className="underline decoration-clay underline-offset-4">
              {getModule(s.module)!.title}: {s.title}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
