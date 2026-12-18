"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Refreshes the page's data every so often while something is waiting on someone else, such as a proposal out
// for signature, so Viewed and Signed show up without a reload. Pauses while the tab is in the background.
export function AutoRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}
