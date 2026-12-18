import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { PageHeader } from "@/components/shell/page-header";
import { SampleLibrary } from "@/components/sourcing/sample-library";
import { requirePermission } from "@/lib/auth/session";
import { loadSampleLibrary } from "@/lib/sourcing/sample-cards";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Sample Library" };

export default async function SampleLibraryPage() {
  const ctx = await requirePermission("suppliers.manage");
  const library = await loadSampleLibrary(ctx.studio.id);
  const overdue = library.cards.filter((s) => (s.location === "with_client" || s.location === "with_supplier") && s.dueBackOn && s.dueBackOn < library.today).length;

  return (
    <>
      <Breadcrumbs items={[{ label: "Finishes", href: "/finishes" }, { label: "Samples", href: "/finishes/samples" }, { label: "Sample Library" }]} />
      <div>
        <PageHeader eyebrow="Sourcing" title="Sample Library" intro="Every physical sample the studio holds: where it is, who has it and when it is due back. Check a sample out when it leaves and in when it returns." route="/finishes/samples/library">
          <Link href="/finishes/samples" className="underline underline-offset-4">
            Sample Requests
          </Link>
        </PageHeader>
      </div>
      {overdue ? (
        <p role="status" className="rise mb-6 rounded-2xl bg-destructive/10 px-5 py-4 font-medium text-destructive">
          {overdue === 1 ? "1 sample is overdue." : `${overdue} samples are overdue.`} They are listed first.
        </p>
      ) : null}
      <SampleLibrary samples={library.cards} projects={library.projects} finishes={library.finishes} today={library.today} />
    </>
  );
}
