"use client";

import { Info } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { customPeriodReady, periodChoices, type Period } from "@/lib/finance/periods";
import { cn } from "@/lib/utils";

// The period a section page covers (Finance, Reports), as one segmented control on a single line. The presets are plain links, so
// they work before any script has loaded. Custom opens From and To in the same line, and the range shows as soon
// as both dates are filled in. Enter shows it straight away. The period is kept in the page address.

const segment = (active: boolean) =>
  cn(
    "inline-flex h-8 items-center rounded-[0.4rem] px-3 text-[13.5px] max-sm:px-2.5 font-medium whitespace-nowrap transition-colors pointer-coarse:h-10",
    "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
    active ? "bg-card text-foreground shadow-[var(--shadow-soft)] ring-1 ring-foreground/10" : "text-muted-foreground hover:text-foreground",
  );

// Shorter names on a phone, so the five choices fit across one line.
const phoneLabels: Record<string, string> = { month: "Month", quarter: "Quarter", fy: "This FY", "last-fy": "Last FY" };

const dateInput = "h-8 w-[9.5rem] rounded-md bg-background px-2.5 text-sm ring-1 ring-inset ring-foreground/15 focus-visible:ring-foreground/40 focus-visible:outline-none pointer-coarse:h-10";

const defaultTip = "Drafts and voided documents are not counted.";

/**
 * The period picker. summary is the one line under it, tip the detail behind its info icon, and after anything
 * quiet that belongs on the same line, such as a link to hide the comparison.
 */
export function PeriodPicker({ period, summary, keep = {}, basePath = "/finance", tip = defaultTip, tipLabel = "What is counted", after, className }: { period: Period; summary: string; keep?: Record<string, string>; basePath?: string; tip?: ReactNode; tipLabel?: string; after?: ReactNode; className?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [custom, setCustom] = useState(period.key === "custom");
  const [from, setFrom] = useState(period.from);
  const [to, setTo] = useState(period.to);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fromField = useRef<HTMLInputElement>(null);

  const href = (query: Record<string, string>) => `${basePath}?${new URLSearchParams({ ...keep, ...query }).toString()}`;

  const apply = (now: boolean, nextFrom = from, nextTo = to) => {
    if (timer.current) clearTimeout(timer.current);
    const range = customPeriodReady(nextFrom, nextTo);
    if (!range) return;
    if (period.key === "custom" && range.from === period.from && range.to === period.to) return;
    const go = () => startTransition(() => router.push(href({ period: "custom", from: range.from, to: range.to }), { scroll: false }));
    if (now) go();
    else timer.current = setTimeout(go, 500);
  };

  // Typing a date one digit at a time waits a moment, so the page is not reloaded for every digit.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const invalid = custom && from && to && from > to;

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <form
        aria-label="Period"
        onSubmit={(event) => {
          event.preventDefault();
          apply(true);
        }}
        className="flex flex-wrap items-center gap-x-3 gap-y-2"
      >
        <div role="group" aria-label="Choose a period" className="-mx-1 max-w-[calc(100%+0.5rem)] overflow-x-auto px-1 py-1 [scrollbar-width:none]">
          <ul className="inline-flex items-center gap-0.5 rounded-lg bg-muted/70 p-0.5 ring-1 ring-inset ring-foreground/[0.06]">
            {periodChoices.map((choice) => {
              const active = !custom && period.key === choice.key;
              return (
                <li key={choice.key}>
                  <Link href={href({ period: choice.key })} scroll={false} aria-current={active ? "true" : undefined} onClick={() => setCustom(false)} className={segment(active)}>
                    <span className="max-sm:hidden">{choice.label}</span>
                    <span className="sm:hidden">{phoneLabels[choice.key]}</span>
                  </Link>
                </li>
              );
            })}
            <li>
              <button
                type="button"
                aria-pressed={custom}
                aria-controls="custom-period"
                onClick={() => {
                  setCustom(true);
                  requestAnimationFrame(() => fromField.current?.focus());
                }}
                className={segment(custom)}
              >
                Custom
              </button>
            </li>
          </ul>
        </div>
        {custom ? (
          <div id="custom-period" className="flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-1.5">
              <span className="text-muted-foreground max-sm:w-10">From</span>
              <input ref={fromField} type="date" name="from" required value={from} max={to || undefined} onChange={(e) => {
                  setFrom(e.target.value);
                  apply(false, e.target.value, to);
                }} className={dateInput} />
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-muted-foreground max-sm:w-10">To</span>
              <input type="date" name="to" required value={to} min={from || undefined} onChange={(e) => {
                  setTo(e.target.value);
                  apply(false, from, e.target.value);
                }} className={dateInput} />
            </label>
            {/* Enter in a date field submits the form. The button is there for that, and for screen readers. */}
            <button type="submit" className="sr-only">
              Show This Period
            </button>
            {invalid ? (
              <span role="alert" className="text-destructive">
                From must be on or before To
              </span>
            ) : null}
          </div>
        ) : null}
      </form>
      <p aria-live="polite" className="text-[13.5px] leading-6 text-muted-foreground tabular-nums lining-nums">
        <span className={cn("transition-opacity", pending && "opacity-60")}>{pending ? "Updating" : summary}</span>{" "}
        <Tooltip>
          <TooltipTrigger aria-label={tipLabel} className="relative inline-flex size-6 align-middle items-center justify-center rounded-full text-muted-foreground hover:text-foreground pointer-coarse:after:absolute pointer-coarse:after:-inset-2 pointer-coarse:after:content-['']">
            <Info aria-hidden className="size-3.5" strokeWidth={1.8} />
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">{tip}</TooltipContent>
        </Tooltip>
        <span className="sr-only">{tip}</span>
        {after ? <span className="ml-2 inline-flex flex-wrap items-center gap-x-3 align-middle">{after}</span> : null}
      </p>
    </div>
  );
}
