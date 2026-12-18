import { eq } from "drizzle-orm";
import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { studioBranding } from "@/lib/db/schema";
import { renderProposalPdf } from "@/lib/documents/proposal-pdf";
import { formatTimestamp } from "@/lib/format";
import { getProject, getProposal } from "@/lib/projects/queries";
import { AGREEMENT_TEXT, describeDevice, formatSignedAt, maskIp } from "@/lib/signatures/document";
import { latestSigned } from "@/lib/signatures/queries";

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

  const [found, proposal, branding, signed] = await Promise.all([
    getProject(ctx.studio.id, projectId),
    getProposal(ctx.studio.id, projectId, proposalId),
    db.select().from(studioBranding).where(eq(studioBranding.studioId, ctx.studio.id)).limit(1),
    latestSigned(ctx.studio.id, "proposal", proposalId),
  ]);
  if (!found || !proposal) return new Response("Not found", { status: 404 });
  // A signed proposal is printed exactly as it was signed, with the certificate as its last page.
  const signedCopy = signed?.request.snapshot.kind === "proposal" ? signed.request.snapshot : null;

  const pdf = await renderProposalPdf({
    content: signedCopy ? { title: signedCopy.title, sections: signedCopy.sections } : proposal.content,
    studioName: ctx.studio.name,
    clientName: found.client?.name ?? null,
    siteAddress: found.project.siteAddress,
    dateText: formatTimestamp(proposal.updatedAt),
    primaryColor: branding[0]?.primaryColor ?? "#1a1714",
    accentColor: branding[0]?.accentColor ?? "#c4453f",
    logo: await loadLogo(branding[0]?.logoUrl, request),
    certificate: signed
      ? {
          signerName: signed.signature.signerName,
          signerEmail: signed.signature.signerEmail,
          typedName: signed.signature.typedName,
          signedAtText: formatSignedAt(signed.signature.signedAt),
          ipText: maskIp(signed.signature.ipAddress),
          deviceText: describeDevice(signed.signature.userAgent),
          documentHash: signed.request.documentHash,
          agreedText: signed.signature.agreedText || AGREEMENT_TEXT,
          drawnSignature: signed.signature.drawnSignature,
        }
      : null,
  });

  const filename = `${found.project.name.replace(/[^\w ]+/g, "").trim().replace(/\s+/g, "-") || "Proposal"}-Proposal${signed ? "-Signed" : ""}.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store" },
  });
}
