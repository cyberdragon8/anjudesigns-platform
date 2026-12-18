import type { Metadata } from "next";
import Link from "next/link";
import { NO_INDEX } from "@/lib/metadata";

export const metadata: Metadata = { title: "Page Not Found", robots: NO_INDEX };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-start justify-center px-6 sm:px-12">
      <p className="text-sm uppercase tracking-[0.3em] text-muted-foreground">Studio Anju</p>
      <h1 className="mt-4 max-w-2xl text-5xl leading-[1.08]">That page is not here.</h1>
      <p className="mt-5 max-w-xl text-lg text-muted-foreground">The link may be old, or the page may have been moved or removed. If someone sent you the link, ask them for a new one.</p>
      <div className="mt-8 flex flex-wrap gap-x-8 gap-y-3">
        <Link href="/dashboard" className="underline underline-offset-4">
          Go to Your Dashboard
        </Link>
        <Link href="/help/support" className="underline underline-offset-4">
          Contact Support
        </Link>
      </div>
    </main>
  );
}
