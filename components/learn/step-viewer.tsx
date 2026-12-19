"use client";

import { ArrowLeft, ArrowRight, Check, Dumbbell, PlayCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { completeStep } from "@/app/(app)/learn/actions";
import type { CapturedStep } from "@/content/learn/types";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Shot } from "./shot";

type ViewStep = { id: string; slug: string; title: string; caption: string; line: string | null; help: string; route: string; target: string; state: "todo" | "done" | "updated" };

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

// Which way the last move went, so the next step slides in from the right side.
let lastSeen: { module: string; index: number } | null = null;

/** A small tick drawn in a circle, for a finished step. */
function DoneMark({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 40 40" className={cn("learn-pop size-10", className)}>
      <circle cx="20" cy="20" r="18" className="fill-clay/12 stroke-clay" strokeWidth="1.5" />
      <path d="M12.5 20.5 L18 26 L28 15" fill="none" className="learn-draw stroke-clay" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="24" strokeDashoffset="24" />
    </svg>
  );
}

export function StepViewer({
  module: mod,
  steps,
  index,
  shot,
  nextShot,
  refresher,
  practiceProjectId,
  nextModule,
}: {
  module: { id: string; title: string; icon: string; pending: boolean };
  steps: ViewStep[];
  index: number;
  shot: CapturedStep | null;
  nextShot: CapturedStep | null;
  refresher: boolean;
  practiceProjectId: string | null;
  nextModule: { id: string; title: string } | null;
}) {
  const router = useRouter();
  const step = steps[index];
  const [states, setStates] = useState(() => Object.fromEntries(steps.map((s) => [s.id, s.state])));
  const [justDone, setJustDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const [from] = useState(() => (lastSeen && lastSeen.module === mod.id && lastSeen.index > index ? "-14px" : "14px"));
  const q = refresher ? "?refresher=1" : "";
  const href = (i: number) => `/learn/${mod.id}/${steps[i].slug}${q}`;
  const prev = index > 0 ? href(index - 1) : null;
  const next = index + 1 < steps.length ? href(index + 1) : null;
  const allDone = steps.every((s) => states[s.id] === "done");

  useEffect(() => {
    lastSeen = { module: mod.id, index };
  }, [mod.id, index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
      if (e.key === "ArrowRight" && next) router.push(next);
      if (e.key === "ArrowLeft" && prev) router.push(prev);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, router]);

  // The rest of this page's steps, for Show Me to walk through on the real page.
  const tourIds = [step.id, ...steps.slice(index + 1).filter((s) => s.route === step.route).map((s) => s.id)];
  const showMe = `/learn/go/${encodeURIComponent(step.id)}?tour=${encodeURIComponent(tourIds.join(","))}`;
  const practiceHref = practiceProjectId
    ? step.route.includes("[projectId]")
      ? `/learn/go/${encodeURIComponent(step.id)}?project=${practiceProjectId}&tour=${encodeURIComponent(step.id)}`
      : `/projects/${practiceProjectId}`
    : null;

  const done = () => {
    setError(null);
    startSaving(async () => {
      const result = await completeStep(step.id);
      if (!result.ok) {
        setError(result.formError);
        return;
      }
      setStates((s) => ({ ...s, [step.id]: "done" }));
      setJustDone(step.id);
      router.refresh();
    });
  };

  const isDone = states[step.id] === "done";

  return (
    <div className="pb-6">
      <nav aria-label="Breadcrumb" className="rise text-sm text-muted-foreground">
        <Link href="/learn" className="hover:text-foreground">
          Learn
        </Link>
        <span aria-hidden className="mx-2">
          /
        </span>
        <span className="text-foreground">{mod.title}</span>
        {refresher ? <span className="ml-3 font-medium text-clay">30 Second Refresher</span> : null}
      </nav>

      {/* The step rail: every step in the module, done ones ticked. */}
      <ol aria-label="Steps" className="rise mt-5 flex gap-1.5" data-guide="learn.rail">
        {steps.map((s, i) => (
          <li key={s.id} className="min-w-0 flex-1">
            <Link
              href={href(i)}
              aria-current={i === index ? "step" : undefined}
              className="group block rounded-md pt-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span aria-hidden className={cn("block h-1.5 rounded-full transition-colors duration-300", i === index ? "bg-clay" : states[s.id] === "done" ? "bg-clay/45" : "bg-foreground/12 group-hover:bg-foreground/25")} />
              <span className={cn("mt-2 flex items-center gap-1 truncate text-xs max-sm:sr-only", i === index ? "font-medium text-foreground" : "text-muted-foreground")}>
                {states[s.id] === "done" ? <Check aria-hidden className="size-3 shrink-0 text-clay" strokeWidth={2.4} /> : null}
                <span className="truncate">
                  {i + 1}. {s.title}
                </span>
                {states[s.id] === "done" ? <span className="sr-only">, done</span> : states[s.id] === "updated" ? <span className="sr-only">, updated</span> : null}
              </span>
            </Link>
          </li>
        ))}
      </ol>

      <div key={step.id} className="learn-in mt-7 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_21rem]" style={{ ["--learn-from" as string]: from }}>
        <div data-guide="learn.picture">
          <Shot shot={shot ?? undefined} alt={`The ${step.title} screen. ${step.caption}`} icon={mod.icon} priority />
        </div>

        <div className="lg:sticky lg:top-8">
          <p className="text-sm text-muted-foreground">
            Step {index + 1} of {steps.length}
          </p>
          <h1 className="mt-2 text-[2rem] leading-[1.15] sm:text-[2.4rem]">{step.caption}</h1>
          {step.line ? <p className="mt-3 text-lg leading-relaxed text-muted-foreground">{step.line}</p> : null}

          <div className="mt-7 grid gap-2.5">
            {mod.pending ? (
              <p className="text-sm text-muted-foreground">This lesson is coming soon, when the new screens are ready.</p>
            ) : (
              <a href={showMe} data-guide="learn.show-me" className={cn(buttonVariants({ size: "lg" }), "justify-start")}>
                <PlayCircle aria-hidden className="size-5" strokeWidth={1.6} />
                Show Me
              </a>
            )}
            {practiceHref ? (
              <a href={practiceHref} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "justify-start")}>
                <Dumbbell aria-hidden className="size-5" strokeWidth={1.6} />
                Practice
              </a>
            ) : null}
            <Button type="button" size="lg" variant="outline" className="justify-start" onClick={done} disabled={saving} aria-pressed={isDone}>
              <Check aria-hidden className="size-5" strokeWidth={1.8} />
              {isDone ? "Done" : saving ? "Saving" : "Done"}
            </Button>
          </div>
          {!practiceHref ? <p className="mt-2 text-xs text-muted-foreground">Practice opens once your studio has a Practice Home project.</p> : null}

          <div aria-live="polite" className="min-h-14">
            {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
            {justDone === step.id ? (
              <div className="mt-4 flex items-center gap-3">
                <DoneMark />
                <p className="learn-fade text-sm">{allDone ? "That is the whole lesson. Well done." : "Nice work. On to the next one."}</p>
              </div>
            ) : null}
          </div>

          <div className="mt-6 flex items-center justify-between gap-3 border-t border-border pt-5">
            {prev ? (
              <Link href={prev} className={cn(buttonVariants({ variant: "ghost", size: "lg" }))}>
                <ArrowLeft aria-hidden className="size-5" />
                Back
              </Link>
            ) : (
              <Link href="/learn" className={buttonVariants({ variant: "ghost", size: "lg" })}>
                <ArrowLeft aria-hidden className="size-5" />
                Learn
              </Link>
            )}
            {next ? (
              <Link href={next} className={cn(buttonVariants({ size: "lg" }))}>
                Next
                <ArrowRight data-icon="inline-end" aria-hidden className="size-5" />
              </Link>
            ) : nextModule && !refresher ? (
              <Link href={`/learn/${nextModule.id}`} className={buttonVariants({ size: "lg" })}>
                {nextModule.title}
                <ArrowRight data-icon="inline-end" aria-hidden className="size-5" />
              </Link>
            ) : (
              <Link href="/learn" className={buttonVariants({ size: "lg" })}>
                Finish
                <ArrowRight data-icon="inline-end" aria-hidden className="size-5" />
              </Link>
            )}
          </div>
          <p className="mt-3 text-xs text-muted-foreground max-sm:hidden">Use the left and right arrow keys to move between steps.</p>
          {/* Fetch the next picture early so moving on feels instant. */}
          {nextShot?.light ? <link rel="prefetch" href={nextShot.light.src} /> : null}
          {nextShot?.dark ? <link rel="prefetch" href={nextShot.dark.src} /> : null}
        </div>
      </div>
    </div>
  );
}
