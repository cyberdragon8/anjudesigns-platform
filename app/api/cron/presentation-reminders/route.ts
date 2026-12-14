import { and, eq, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { presentationDecisions, presentations, studios } from "@/lib/db/schema";
import { notifyClients } from "@/lib/presentations/notify";

// Runs daily. Sends one reminder for a presentation that was published three or more days ago and has no decisions yet.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });

  const due = await db
    .select({ presentation: presentations, studioName: studios.name })
    .from(presentations)
    .innerJoin(studios, eq(presentations.studioId, studios.id))
    .where(
      and(
        eq(presentations.status, "published"),
        isNull(presentations.reminderSentAt),
        lt(presentations.publishedAt, sql`now() - interval '3 days'`),
        sql`not exists (select 1 from ${presentationDecisions} d where d.presentation_id = ${presentations.id})`,
      ),
    )
    .limit(50);

  const origin = `https://app.${process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "anjustudio.com.au"}`;
  let sent = 0;
  for (const { presentation, studioName } of due) {
    await db.update(presentations).set({ reminderSentAt: new Date() }).where(eq(presentations.id, presentation.id));
    sent += await notifyClients({ studioId: presentation.studioId, studioName, projectId: presentation.projectId, presentationTitle: presentation.title, origin, reminder: true });
  }
  return Response.json({ presentations: due.length, sent });
}
