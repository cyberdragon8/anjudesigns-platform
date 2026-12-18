import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { SigningView } from "@/components/signatures/signing-view";
import { accessByToken } from "@/lib/signatures/queries";

export const instant = false;
export const metadata: Metadata = { title: "Sign a Document", robots: { index: false, follow: false }, referrer: "no-referrer" };

type PageProps = { params: Promise<{ token: string }> };

function Unavailable() {
  return (
    <div className="rise max-w-xl">
      <h1 className="text-[2.75rem] leading-[1.02] sm:text-5xl">This Link Is Not Available</h1>
      <p className="mt-5 text-lg leading-relaxed text-foreground/80">It may have been cancelled or replaced by a newer email. Check for a more recent email from your designer, or ask them to send it again.</p>
    </div>
  );
}

// Opening the page only shows the document. Nothing is signed until the person types their name, ticks the box
// and presses Sign, so a mail app previewing the link changes nothing.
async function Signing({ params }: PageProps) {
  const { token } = await params;
  const access = await accessByToken(token);
  if (!access) return <Unavailable />;
  return <SigningView access={access} signRef={{ token }} />;
}

export default function SignPage({ params }: PageProps) {
  return (
    <main className="mx-auto w-full max-w-3xl px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      <Logo className="mb-10 h-8" />
      <Suspense fallback={<p className="text-muted-foreground">Loading</p>}>
        <Signing params={params} />
      </Suspense>
    </main>
  );
}
