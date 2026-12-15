import { get } from "@vercel/blob";
import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { getInspirationItem } from "@/lib/inspiration/queries";

// Serves a stored image to signed-in members of the studio that owns it. Files are never public.
export async function GET(_request: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const ctx = await getContext();
  const { itemId } = await params;
  if (!ctx || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage") || !z.uuid().safeParse(itemId).success) return new Response("Not found", { status: 404 });
  const item = await getInspirationItem(ctx.studio.id, itemId);
  if (!item) return new Response("Not found", { status: 404 });

  const file = await get(item.blobPathname, { access: "private" }).catch(() => null);
  if (!file || file.statusCode !== 200) return new Response("Not found", { status: 404 });
  return new Response(file.stream, {
    headers: {
      "Content-Type": item.contentType,
      "Cache-Control": "private, max-age=86400, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
