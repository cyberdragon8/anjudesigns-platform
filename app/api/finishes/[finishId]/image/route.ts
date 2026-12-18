import { get } from "@vercel/blob";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { finishes } from "@/lib/db/schema";

// Serves a finish's uploaded picture to the studio's own team.
export async function GET(_request: Request, { params }: { params: Promise<{ finishId: string }> }) {
  const ctx = await getContext();
  const { finishId } = await params;
  if (!ctx || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage") || !z.uuid().safeParse(finishId).success) return new Response("Not found", { status: 404 });
  const [finish] = await db.select({ pathname: finishes.imagePathname, type: finishes.imageContentType }).from(finishes).where(and(eq(finishes.studioId, ctx.studio.id), eq(finishes.id, finishId))).limit(1);
  if (!finish?.pathname || !finish.type) return new Response("Not found", { status: 404 });
  const file = await get(finish.pathname, { access: "private" }).catch(() => null);
  if (!file || file.statusCode !== 200) return new Response("Not found", { status: 404 });
  return new Response(file.stream, { headers: { "Content-Type": finish.type, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" } });
}
