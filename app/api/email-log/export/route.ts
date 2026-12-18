import { and, eq } from "drizzle-orm";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { projects } from "@/lib/db/schema";
import { listEmailLog } from "@/lib/email/log";
import { logCsv } from "@/lib/email/log-view";

// Download CSV for the Email Log, with the filters in the address. The whole studio's log is for people who can
// manage the studio. One project's log is for anyone who runs projects. Anyone else gets a plain not found.
export async function GET(request: Request) {
  const ctx = await getContext();
  const actor = ctx ? { platformRole: ctx.user.platformRole, role: ctx.role } : null;
  if (!ctx || !actor) return new Response("Not found", { status: 404 });
  const q = new URL(request.url).searchParams;
  const get = (name: string) => q.get(name) ?? undefined;
  const projectId = get("project");

  if (projectId) {
    const known = /^[0-9a-f-]{36}$/i.test(projectId) ? await db.select({ id: projects.id }).from(projects).where(and(eq(projects.studioId, ctx.studio.id), eq(projects.id, projectId))).limit(1) : [];
    if (!can(actor, "projects.manage") || !known.length) return new Response("Not found", { status: 404 });
  } else if (!can(actor, "studio.manage_branding")) {
    return new Response("Not found", { status: 404 });
  }

  const { rows } = await listEmailLog(ctx.studio.id, { q: get("q"), kind: get("kind"), status: get("status"), projectId, from: get("from"), to: get("to"), channel: get("channel") }, { limit: 5000, offset: 0 });
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "email_log.exported", targetType: projectId ? "project" : "studio", targetId: projectId ?? ctx.studio.id, meta: { rows: rows.length } });
  return new Response(logCsv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="email-log-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "private, no-store" },
  });
}
