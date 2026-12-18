import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { memberships, studios, users } from "@/lib/db/schema";
import { sendMonthlySummary, type MonthlySummary } from "@/lib/email/monthly-summary";
import { brisbaneDate } from "@/lib/finance/periods";
import { EMAIL_SENT, monthlyEmailChoices, monthsSent, unsubscribeToken } from "@/lib/reports/email-preference";
import { lastMonth, periodQuery } from "@/lib/reports/periods";
import { monthlySummaryLines } from "@/lib/reports/summary";

export const maxDuration = 300;

// Runs on the first of each month. Each studio admin who has not turned it off gets last month's headline figures.
// A person is sent each month once, so running it again the same day sends nothing new.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });

  const now = new Date();
  const month = lastMonth(brisbaneDate(now));
  const origin = process.env.NEXT_PUBLIC_APP_URL || `https://app.${process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "studioanju.com.au"}`;
  const admins = await db
    .select({ studioId: memberships.studioId, studioName: studios.name, userId: users.id, name: users.name, email: users.email })
    .from(memberships)
    .innerJoin(studios, eq(memberships.studioId, studios.id))
    .innerJoin(users, eq(memberships.userId, users.id))
    .where(and(eq(memberships.role, "studio_admin")));

  const byStudio = new Map<string, typeof admins>();
  for (const a of admins) byStudio.set(a.studioId, [...(byStudio.get(a.studioId) ?? []), a]);

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  for (const [studioId, people] of byStudio) {
    try {
      const [choices, already] = await Promise.all([monthlyEmailChoices(studioId, people.map((p) => p.userId)), monthsSent(studioId, month.key)]);
      const due = people.filter((p) => choices.get(p.userId) !== false && !already.has(p.userId));
      skipped += people.length - due.length;
      if (!due.length) continue;
      const { lines, previousLabel, period } = await monthlySummaryLines(studioId, month, now);
      for (const person of due) {
        const summary: MonthlySummary = {
          studioName: people[0].studioName,
          monthLabel: month.label,
          previousLabel,
          lines,
          reportsUrl: `${origin}/reports?${periodQuery({ ...period, key: "custom" })}`,
          unsubscribeUrl: `${origin}/api/reports/unsubscribe?token=${encodeURIComponent(unsubscribeToken(studioId, person.userId))}`,
        };
        try {
          await sendMonthlySummary(person, summary);
          await audit({ studioId, userId: null, action: EMAIL_SENT, targetType: "user", targetId: person.userId, meta: { month: month.key } });
          sent += 1;
        } catch (error) {
          failed += 1;
          console.error("Monthly summary email failed", error);
        }
      }
    } catch (error) {
      failed += people.length;
      console.error("Monthly summary for a studio failed", error);
    }
  }
  return Response.json({ month: month.key, sent, skipped, failed });
}
