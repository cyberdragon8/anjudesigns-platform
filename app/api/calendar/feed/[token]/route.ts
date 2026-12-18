import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { studios } from "@/lib/db/schema";
import { entryTypeLabels } from "@/lib/deliveries/calendar";
import { icsCalendar } from "@/lib/deliveries/ics";
import { calendarData, feedOwner } from "@/lib/deliveries/queries";
import { addDays, todayInBrisbane } from "@/lib/xero/drafts";
import { eq } from "drizzle-orm";

// The studio calendar as a feed that Google Calendar, Outlook and Apple Calendar can subscribe to. There is no
// sign in here: the long random address is the key, it belongs to one person, and it stops working when they
// replace it or leave the studio. The feed carries dates, titles and addresses only, never a price.
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/i, "");
  const owner = /^[0-9a-f]{48}$/.test(token) ? await feedOwner(token) : null;
  if (!owner || !can({ role: owner.role }, "projects.manage")) return new Response("Not found", { status: 404 });
  const today = todayInBrisbane();
  const [data, [studio]] = await Promise.all([calendarData(owner.studioId, today, undefined, { tasks: true }), db.select({ name: studios.name }).from(studios).where(eq(studios.id, owner.studioId)).limit(1)]);
  // Three months back is enough history for a calendar app. Everything ahead is included.
  const from = addDays(today, -92);
  const body = icsCalendar(
    data.entries
      .filter((e) => e.date >= from)
      .map((e) => ({
        uid: `${e.key.replace(/[^a-zA-Z0-9:-]/g, "-")}@studioanju.com.au`,
        date: e.date,
        startTime: e.startTime,
        endTime: e.endTime,
        summary: `${e.late ? "Late: " : ""}${e.title} (${e.projectName})`,
        description: [entryTypeLabels[e.type], e.detail].filter(Boolean).join(". "),
        location: e.location,
        status: e.status ?? "confirmed",
      })),
    { name: `${studio?.name ?? "Studio"} Deliveries` },
  );
  return new Response(body, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="studio-calendar.ics"', "Cache-Control": "private, max-age=300", "X-Robots-Tag": "noindex" } });
}
