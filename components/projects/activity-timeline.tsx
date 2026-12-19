import Link from "next/link";
import { activityTime, groupByDay, type ActivityItem } from "@/lib/projects/activity-text";

// A project's activity, newest first, under a heading for each day.
export function ActivityTimeline({ items }: { items: ActivityItem[] }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">Nothing has happened on this project yet.</p>;
  return (
    <div className="grid gap-5">
      {groupByDay(items).map((day) => (
        <section key={day.key} aria-label={day.title}>
          <h3 className="eyebrow mb-1 font-sans">{day.title}</h3>
          <ol className="divide-y divide-border/60">
            {day.items.map((item) => (
              <li key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 py-1.5 text-sm sm:grid-cols-[4.75rem_minmax(0,1fr)_auto]">
                <time dateTime={item.at.toISOString()} className="text-[13px] text-muted-foreground tabular-nums max-sm:order-2 max-sm:col-span-2">
                  {activityTime.format(item.at)}
                </time>
                <span className="min-w-0 leading-relaxed max-sm:order-1">{item.text}</span>
                {item.href && item.linkLabel ? (
                  <Link href={item.href} className="inline-flex min-h-11 items-center text-[13px] font-medium underline decoration-foreground/25 underline-offset-4 hover:decoration-foreground max-sm:order-1 pointer-fine:min-h-0">
                    {item.linkLabel}
                  </Link>
                ) : (
                  <span aria-hidden className="max-sm:order-1" />
                )}
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
