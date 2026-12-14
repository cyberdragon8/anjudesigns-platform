import { get } from "@vercel/blob";
import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { getRender } from "@/lib/renders/generate";

// Serves a render, or the image it started from, to signed-in members of the studio that owns it.
export async function GET(request: Request, { params }: { params: Promise<{ renderId: string }> }) {
  const ctx = await getContext();
  const { renderId } = await params;
  if (!ctx || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage") || !z.uuid().safeParse(renderId).success) return new Response("Not found", { status: 404 });
  const render = await getRender(ctx.studio.id, renderId);
  const base = new URL(request.url).searchParams.get("which") === "base";
  const pathname = base ? render?.basePathname : render?.resultPathname;
  const contentType = base ? render?.baseContentType : render?.resultContentType;
  if (!pathname || !contentType) return new Response("Not found", { status: 404 });
  const file = await get(pathname, { access: "private" }).catch(() => null);
  if (!file || file.statusCode !== 200) return new Response("Not found", { status: 404 });
  return new Response(file.stream, {
    headers: { "Content-Type": contentType, "Cache-Control": "private, max-age=86400, immutable", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
  });
}
