import { get } from "@vercel/blob";
import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { getVisitItem } from "@/lib/site-visits/queries";
import { readPrivateFile } from "@/lib/storage";

const headers = (contentType: string) => ({
  "Content-Type": contentType,
  "Cache-Control": "private, max-age=86400, immutable",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'",
});

// Serves a site visit photo or voice note to signed-in members of the studio that owns it. Files are never public.
// Voice notes answer byte range requests, which Safari needs before it will play audio.
export async function GET(request: Request, { params }: { params: Promise<{ itemId: string }> }) {
  const ctx = await getContext();
  const { itemId } = await params;
  if (!ctx || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage") || !z.uuid().safeParse(itemId).success) return new Response("Not found", { status: 404 });
  const found = await getVisitItem(ctx.studio.id, itemId);
  if (!found?.item.blobPathname || !found.item.contentType) return new Response("Not found", { status: 404 });
  const { blobPathname, contentType } = found.item;

  const range = request.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (found.item.kind === "voice" && range) {
    const bytes = await readPrivateFile(blobPathname).catch(() => null);
    if (!bytes) return new Response("Not found", { status: 404 });
    const size = bytes.byteLength;
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2] || 0));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    return new Response(new Uint8Array(bytes.subarray(start, end + 1)), {
      status: 206,
      headers: { ...headers(contentType), "Accept-Ranges": "bytes", "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }

  const file = await get(blobPathname, { access: "private" }).catch(() => null);
  if (!file || file.statusCode !== 200) return new Response("Not found", { status: 404 });
  return new Response(file.stream, { headers: { ...headers(contentType), ...(found.item.kind === "voice" ? { "Accept-Ranges": "bytes" } : {}) } });
}
