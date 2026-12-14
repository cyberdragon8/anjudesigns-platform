import { get } from "@vercel/blob";
import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { getPlan } from "@/lib/plans/queries";

// Serves the uploaded plan file to signed-in members of the studio that owns it, for tracing over and reference.
export async function GET(_request: Request, { params }: { params: Promise<{ planId: string }> }) {
  const ctx = await getContext();
  const { planId } = await params;
  if (!ctx || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.manage") || !z.uuid().safeParse(planId).success) return new Response("Not found", { status: 404 });
  const plan = await getPlan(ctx.studio.id, planId);
  if (!plan?.sourcePathname || !plan.sourceContentType) return new Response("Not found", { status: 404 });
  const file = await get(plan.sourcePathname, { access: "private" }).catch(() => null);
  if (!file || file.statusCode !== 200) return new Response("Not found", { status: 404 });
  return new Response(file.stream, {
    headers: {
      "Content-Type": plan.sourceContentType,
      "Content-Disposition": "inline",
      "Cache-Control": "private, max-age=86400, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
