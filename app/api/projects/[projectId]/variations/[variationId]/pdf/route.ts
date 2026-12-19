import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { fileSlug, loadBranding } from "@/lib/documents/pdf-kit";
import { formatTimestamp } from "@/lib/format";
import { getProject } from "@/lib/projects/queries";
import { AGREEMENT_TEXT, describeDevice, formatSignedAt, maskIp } from "@/lib/signatures/document";
import { latestSigned } from "@/lib/signatures/queries";
import { buildVariationDocument, getVariation } from "@/lib/variations/queries";
import { asStatus, statusLabels } from "@/lib/variations/totals";
import { renderVariationPdf } from "@/lib/variations/variation-pdf";

// The variation as a PDF for the studio to keep or send. It holds only what the client is shown.
export async function GET(request: Request, { params }: { params: Promise<{ projectId: string; variationId: string }> }) {
  const ctx = await getContext();
  if (!ctx || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage")) return new Response("Not found", { status: 404 });
  const { projectId, variationId } = await params;
  if (!z.uuid().safeParse(projectId).success || !z.uuid().safeParse(variationId).success) return new Response("Not found", { status: 404 });

  const [found, variation, built, signed, branding] = await Promise.all([
    getProject(ctx.studio.id, projectId),
    getVariation(ctx.studio.id, projectId, variationId),
    buildVariationDocument(ctx.studio.id, projectId, variationId),
    latestSigned(ctx.studio.id, "variation", variationId),
    loadBranding(ctx.studio.id, request.url),
  ]);
  if (!found || !variation || !built) return new Response("Not found", { status: 404 });
  // A signed variation is printed exactly as it was signed, with the certificate as its last page.
  const signedCopy = signed?.request.snapshot.kind === "variation" ? signed.request.snapshot : null;
  const status = asStatus(variation.variation.status);

  const pdf = await renderVariationPdf({
    document: signedCopy ?? built.document,
    studioName: ctx.studio.name,
    projectName: found.project.name,
    clientName: found.client?.name ?? null,
    dateText: formatTimestamp(variation.variation.decidedAt ?? variation.variation.sentAt ?? variation.variation.updatedAt),
    statusText: statusLabels[status],
    branding,
    certificate:
      signed && signedCopy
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

  const filename = `${fileSlug(found.project.name, "Project")}-Variation-${variation.variation.number}${signedCopy ? "-Signed" : ""}.pdf`;
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store" } });
}
