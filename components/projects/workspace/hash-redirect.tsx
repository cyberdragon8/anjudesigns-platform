"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Older links, such as message emails, point at a part of the project page by its anchor, like #messages. Those
 * parts now have their own tabs, so the overview sends such a link on to the tab.
 */
export function HashRedirect({ routes }: { routes: Record<string, string> }) {
  const router = useRouter();
  useEffect(() => {
    const to = routes[window.location.hash];
    if (to) router.replace(to);
  }, [routes, router]);
  return null;
}
