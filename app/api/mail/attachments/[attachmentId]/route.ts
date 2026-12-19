import { get } from "@vercel/blob";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { mailAttachments } from "@/lib/db/schema";

// Downloads a file sent or received by email, for the studio it belongs to only. Always as a download, never
// shown in the page, so a file someone emailed in cannot run anything here.
export async function GET(_request: Request, { params }: { params: Promise<{ attachmentId: string }> }) {
  const ctx = await getContext();
  const { attachmentId } = await params;
  if (!ctx || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage") || !z.uuid().safeParse(attachmentId).success) return new Response("Not found", { status: 404 });
  const [file] = await db.select().from(mailAttachments).where(and(eq(mailAttachments.studioId, ctx.studio.id), eq(mailAttachments.id, attachmentId))).limit(1);
  if (!file?.blobPath || !file.blobPath.startsWith(`studios/${ctx.studio.id}/`)) return new Response("Not found", { status: 404 });
  const blob = await get(file.blobPath, { access: "private" }).catch(() => null);
  if (!blob || blob.statusCode !== 200) return new Response("Not found", { status: 404 });
  const name = file.filename.replace(/["\\\r\n]/g, "").slice(0, 150) || "attachment";
  return new Response(blob.stream, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
