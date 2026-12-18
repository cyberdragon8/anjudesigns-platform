import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { agreementPdf } from "@/lib/proposals/pdf";
import { getAgreement } from "@/lib/proposals/queries";

// The agreement as a PDF for the studio: the draft as it stands, or the signed copy with its certificate.
export async function GET(request: Request, { params }: { params: Promise<{ agreementId: string }> }) {
  const ctx = await getContext();
  if (!ctx || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage")) return new Response("Not found", { status: 404 });
  const { agreementId } = await params;
  if (!z.uuid().safeParse(agreementId).success) return new Response("Not found", { status: 404 });
  const agreement = await getAgreement(ctx.studio.id, agreementId);
  if (!agreement) return new Response("Not found", { status: 404 });
  const { pdf, filename } = await agreementPdf(ctx.studio.id, agreement, new URL(request.url).origin);
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store" },
  });
}
