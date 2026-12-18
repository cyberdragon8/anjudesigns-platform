"use client";

import { useEffect, useState } from "react";
import { Lightbox } from "@/components/presentations/lightbox";
import type { HomePicture } from "@/lib/portal/home";

// The latest picture of each room. Tap one to see it full screen, where it can be zoomed.
export function RenderGallery({ pictures }: { pictures: HomePicture[] }) {
  const [open, setOpen] = useState<HomePicture | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <ul aria-label="Room pictures" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {pictures.map((p) => (
          <li key={p.key}>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setOpen(p)}
              className="group block w-full overflow-hidden rounded-2xl bg-card text-left shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="block aspect-[4/3] overflow-hidden bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element -- served privately to people allowed to see the presentation */}
                <img src={p.src} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
              </span>
              <span className="flex min-h-14 items-center justify-between gap-3 px-5 py-3">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.room ?? p.title}</span>
                  {p.room && p.room !== p.title ? <span className="block truncate text-sm text-muted-foreground">{p.title}</span> : null}
                </span>
                <span className="shrink-0 text-sm text-muted-foreground">Enlarge</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {open ? <Lightbox src={open.src} alt={open.room ?? open.title} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
