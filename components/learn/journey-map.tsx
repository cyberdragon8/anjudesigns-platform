"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { LearnIcon } from "./icons";

export type JourneyNode = { stage: string; label: string; icon: string; href: string | null; fraction: number; state: string };

// The whole job as one path: lead to invoice. Twelve stops in three rows that wind back and forth, drawn in on
// first view. Each stop shows how much of its lesson is done and opens it. On a phone the path runs straight down.

const W = 1000;
const H = 470;
const COLS = 4;
const ROWS = 3;
const X0 = 110;
const X1 = 890;
const Y0 = 70;
const ROW_GAP = 165;

function position(i: number) {
  const row = Math.floor(i / COLS);
  const col = i % COLS;
  const along = row % 2 === 0 ? col : COLS - 1 - col;
  return { x: X0 + ((X1 - X0) / (COLS - 1)) * along, y: Y0 + row * ROW_GAP };
}

/** The winding path through every stop: straight along each row, a half circle down to the next. */
function pathFor(count: number) {
  const parts: string[] = [];
  const r = ROW_GAP / 2;
  for (let row = 0; row < Math.min(ROWS, Math.ceil(count / COLS)); row++) {
    const y = Y0 + row * ROW_GAP;
    const ltr = row % 2 === 0;
    const start = ltr ? X0 : X1;
    const end = ltr ? X1 : X0;
    if (row === 0) parts.push(`M ${start} ${y}`);
    parts.push(`L ${end} ${y}`);
    if (row < ROWS - 1 && (row + 1) * COLS < count) parts.push(`A ${r} ${r} 0 0 ${ltr ? 1 : 0} ${end} ${y + ROW_GAP}`);
  }
  return parts.join(" ");
}

function Ring({ fraction }: { fraction: number }) {
  const c = 2 * Math.PI * 30;
  return (
    <svg aria-hidden viewBox="0 0 68 68" className="absolute inset-0 size-full -rotate-90">
      <circle cx="34" cy="34" r="30" fill="none" className="stroke-foreground/10" strokeWidth="2.5" />
      {fraction > 0 ? <circle cx="34" cy="34" r="30" fill="none" className="stroke-clay" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${c * fraction} ${c}`} /> : null}
    </svg>
  );
}

function Stop({ node, index, shown, className, style }: { node: JourneyNode; index: number; shown: boolean; className?: string; style?: React.CSSProperties }) {
  const body = (
    <>
      <span className="relative flex size-[68px] items-center justify-center rounded-full bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] transition-transform duration-200 group-hover:-translate-y-0.5">
        <Ring fraction={node.fraction} />
        <LearnIcon name={node.icon} aria-hidden className={cn("size-6", node.fraction >= 1 ? "text-clay" : "text-foreground/70")} strokeWidth={1.5} />
      </span>
      <span className="mt-2 block max-w-[9.5rem] text-center text-sm font-medium leading-tight">{node.label}</span>
      <span className="mt-0.5 block text-center text-xs text-muted-foreground">{node.state}</span>
    </>
  );
  const cls = cn(
    "group flex flex-col items-center rounded-xl p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring motion-safe:transition-[opacity,transform] motion-safe:duration-500 motion-safe:ease-out",
    shown ? "opacity-100" : "opacity-0 motion-safe:translate-y-2",
    className,
  );
  const s = { ...style, transitionDelay: shown ? `${120 + index * 70}ms` : "0ms" };
  return node.href ? (
    <Link href={node.href} className={cls} style={s} aria-label={`${index + 1}. ${node.label}, ${node.state}`}>
      {body}
    </Link>
  ) : (
    <div className={cls} style={s}>
      {body}
    </div>
  );
}

export function JourneyMap({ nodes }: { nodes: JourneyNode[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- no animation to wait for
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={box} data-guide="learn.journey">
      {/* Wide screens: the winding path. */}
      <div className="relative hidden md:block" style={{ aspectRatio: `${W} / ${H}` }}>
        <svg aria-hidden viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full overflow-visible">
          <path d={pathFor(nodes.length)} fill="none" className="stroke-foreground/12" strokeWidth="1.5" />
          <path
            d={pathFor(nodes.length)}
            fill="none"
            className="stroke-clay/70 motion-safe:transition-[stroke-dashoffset] motion-safe:duration-[1400ms] motion-safe:ease-out"
            strokeWidth="1.5"
            strokeDasharray="1"
            pathLength={1}
            strokeDashoffset={shown ? 0 : 1}
          />
        </svg>
        <ol className="absolute inset-0">
          {nodes.map((n, i) => {
            const p = position(i);
            return (
              <li key={n.stage} className="absolute -translate-x-1/2" style={{ left: `${(p.x / W) * 100}%`, top: `${((p.y - 38) / H) * 100}%` }}>
                <Stop node={n} index={i} shown={shown} />
              </li>
            );
          })}
        </ol>
      </div>
      {/* Phones: one straight path down. */}
      <ol className="relative grid gap-5 pl-2 md:hidden">
        <span aria-hidden className="absolute bottom-8 left-[44px] top-8 w-px bg-foreground/12" />
        {nodes.map((n, i) => (
          <li key={n.stage} className="relative">
            <Stop node={n} index={i} shown={shown} className="flex-row gap-4 [&>span:nth-child(2)]:mt-0 [&>span:nth-child(2)]:text-left [&>span:nth-child(3)]:hidden" />
          </li>
        ))}
      </ol>
    </div>
  );
}
