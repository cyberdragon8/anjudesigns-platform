import { get } from "@vercel/blob";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { products } from "@/lib/db/schema";

// Serves our stored copy of a product image to the studio's own team.
export async function GET(_request: Request, { params }: { params: Promise<{ productId: string }> }) {
  const ctx = await getContext();
  const { productId } = await params;
  if (!ctx || ctx.role === "client" || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage") || !z.uuid().safeParse(productId).success) return new Response("Not found", { status: 404 });
  const [product] = await db.select({ pathname: products.imageBlobPathname, type: products.imageContentType }).from(products).where(and(eq(products.studioId, ctx.studio.id), eq(products.id, productId))).limit(1);
  if (!product?.pathname || !product.type) return new Response("Not found", { status: 404 });
  const file = await get(product.pathname, { access: "private" }).catch(() => null);
  if (!file || file.statusCode !== 200) return new Response("Not found", { status: 404 });
  return new Response(file.stream, { headers: { "Content-Type": product.type, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" } });
}
