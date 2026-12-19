"use client";

import dynamic from "next/dynamic";
import type { TourViewerProps } from "./tour-viewer";

// The 360 degree viewer only runs in the browser, so it is loaded after the page.
const Viewer = dynamic(() => import("./tour-viewer"), {
  ssr: false,
  loading: () => (
    <div role="status" className="flex aspect-[4/3] w-full animate-pulse items-center justify-center rounded-2xl bg-muted text-muted-foreground ring-1 ring-foreground/[0.06] motion-reduce:animate-none sm:aspect-[16/9]">
      Opening the photo tour
    </div>
  ),
});

export function TourViewerLoader(props: TourViewerProps) {
  return <Viewer {...props} />;
}
