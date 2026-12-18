import type { Metadata } from "next";
import { Suspense } from "react";
import { PresentShell } from "@/components/presentations/present-shell";
import { JoinForm } from "./join-form";

export const instant = false;
export const metadata: Metadata = { title: "Follow a Live Presentation", robots: { index: false, follow: false }, referrer: "no-referrer" };

type PageProps = { searchParams: Promise<{ code?: string | string[] }> };

async function Join({ searchParams }: PageProps) {
  const { code } = await searchParams;
  const initial = (Array.isArray(code) ? code[0] : code) ?? "";
  return <JoinForm initialCode={initial.slice(0, 12)} />;
}

// Where a client joins a presentation their designer is running live, by typing the code or scanning the QR code.
export default function JoinLivePage({ searchParams }: PageProps) {
  return (
    <PresentShell>
      <Suspense fallback={<p className="text-muted-foreground">Loading</p>}>
        <Join searchParams={searchParams} />
      </Suspense>
    </PresentShell>
  );
}
