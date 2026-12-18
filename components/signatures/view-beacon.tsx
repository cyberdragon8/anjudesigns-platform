"use client";

import { useEffect, useRef } from "react";
import { recordView } from "@/app/sign/actions";

// Tells the studio the document has been opened, once the page has loaded in a real browser. A mail app that
// checks the link without running the page is not counted.
export function ViewBeacon({ signRef }: { signRef: { token: string } | { requestId: string } }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    recordView(signRef).catch(() => undefined);
  }, [signRef]);
  return null;
}
