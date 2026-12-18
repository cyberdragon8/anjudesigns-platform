"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { cn } from "@/lib/utils";

// Moves focus into an overlay when it opens and back to whatever opened it when it closes.
export function useFocusReturn(target: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    target.current?.focus();
    return () => opener?.focus?.();
  }, [target]);
}

type View = { scale: number; x: number; y: number };
const MAX = 5;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * A full screen picture viewer. Pinch or double tap to zoom, drag to move around when zoomed, swipe down or press
 * Close to leave. With a mouse, scroll to zoom. With a keyboard, plus and minus zoom and Escape closes (Escape is
 * handled by the deck, which knows which overlay is on top).
 */
export function Lightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 });
  const [pull, setPull] = useState(0);
  // True while a finger or the mouse is down, so the picture follows it without easing.
  const [active, setActive] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ kind: "pinch" | "pan" | "pull"; view: View; dist: number; anchor: { x: number; y: number }; start: { x: number; y: number }; at: number; moved: boolean } | null>(null);
  const lastTap = useRef<{ at: number; x: number; y: number } | null>(null);
  useFocusReturn(close);

  // The point on the picture, relative to its centre at scale 1, that sits under a point on screen.
  const centre = () => {
    const r = stage.current?.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: 0, y: 0 };
  };
  const zoomAt = (from: View, scale: number, screen: { x: number; y: number }, anchor?: { x: number; y: number }): View => {
    const c = centre();
    const s = clamp(scale, 1, MAX);
    const a = anchor ?? { x: (screen.x - c.x - from.x) / from.scale, y: (screen.y - c.y - from.y) / from.scale };
    if (s <= 1.01) return { scale: 1, x: 0, y: 0 };
    return { scale: s, x: screen.x - c.x - s * a.x, y: screen.y - c.y - s * a.y };
  };
  const mid = () => {
    const [a, b] = [...pointers.current.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dist: Math.hypot(a.x - b.x, a.y - b.y) };
  };

  const zoomBy = (factor: number) => setView((v) => zoomAt(v, v.scale * factor, centre()));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt || "Picture"}
      className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white"
      style={{ opacity: 1 - Math.min(0.6, Math.abs(pull) / 400) }}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "+" || e.key === "=") zoomBy(1.5);
        else if (e.key === "-") zoomBy(1 / 1.5);
        else if (e.key === "0") setView({ scale: 1, x: 0, y: 0 });
        else return;
        e.preventDefault();
      }}
    >
      <div className="flex items-center justify-between gap-4 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 sm:px-6">
        <p className="min-w-0 truncate text-sm text-white/75">{view.scale > 1 ? "Drag to look around. Double tap to zoom out." : "Pinch or double tap to zoom. Swipe down to close."}</p>
        <div className="flex shrink-0 items-center gap-2">
          {view.scale > 1 ? (
            <button type="button" className="h-11 rounded-full px-4 text-sm font-medium text-white ring-1 ring-white/30 hover:ring-white/60" onClick={() => setView({ scale: 1, x: 0, y: 0 })}>
              Fit to Screen
            </button>
          ) : null}
          <button ref={close} type="button" className="h-11 rounded-full bg-white px-5 text-sm font-medium text-black" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
      <div
        ref={stage}
        className="relative flex-1 touch-none select-none overflow-hidden"
        onWheel={(e) => setView((v) => zoomAt(v, v.scale * (e.deltaY < 0 ? 1.15 : 1 / 1.15), { x: e.clientX, y: e.clientY }))}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setActive(true);
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointers.current.size === 2) {
            const m = mid();
            const c = centre();
            gesture.current = { kind: "pinch", view, dist: m.dist || 1, anchor: { x: (m.x - c.x - view.x) / view.scale, y: (m.y - c.y - view.y) / view.scale }, start: m, at: Date.now(), moved: true };
          } else if (pointers.current.size === 1) {
            gesture.current = { kind: view.scale > 1 ? "pan" : "pull", view, dist: 0, anchor: { x: 0, y: 0 }, start: { x: e.clientX, y: e.clientY }, at: Date.now(), moved: false };
          }
        }}
        onPointerMove={(e) => {
          if (!pointers.current.has(e.pointerId)) return;
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const g = gesture.current;
          if (!g) return;
          if (g.kind === "pinch" && pointers.current.size === 2) {
            const m = mid();
            setView(zoomAt(g.view, (g.view.scale * m.dist) / g.dist, m, g.anchor));
            return;
          }
          const dx = e.clientX - g.start.x;
          const dy = e.clientY - g.start.y;
          if (Math.hypot(dx, dy) > 8) g.moved = true;
          if (g.kind === "pan") setView({ ...g.view, x: g.view.x + dx, y: g.view.y + dy });
          if (g.kind === "pull") setPull(Math.max(0, dy));
        }}
        onPointerUp={(e) => {
          pointers.current.delete(e.pointerId);
          const g = gesture.current;
          if (pointers.current.size > 0) {
            // One finger lifted from a pinch: carry on as a pan from here.
            const [rest] = [...pointers.current.values()];
            gesture.current = { kind: "pan", view, dist: 0, anchor: { x: 0, y: 0 }, start: rest, at: Date.now(), moved: true };
            return;
          }
          gesture.current = null;
          setActive(false);
          if (!g) return;
          if (g.kind === "pull" && pull > 110) return onClose();
          setPull(0);
          if (!g.moved && Date.now() - g.at < 300) {
            const now = { at: Date.now(), x: e.clientX, y: e.clientY };
            const prev = lastTap.current;
            if (prev && now.at - prev.at < 320 && Math.hypot(now.x - prev.x, now.y - prev.y) < 40) {
              lastTap.current = null;
              setView((v) => (v.scale > 1 ? { scale: 1, x: 0, y: 0 } : zoomAt(v, 2.5, now)));
            } else {
              lastTap.current = now;
            }
          }
        }}
        onPointerCancel={(e) => {
          pointers.current.delete(e.pointerId);
          gesture.current = null;
          setActive(false);
          setPull(0);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- private file served by our own route, or a supplier picture */}
        <img
          src={src}
          alt={alt}
          draggable={false}
          referrerPolicy="no-referrer"
          className={cn("absolute inset-0 m-auto max-h-full max-w-full object-contain will-change-transform", !active && "transition-transform duration-200 ease-out")}
          style={{ transform: `translate(${view.x}px, ${view.y + pull}px) scale(${view.scale})` }}
        />
      </div>
    </div>
  );
}
