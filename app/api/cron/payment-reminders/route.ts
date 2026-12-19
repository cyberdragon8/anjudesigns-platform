import { brisbaneToday } from "@/lib/finance/cashflow";
import { runReminders, studiosWithReminders } from "@/lib/finance/reminder-queries";

// Runs daily at 9am Brisbane time. For every studio with payment reminders switched on, sends the reminders due
// today. Each reminder is claimed under a key that can exist only once, so running this again sends nothing twice.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });

  const today = brisbaneToday();
  const studios = await studiosWithReminders();
  let sent = 0;
  let failed = 0;
  // Held back because the client unsubscribed or their address is flagged. Not a fault, and not tried again.
  let skipped = 0;
  for (const studio of studios) {
    try {
      const result = await runReminders(studio, { today });
      sent += result.sent;
      failed += result.failed;
      skipped += result.skipped;
    } catch (error) {
      failed++;
      console.error("Payment reminders failed for a studio", studio.id, error instanceof Error ? error.message : error);
    }
  }
  return Response.json({ studios: studios.length, sent, failed, skipped, day: today });
}
