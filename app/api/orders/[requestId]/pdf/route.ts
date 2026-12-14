import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { formatTimestamp } from "@/lib/format";
import { renderPurchaseOrder } from "@/lib/orders/po-pdf";
import { getRequest } from "@/lib/orders/queries";
import { getProject } from "@/lib/projects/queries";

export async function GET(_request: Request, { params }: { params: Promise<{ requestId: string }> }) {
  const ctx = await getContext();
  const { requestId } = await params;
  const actor = ctx ? { platformRole: ctx.user.platformRole, role: ctx.role } : null;
  if (!ctx || !can(actor, "projects.manage") || !can(actor, "projects.view_costs") || !z.uuid().safeParse(requestId).success) return new Response("Not found", { status: 404 });
  const found = await getRequest(ctx.studio.id, requestId);
  if (!found || found.request.kind !== "order" || !found.request.poNumber) return new Response("Not found", { status: 404 });
  const project = await getProject(ctx.studio.id, found.request.projectId);
  const pdf = await renderPurchaseOrder({ poNumber: found.request.poNumber, dateText: formatTimestamp(found.request.sentAt ?? found.request.createdAt), studioName: ctx.studio.name, supplierName: found.supplier.name, accountNumber: found.supplier.accountNumber, projectName: project?.project.name ?? "", deliverTo: project?.project.siteAddress ?? null, lines: found.lines });
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${found.request.poNumber}.pdf"`, "Cache-Control": "private, no-store" } });
}
