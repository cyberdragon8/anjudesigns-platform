import { get } from "@vercel/blob";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { projectTasks, taskAttachments } from "@/lib/db/schema";
import { canUseTasks } from "@/lib/tasks/permissions";

// Downloads a file attached to a task, for the studio it belongs to only. Clients never reach it. Always sent
// as a download, never shown in the page, so an uploaded file cannot run anything here.
export async function GET(_request: Request, { params }: { params: Promise<{ attachmentId: string }> }) {
  const ctx = await getContext();
  const { attachmentId } = await params;
  if (!ctx || !canUseTasks({ platformRole: ctx.user.platformRole, role: ctx.role }) || !z.uuid().safeParse(attachmentId).success) return new Response("Not found", { status: 404 });
  const [row] = await db
    .select({ file: taskAttachments })
    .from(taskAttachments)
    .innerJoin(projectTasks, and(eq(taskAttachments.taskId, projectTasks.id), eq(projectTasks.studioId, ctx.studio.id)))
    .where(and(eq(taskAttachments.studioId, ctx.studio.id), eq(taskAttachments.id, attachmentId)))
    .limit(1);
  if (!row || !row.file.blobPathname.startsWith(`studios/${ctx.studio.id}/`)) return new Response("Not found", { status: 404 });
  const blob = await get(row.file.blobPathname, { access: "private" }).catch(() => null);
  if (!blob || blob.statusCode !== 200) return new Response("Not found", { status: 404 });
  const name = row.file.filename.replace(/["\\\r\n]/g, "").slice(0, 150) || "attachment";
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
