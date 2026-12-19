"use client";

import { Maximize2, X } from "lucide-react";
import { useRef, type ReactNode } from "react";

/**
 * Puts an Enlarge button over a picture, which opens it large over the page. The large copy is a native dialog, so Escape, the
 * Close button or a click outside the picture closes it. The large copy has no name of its own, since the
 * picture it was opened from is still on the page.
 */
export function Lightbox({ src, label, children }: { src: string; label: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <div className="group relative">
        {children}
        <button
          type="button"
          aria-label={`Enlarge: ${label}`}
          title="Enlarge"
          className="absolute right-2 top-2 flex size-9 cursor-zoom-in items-center justify-center rounded-lg bg-background/90 text-foreground shadow-sm ring-1 ring-foreground/10 transition-opacity hover:bg-background focus-visible:opacity-100 pointer-coarse:size-11 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100"
          onClick={() => dialog.current?.showModal()}
        >
          <Maximize2 aria-hidden className="size-4" strokeWidth={1.8} />
        </button>
      </div>
      <dialog
        ref={dialog}
        aria-label={label}
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-black/90 p-0 backdrop:bg-black/60 open:flex open:items-center open:justify-center"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <button type="button" className="absolute right-3 top-3 inline-flex h-11 items-center gap-2 rounded-full bg-white/10 px-4 text-sm font-medium text-white hover:bg-white/20" onClick={() => dialog.current?.close()}>
          <X aria-hidden className="size-4" />
          Close
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element -- private file served by our own route */}
        <img src={src} alt="" loading="lazy" className="max-h-[92dvh] max-w-[94vw] rounded-lg object-contain" />
      </dialog>
    </>
  );
}
