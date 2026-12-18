import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { SampleBoard } from "@/components/finishes/sample-board";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/session";
import { listSamples } from "@/lib/finishes/queries";
import { studioToday } from "@/lib/finishes/samples";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Samples" };

export default async function SamplesPage() {
  const ctx = await requirePermission("suppliers.manage");
  const samples = await listSamples(ctx.studio.id);

  return (
    <>
      <Breadcrumbs items={[{ label: "Finishes", href: "/finishes" }, { label: "Samples" }]} />
      <div>
        <PageHeader eyebrow="Sourcing" title="Samples" intro="Every sample asked for, from request to back with the supplier. Move a card along as it progresses, or drag it on a desktop." route="/finishes/samples">
          <Link href="/finishes/samples/library" className="underline underline-offset-4">
            Sample Library
          </Link>
        </PageHeader>
      </div>
      <SampleBoard samples={samples} today={studioToday()} />
    </>
  );
}
