"use client";

import { ImageOff } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { emailFrameDocument } from "@/lib/mail/sanitize";

/**
 * Shows a received email's cleaned HTML in a sandboxed frame. No script can run in it, links open in a new tab,
 * and pictures from the web stay hidden until Show Images is chosen, so the sender cannot tell it was opened.
 * The frame grows to fit the email.
 */
export function EmailFrame({ html, remoteImages, title }: { html: string; remoteImages: boolean; title: string }) {
  const [showImages, setShowImages] = useState(false);
  const [height, setHeight] = useState(120);
  const frame = useRef<HTMLIFrameElement>(null);
  const observer = useRef<ResizeObserver | null>(null);
  const doc = useMemo(() => emailFrameDocument(html, { showImages }), [html, showImages]);

  useEffect(() => () => observer.current?.disconnect(), []);

  const measure = () => {
    const root = frame.current?.contentDocument?.documentElement;
    if (root) setHeight(Math.min(Math.max(root.scrollHeight + 4, 60), 6000));
  };

  return (
    <div className="grid gap-2">
      {remoteImages && !showImages ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-muted/70 px-3 py-2 text-sm text-muted-foreground">
          <ImageOff aria-hidden className="size-4 shrink-0" strokeWidth={1.7} />
          Pictures from the web are hidden, so the sender cannot see when this was opened.
          <button type="button" className="font-medium text-foreground underline underline-offset-4 pointer-coarse:min-h-11" onClick={() => setShowImages(true)}>
            Show Images
          </button>
        </div>
      ) : null}
      <iframe
        ref={frame}
        title={title}
        srcDoc={doc}
        // Same origin only so the frame can be measured. Without allow-scripts nothing in it can run.
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        referrerPolicy="no-referrer"
        className="w-full rounded-xl bg-white ring-1 ring-foreground/[0.06]"
        style={{ height }}
        onLoad={() => {
          measure();
          observer.current?.disconnect();
          const body = frame.current?.contentDocument?.body;
          if (body && typeof ResizeObserver !== "undefined") {
            observer.current = new ResizeObserver(measure);
            observer.current.observe(body);
          }
        }}
      />
    </div>
  );
}
