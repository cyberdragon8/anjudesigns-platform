import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { getAudioPart } from "@/lib/meetings/queries";
import { readPrivateFile } from "@/lib/storage";

const headers = (contentType: string) => ({
  "Content-Type": contentType,
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'",
  "Accept-Ranges": "bytes",
});

// Plays one part of a meeting recording to signed-in members of the studio that owns it. Recordings are never
// public and are not cached, so a deleted recording stops playing straight away. Byte range requests are
// answered, which Safari needs before it will play audio.
export async function GET(request: Request, { params }: { params: Promise<{ partId: string }> }) {
  const ctx = await getContext();
  const { partId } = await params;
  if (!ctx || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage") || !z.uuid().safeParse(partId).success) return new Response("Not found", { status: 404 });
  const found = await getAudioPart(ctx.studio.id, partId);
  if (!found) return new Response("Not found", { status: 404 });
  const bytes = await readPrivateFile(found.part.blobPathname).catch(() => null);
  if (!bytes) return new Response("Not found", { status: 404 });
  const size = bytes.byteLength;

  const range = request.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (range) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2] || 0));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    return new Response(new Uint8Array(bytes.subarray(start, end + 1)), {
      status: 206,
      headers: { ...headers(found.part.contentType), "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }
  return new Response(new Uint8Array(bytes), { headers: { ...headers(found.part.contentType), "Content-Length": String(size) } });
}
