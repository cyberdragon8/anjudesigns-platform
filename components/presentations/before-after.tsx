"use client";

import { useRef, useState } from "react";

const clamp = (n: number) => Math.min(100, Math.max(0, n));

/**
 * The room as it is now and the render of it, one over the other, with a divider to drag between them.
 * The divider is a slider: arrow keys move it, Home and End go all the way. Up and down still scroll the page
 * on a touch screen, and a sideways drag here moves the divider rather than changing screen.
 */
export function BeforeAfter({ before, after, alt }: { before: string; after: string; alt: string }) {
  const [pos, setPos] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const moveTo = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (r && r.width) setPos(clamp(((clientX - r.left) / r.width) * 100));
  };
  const shown = Math.round(pos);

  return (
    <div
      ref={box}
      className="relative touch-pan-y select-none overflow-hidden bg-foreground/[0.04] shadow-[var(--shadow-lift)] sm:rounded-3xl"
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        moveTo(e.clientX);
      }}
      onPointerMove={(e) => {
        if (dragging.current) moveTo(e.clientX);
      }}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- private file served by our own route */}
      <img src={after} alt={alt} draggable={false} className="block h-auto w-full" />
      {/* eslint-disable-next-line @next/next/no-img-element -- private file served by our own route */}
      <img src={before} alt="The room as it is now" draggable={false} className="absolute inset-0 h-full w-full object-cover" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
      <span aria-hidden className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white sm:left-5 sm:top-5">
        Before
      </span>
      <span aria-hidden className="pointer-events-none absolute right-3 top-3 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white sm:right-5 sm:top-5">
        After
      </span>
      <div aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_0_1px_rgb(0_0_0/0.15)]" style={{ left: `${pos}%` }} />
      <div
        role="slider"
        tabIndex={0}
        aria-label="Compare before and after"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={shown}
        aria-valuetext={`${shown} percent before`}
        className="absolute top-1/2 flex size-12 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full bg-white text-black shadow-[var(--shadow-lift)] outline-none ring-brand focus-visible:ring-4"
        style={{ left: `${pos}%` }}
        onKeyDown={(e) => {
          const step = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -25, PageUp: 25 }[e.key];
          if (step !== undefined) setPos((p) => clamp(p + step));
          else if (e.key === "Home") setPos(0);
          else if (e.key === "End") setPos(100);
          else return;
          e.preventDefault();
        }}
      >
        <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 6l-6 6 6 6M15 6l6 6-6 6" />
        </svg>
      </div>
    </div>
  );
}
