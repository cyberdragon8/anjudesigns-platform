import { eq } from "drizzle-orm";
import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { studioBranding } from "@/lib/db/schema";
import { renderProposalPdf } from "@/lib/documents/proposal-pdf";
import { formatTimestamp } from "@/lib/format";
import { getProject, getProposal } from "@/lib/projects/queries";

// PDFs can embed PNG and JPG logos. Anything else falls back to the studio name in text.
async function loadLogo(logoUrl: string | null | undefined, request: Request): Promise<{ data: Buffer; format: "png" | "jpg" } | null> {
  if (!logoUrl) return null;
  try {
    const response = await fetch(new URL(logoUrl, request.url), { signal: AbortSignal.timeout(5000) });
    const type = response.headers.get("content-type") ?? "";
    if (!response.ok || !(type.startsWith("image/png") || type.startsWith("image/jpeg"))) return null;
    return { data: Buffer.from(await response.arrayBuffer()), format: type.startsWith("image/png") ? "png" : "jpg" };
  } catch {
    return null;
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ projectId: string; proposalId: string }> }) {
  const ctx = await getContext();
  if (!ctx || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage")) return new Response("Not found", { status: 404 });
  const { projectId, proposalId } = await params;
  if (!z.uuid().safeParse(projectId).success || !z.uuid().safeParse(proposalId).success) return new Response("Not found", { status: 404 });

  const [found, proposal, branding] = await Promise.all([
    getProject(ctx.studio.id, projectId),
    getProposal(ctx.studio.id, projectId, proposalId),
    db.select().from(studioBranding).where(eq(studioBranding.studioId, ctx.studio.id)).limit(1),
  ]);
  if (!found || !proposal) return new Response("Not found", { status: 404 });

  const pdf = await renderProposalPdf({
    content: proposal.content,
    studioName: ctx.studio.name,
    clientName: found.client?.name ?? null,
    siteAddress: found.project.siteAddress,
    dateText: formatTimestamp(proposal.updatedAt),
    primaryColor: branding[0]?.primaryColor ?? "#1a1714",
    accentColor: branding[0]?.accentColor ?? "#c4453f",
    logo: await loadLogo(branding[0]?.logoUrl, request),
  });

  const filename = `${found.project.name.replace(/[^\w ]+/g, "").trim().replace(/\s+/g, "-") || "Proposal"}-Proposal.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store" },
  });
}
