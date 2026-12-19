import { get } from "@vercel/blob";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { productImages } from "@/lib/db/schema";

// Serves one of a product's extra pictures, from our stored copy, to the studio's own team.
export async function GET(_request: Request, { params }: { params: Promise<{ productId: string; imageId: string }> }) {
  const ctx = await getContext();
  const { productId, imageId } = await params;
  const missing = new Response("Not found", { status: 404 });
  if (!ctx || ctx.role === "client" || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage") || !z.uuid().safeParse(productId).success || !z.uuid().safeParse(imageId).success) return missing;
  const [image] = await db
    .select({ pathname: productImages.blobPathname, type: productImages.contentType })
    .from(productImages)
    .where(and(eq(productImages.studioId, ctx.studio.id), eq(productImages.productId, productId), eq(productImages.id, imageId)))
    .limit(1);
  if (!image) return missing;
  const file = await get(image.pathname, { access: "private" }).catch(() => null);
  if (!file || file.statusCode !== 200) return missing;
  return new Response(file.stream, { headers: { "Content-Type": image.type, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" } });
}
