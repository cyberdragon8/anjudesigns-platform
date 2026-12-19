import Link from "next/link";
import { Panel } from "@/components/ui/panel";
import { dayLabel, entryTypeLabels, windowText } from "@/lib/deliveries/calendar";
import { calendarData, rollUpLines } from "@/lib/deliveries/queries";
import { rollUpText } from "@/lib/deliveries/receiving";
import { todayInBrisbane } from "@/lib/xero/drafts";

const linkClass = "inline-flex min-h-11 items-center text-sm font-medium underline decoration-foreground/25 underline-offset-4 transition-colors hover:decoration-foreground pointer-fine:min-h-0";

/** A short line on the project overview: how much has arrived, what is next on the calendar and what is late. Nothing shows until something is on order or booked. */
export async function DeliverySummary({ studioId, projectId }: { studioId: string; projectId: string }) {
  const today = todayInBrisbane();
  // A problem reading deliveries never stops the overview from showing.
  const data = await calendarData(studioId, today, projectId).catch((error) => {
    console.error("Delivery summary failed", error);
    return null;
  });
  if (!data) return null;
  const roll = rollUpLines(data.lines);
  const next = data.entries.find((e) => e.date >= today && e.status !== "cancelled" && e.status !== "done");
  const late = data.lines.filter((l) => l.late).length;
  if (!roll.total && !next) return null;
  return (
    <Panel
      className="rise mt-5"
      title="Deliveries"
      action={
        <>
          <Link href={`/projects/${projectId}/receiving`} className={linkClass}>
            Receiving
          </Link>
          <Link href={`/projects/${projectId}/calendar`} className={linkClass}>
            Calendar
          </Link>
        </>
      }
    >
      <p className="text-[15px] font-medium">{rollUpText(roll)}</p>
      <p className="mt-0.5 text-muted-foreground">
        {[
          next ? `Next: ${entryTypeLabels[next.type]}, ${next.title}, ${dayLabel(next.date)}${next.startTime ? `, ${windowText(next.startTime, next.endTime).toLowerCase()}` : ""}` : "Nothing booked on the calendar yet",
          late ? (late === 1 ? "1 item is running late" : `${late} items are running late`) : null,
          roll.held ? (roll.held === 1 ? "1 item is held by a claim" : `${roll.held} items are held by claims`) : null,
        ]
          .filter(Boolean)
          .join(". ")}
        .
      </p>
    </Panel>
  );
}
