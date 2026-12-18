import { headers } from "next/headers";
import { agreementPdf } from "@/lib/proposals/pdf";
import { getAgreement } from "@/lib/proposals/queries";
import { allowRequest } from "@/lib/security/rate-limit";
import { firstIp } from "@/lib/signatures/document";
import { accessByToken } from "@/lib/signatures/queries";

// The signer's own copy of a signed agreement, from the same private link they signed with.
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const h = await headers();
  if (!(await allowRequest(`sign-pdf:${firstIp(h.get("x-forwarded-for"), h.get("x-real-ip"))}`, 30, 10 * 60))) return new Response("Too many requests", { status: 429 });
  const { token } = await params;
  const access = await accessByToken(token);
  if (!access || access.request.kind !== "agreement" || access.request.status !== "signed") return new Response("Not found", { status: 404 });
  const agreement = await getAgreement(access.request.studioId, access.request.targetId);
  if (!agreement) return new Response("Not found", { status: 404 });
  const { pdf, filename } = await agreementPdf(access.request.studioId, agreement, new URL(request.url).origin);
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
}
