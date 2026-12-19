import { get } from "@vercel/blob";
import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { getTourRoom } from "@/lib/tour/queries";
import { photoTourReady } from "@/lib/tour/ready";

// Serves a photo tour room's 360 degree picture, or with ?which=base the plain view it was made from, to signed-in
// members of the studio that owns it. The address carries the picture's version, so a new picture is never hidden
// behind a cached old one.
export async function GET(request: Request, { params }: { params: Promise<{ tourRoomId: string }> }) {
  const ctx = await getContext();
  const { tourRoomId } = await params;
  if (!ctx || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage") || !z.uuid().safeParse(tourRoomId).success) return new Response("Not found", { status: 404 });
  if (!(await photoTourReady())) return new Response("Not found", { status: 404 });
  const row = await getTourRoom(ctx.studio.id, tourRoomId);
  const base = new URL(request.url).searchParams.get("which") === "base";
  const pathname = base ? row?.basePathname : row?.resultPathname;
  if (!pathname) return new Response("Not found", { status: 404 });
  const file = await get(pathname, { access: "private" }).catch(() => null);
  if (!file || file.statusCode !== 200) return new Response("Not found", { status: 404 });
  return new Response(file.stream, {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=86400, immutable", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
  });
}
