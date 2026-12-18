import Link from "next/link";
import { activityTime, groupByDay, type ActivityItem } from "@/lib/projects/activity-text";

// A project's activity, newest first, under a heading for each day.
export function ActivityTimeline({ items }: { items: ActivityItem[] }) {
  if (!items.length) return <p className="text-muted-foreground">Nothing has happened on this project yet.</p>;
  return (
    <div className="grid gap-8">
      {groupByDay(items).map((day) => (
        <section key={day.key} aria-label={day.title}>
          <h3 className="eyebrow mb-3 font-sans">{day.title}</h3>
          <ol className="grid border-l border-border/80">
            {day.items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 pl-5">
                <span className="min-w-0 max-w-2xl leading-relaxed">{item.text}</span>
                <span className="flex items-baseline gap-4 text-sm text-muted-foreground">
                  <time dateTime={item.at.toISOString()}>{activityTime.format(item.at)}</time>
                  {item.href && item.linkLabel ? (
                    <Link href={item.href} className="inline-flex min-h-11 items-center text-foreground underline underline-offset-4 pointer-fine:min-h-0">
                      {item.linkLabel}
                    </Link>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
