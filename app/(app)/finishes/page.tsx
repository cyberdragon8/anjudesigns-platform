import type { Metadata } from "next";
import Link from "next/link";
import { FinishLibrary } from "@/components/finishes/finish-library";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/session";
import { listFinishes, listProjectsForPicker, listSupplierNames } from "@/lib/finishes/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Finishes" };

export default async function FinishesPage() {
  const ctx = await requirePermission("suppliers.manage");
  const [finishes, suppliers, projects] = await Promise.all([listFinishes(ctx.studio.id), listSupplierNames(ctx.studio.id), listProjectsForPicker(ctx.studio.id)]);

  return (
    <>
      <PageHeader eyebrow="Sourcing" title="Finishes" intro="Your library of paints, tiles, floors, fabrics, stone, timber and wallpaper. Add them to project rooms and request samples." route="/finishes">
        <Link href="/finishes/samples" className="inline-flex h-11 items-center rounded-full bg-card px-5 font-medium ring-1 ring-foreground/12 transition-colors hover:ring-foreground/30 pointer-fine:h-10">
          Open Samples
        </Link>
      </PageHeader>
      <FinishLibrary finishes={finishes} suppliers={suppliers} projects={projects} />
    </>
  );
}
