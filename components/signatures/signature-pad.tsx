"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_DRAWN_SIGNATURE_LENGTH } from "@/lib/signatures/document";

// A box to draw a signature in with a finger, pen or mouse. Pointer events cover all three, and touch-action is
// off inside the box so drawing on an iPad does not scroll the page. The drawing is handed back as a PNG.
export function SignaturePad({ onChange, label = "Draw Your Signature" }: { onChange: (dataUrl: string) => void; label?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(true);
  const [tooBig, setTooBig] = useState(false);

  // Sized to the box on screen at the device's pixel density, so lines stay sharp on retina screens.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const rect = el.getBoundingClientRect();
    el.width = Math.round(rect.width * ratio);
    el.height = Math.round(rect.height * ratio);
    const ctx = el.getContext("2d");
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = "#141311";
  }, []);

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const finish = () => {
    if (!drawing.current) return;
    drawing.current = false;
    last.current = null;
    const data = canvas.current?.toDataURL("image/png") ?? "";
    const fits = data.length <= MAX_DRAWN_SIGNATURE_LENGTH;
    setTooBig(!fits);
    onChange(fits ? data : "");
  };

  const clear = () => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (el && ctx) ctx.clearRect(0, 0, el.width, el.height);
    setEmpty(true);
    setTooBig(false);
    onChange("");
  };

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm font-medium">
          {label} <span className="font-normal text-muted-foreground">(optional)</span>
        </span>
        <button type="button" onClick={clear} disabled={empty} className="inline-flex min-h-11 items-center px-2 text-sm underline underline-offset-4 disabled:text-muted-foreground disabled:no-underline">
          Clear Drawing
        </button>
      </div>
      {/* Always light, so the ink shows in dark mode and the saved picture has a known background. */}
      <canvas
        ref={canvas}
        role="img"
        aria-label={empty ? "Empty signature box. Draw your signature here with a finger, pen or mouse." : "Your drawn signature"}
        className="h-40 w-full cursor-crosshair touch-none rounded-xl bg-[#fbfaf7] ring-1 ring-foreground/15 sm:h-44"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drawing.current = true;
          last.current = point(event);
          const ctx = canvas.current?.getContext("2d");
          if (ctx && last.current) {
            ctx.beginPath();
            ctx.arc(last.current.x, last.current.y, 1.2, 0, Math.PI * 2);
            ctx.fillStyle = "#141311";
            ctx.fill();
          }
          setEmpty(false);
        }}
        onPointerMove={(event) => {
          if (!drawing.current || !last.current) return;
          const ctx = canvas.current?.getContext("2d");
          if (!ctx) return;
          const next = point(event);
          ctx.beginPath();
          ctx.moveTo(last.current.x, last.current.y);
          ctx.lineTo(next.x, next.y);
          ctx.stroke();
          last.current = next;
        }}
        onPointerUp={finish}
        onPointerCancel={finish}
        onPointerLeave={finish}
      />
      {tooBig ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          That drawing is too detailed to save. Clear it and sign more simply, or leave it empty.
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">Your typed name is your signature. A drawing is added to it if you make one.</p>
      )}
    </div>
  );
}
