import { get } from "@vercel/blob";
import { z } from "zod";
import { getViewer } from "@/lib/presentations/access";
import { imageBelongs } from "@/lib/presentations/content";

// Serves an image to someone allowed to see the presentation, and only if that image is part of it.
export async function GET(request: Request, { params }: { params: Promise<{ presentationId: string }> }) {
  const { presentationId } = await params;
  const query = new URL(request.url).searchParams;
  const kind = query.get("render") ? "render" : query.get("before") ? "before" : query.get("product") ? "product" : query.get("panorama") ? "panorama" : "inspiration";
  const id = query.get("render") ?? query.get("before") ?? query.get("product") ?? query.get("panorama") ?? query.get("image") ?? "";
  if (!z.uuid().safeParse(id).success) return new Response("Not found", { status: 404 });

  const access = await getViewer(presentationId);
  if (!access) return new Response("Not found", { status: 404 });
  const file = await imageBelongs(access.presentation.studioId, access.presentation.projectId, access.presentation.id, kind, id);
  if (!file) return new Response("Not found", { status: 404 });
  const stored = await get(file.pathname, { access: "private" }).catch(() => null);
  if (!stored || stored.statusCode !== 200) return new Response("Not found", { status: 404 });
  return new Response(stored.stream, {
    headers: { "Content-Type": file.contentType, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
  });
}
