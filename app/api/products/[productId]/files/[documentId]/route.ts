import { get } from "@vercel/blob";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { productDocuments } from "@/lib/db/schema";
import { safeFilename } from "@/lib/storage";

// Serves a product's stored specification file to the studio's own team. Always as a download, never shown in the page.
export async function GET(_request: Request, { params }: { params: Promise<{ productId: string; documentId: string }> }) {
  const ctx = await getContext();
  const { productId, documentId } = await params;
  const missing = new Response("Not found", { status: 404 });
  if (!ctx || ctx.role === "client" || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage") || !z.uuid().safeParse(productId).success || !z.uuid().safeParse(documentId).success) return missing;
  const [document] = await db
    .select({ pathname: productDocuments.blobPathname, name: productDocuments.name })
    .from(productDocuments)
    .where(and(eq(productDocuments.studioId, ctx.studio.id), eq(productDocuments.productId, productId), eq(productDocuments.id, documentId)))
    .limit(1);
  if (!document?.pathname) return missing;
  const file = await get(document.pathname, { access: "private" }).catch(() => null);
  if (!file || file.statusCode !== 200) return missing;
  const filename = `${safeFilename(document.name).replace(/\.pdf$/i, "")}.pdf`;
  return new Response(file.stream, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" } });
}
