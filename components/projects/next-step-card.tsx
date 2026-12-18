import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { NextStep } from "@/lib/projects/next-step";

// One clear suggestion for what to do next on a project, with a button straight to it.
export function NextStepCard({ step }: { step: NextStep }) {
  return (
    <section aria-label="Next step" className="rise mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-2xl bg-card px-6 py-5 shadow-[var(--shadow-soft)] ring-1 ring-brand/25 sm:px-8">
      <div className="min-w-0 max-w-2xl">
        <p className="eyebrow mb-1.5">Next Step</p>
        <h2 className="text-[1.5rem] leading-tight">{step.title}</h2>
        <p className="mt-1 text-[15px] leading-relaxed text-muted-foreground">{step.text}</p>
      </div>
      <Link href={step.href} className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-opacity hover:opacity-90 pointer-fine:h-10">
        {step.action}
        <ArrowRight aria-hidden className="size-4" strokeWidth={1.8} />
      </Link>
    </section>
  );
}
