import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { Suspense } from "react";
import { privateLinkPage } from "@/lib/metadata";
import { OpenLink } from "./open-link";

// The same title and shared link for every presentation, so nothing about the project shows in a preview.
export const metadata: Metadata = privateLinkPage("Your Presentation");

async function Opener({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <OpenLink token={token} />;
}

// The link is only spent when the button is pressed, so previews by mail and chat apps do not use it up.
export default function ShareLinkPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <div aria-hidden className="relative hidden overflow-hidden bg-foreground lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_15%_100%,rgb(176_72_43/0.55),transparent_60%),radial-gradient(90%_70%_at_100%_0%,rgb(227_161_132/0.25),transparent_55%)]" />
        <Logo tone="light" className="absolute bottom-12 left-12 h-10" />
      </div>
      <div className="flex items-center justify-center px-6 py-16 sm:px-12">
        <div className="rise w-full max-w-lg">
          <Logo className="mb-12 h-8 lg:hidden" />
          <Suspense fallback={<p className="text-muted-foreground">Loading</p>}>
            <Opener params={params} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
