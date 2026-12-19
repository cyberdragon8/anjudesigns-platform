import { jobs } from "@/lib/jobs/start";
import { previousWeekStart } from "@/lib/weekly/week";

// Runs at 7am on Monday in Brisbane. Starts the job that writes a summary of the week just finished for every
// active project, then emails each designer and studio admin theirs. The work itself is a durable workflow,
// so this returns straight away however many projects there are.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  const weekStart = previousWeekStart(new Date());
  await jobs.weeklySummaries(weekStart);
  return Response.json({ started: true, weekStart });
}
