"use client";

import Link from "next/link";
import { useEffect } from "react";

const TITLE = "Something Went Wrong | Studio Anju";

// Shown when a page fails while loading. The reference matches the entry in the server logs.
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // An error screen cannot set a title the usual way, so the tab is renamed while it shows. Trying again puts the
  // page's own title back, unless the next page has already set a new one.
  useEffect(() => {
    const before = document.title;
    document.title = TITLE;
    return () => {
      if (document.title === TITLE) document.title = before;
    };
  }, []);
  return (
    <main className="flex min-h-dvh flex-col items-start justify-center px-6 sm:px-12">
      <p className="text-sm uppercase tracking-[0.3em] text-muted-foreground">Studio Anju</p>
      <h1 className="mt-4 max-w-2xl text-5xl leading-[1.08]">Something went wrong on our side.</h1>
      <p className="mt-5 max-w-xl text-lg text-muted-foreground">Your work up to your last save is safe. Try again, and if it keeps happening, contact support and quote the reference below.</p>
      {error.digest ? <p className="mt-4 text-sm text-muted-foreground">Reference: {error.digest}</p> : null}
      <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-3">
        <button type="button" onClick={reset} className="bg-foreground px-5 py-2.5 text-sm font-medium text-background">
          Try Again
        </button>
        <Link href="/help/support" className="underline underline-offset-4">
          Contact Support
        </Link>
      </div>
    </main>
  );
}
