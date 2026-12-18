import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { sniffImage } from "@/lib/inspiration/image-type";
import { getAccessPoint } from "@/lib/sourcing/queries";
import { projectPrefix, readPrivateFile } from "@/lib/storage";

// Serves a photo of a door, hallway, stair or lift to signed-in members of the studio that owns it. Never public.
export async function GET(_request: Request, { params }: { params: Promise<{ accessId: string; index: string }> }) {
  const ctx = await getContext();
  const { accessId, index } = await params;
  const notFound = () => new Response("Not found", { status: 404 });
  if (!ctx || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage") || !z.uuid().safeParse(accessId).success || !/^\d$/.test(index)) return notFound();
  const row = await getAccessPoint(ctx.studio.id, accessId);
  const pathname = row?.photos[Number(index)];
  // The stored path must sit inside this studio's own project folder.
  if (!row || !pathname || !pathname.startsWith(projectPrefix(ctx.studio.id, row.projectId))) return notFound();
  const head = await readPrivateFile(pathname).catch(() => null);
  const type = head ? sniffImage(head) : null;
  if (!head || !type) return notFound();
  return new Response(new Uint8Array(head), {
    headers: { "Content-Type": type.contentType, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
  });
}
