import type { Metadata } from "next";
import { Suspense } from "react";
import { OpenLink } from "./open-link";

export const metadata: Metadata = { title: "Your Presentation", robots: { index: false, follow: false }, referrer: "no-referrer" };

async function Opener({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <OpenLink token={token} />;
}

// The link is only spent when the button is pressed, so previews by mail and chat apps do not use it up.
export default function ShareLinkPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-6 py-16">
      <div className="rise w-full max-w-lg">
        <p className="mb-10 font-heading text-2xl">Studio Anju</p>
        <Suspense fallback={<p className="text-muted-foreground">Loading</p>}>
          <Opener params={params} />
        </Suspense>
      </div>
    </main>
  );
}
