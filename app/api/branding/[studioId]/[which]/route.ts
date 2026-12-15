import { get } from "@vercel/blob";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { studioBranding } from "@/lib/db/schema";

// A studio's logo is public by nature: it appears on client presentations, emails and PDFs.
// So this route needs no sign in, and serves only the two logo files.
export async function GET(_request: Request, { params }: { params: Promise<{ studioId: string; which: string }> }) {
  const { studioId, which } = await params;
  if (!z.uuid().safeParse(studioId).success || (which !== "light" && which !== "dark")) return new Response("Not found", { status: 404 });
  const [branding] = await db.select().from(studioBranding).where(eq(studioBranding.studioId, studioId)).limit(1);
  const pathname = which === "dark" ? branding?.logoOnDarkPath : branding?.logoPath;
  if (!pathname) return new Response("Not found", { status: 404 });
  const file = await get(pathname, { access: "private" }).catch(() => null);
  if (!file || file.statusCode !== 200) return new Response("Not found", { status: 404 });
  const type = pathname.endsWith(".png") ? "image/png" : pathname.endsWith(".webp") ? "image/webp" : "image/jpeg";
  return new Response(file.stream, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" } });
}
