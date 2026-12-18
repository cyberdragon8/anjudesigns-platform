import type { Metadata } from "next";
import { z } from "zod";
import { AddFromLink, type SlotTarget } from "@/components/clipper/add-from-link";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { PageHeader } from "@/components/shell/page-header";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { listSuppliers } from "@/lib/catalogue/queries";
import { getProject } from "@/lib/projects/queries";
import { getSlot } from "@/lib/selection/queries";
import { isWebUrl } from "@/lib/validation/clipper";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Add From a Link" };

export default async function AddFromLinkPage({ searchParams }: { searchParams: Promise<{ url?: string; project?: string; slot?: string }> }) {
  const ctx = await requirePermission("suppliers.manage");
  const search = await searchParams;
  const suppliers = (await listSuppliers(ctx.studio.id)).map((s) => ({ id: s.supplier.id, name: s.supplier.name }));

  // Opened from a project item's options, the product can go straight onto that item.
  let slot: SlotTarget | null = null;
  const ids = z.object({ project: z.uuid(), slot: z.uuid() }).safeParse(search);
  if (ids.success && can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage")) {
    const [found, project] = await Promise.all([getSlot(ctx.studio.id, ids.data.project, ids.data.slot), getProject(ctx.studio.id, ids.data.project)]);
    if (found && project) slot = { projectId: project.project.id, slotId: found.slot.id, itemName: found.slot.name, roomName: found.room.name, projectName: project.project.name };
  }
  const initialUrl = search.url && search.url.length <= 1000 && isWebUrl(search.url) ? search.url : "";

  return (
    <>
      <Breadcrumbs items={slot ? [{ label: slot.projectName, href: `/projects/${slot.projectId}/schedule` }, { label: "Add From a Link" }] : [{ label: "Catalogue", href: "/catalogue" }, { label: "Add From a Link" }]} />
      <PageHeader title="Add From a Link" intro="Paste the link to a product on any website. Check what was found, then save it to your catalogue." route="/catalogue/add-from-link" />
      <AddFromLink suppliers={suppliers} slot={slot} initialUrl={initialUrl} />
    </>
  );
}
