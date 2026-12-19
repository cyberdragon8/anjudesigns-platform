import { AlarmClock, CalendarCheck2, CheckCheck, Clock, PackageCheck, ShoppingCart, Truck, UserRoundCheck } from "lucide-react";
import type { ReactNode } from "react";
import { inboxIcons } from "@/components/inbox/inbox-item";
import type { TodayGroupKey, TodayGroups } from "@/lib/dashboard/sections";
import { todayOrder } from "@/lib/dashboard/sections";
import { foldRepeats, isUnread, whenLabel } from "@/lib/inbox/group";
import type { AttentionItem } from "@/lib/tasks/attention-items";
import { DashCard, DashRow, QuietLink } from "./parts";

// Today: one column of what needs doing now, most pressing first. Each list shows its top items and links to
// the full place. When every list is clear, one calm line says so.

const TOP = 5;

const attentionIcons: Record<string, typeof Clock> = { overdue: AlarmClock, today: CalendarCheck2, at_risk: Truck, order_by: ShoppingCart, approval: UserRoundCheck, supplier: PackageCheck };
// Short words before each item, so the kind reads without colour.
const attentionFlags: Record<string, string> = { overdue: "Overdue", today: "Due Today", at_risk: "At Risk", order_by: "Order By", approval: "Client", supplier: "Supplier" };

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/** The line under a list's title: how many of each kind, in words. */
function attentionNote(items: AttentionItem[]) {
  const counts = new Map<string, number>();
  for (const i of items) counts.set(i.kind, (counts.get(i.kind) ?? 0) + 1);
  return [...counts].map(([kind, n]) => `${n} ${(attentionFlags[kind] ?? kind).toLowerCase()}`).join(", ");
}

function AttentionCard({ title, items, href, linkLabel, guide }: { title: string; items: AttentionItem[]; href: string; linkLabel: string; guide?: string }) {
  return (
    <DashCard title={title} note={attentionNote(items)} action={<QuietLink href={href}>{linkLabel}</QuietLink>} guide={guide}>
      <ul aria-label={title} className="divide-y divide-border/60">
        {items.slice(0, TOP).map((item) => (
          <DashRow key={item.id} href={item.href} icon={attentionIcons[item.kind] ?? Clock} title={item.title} flag={attentionFlags[item.kind]} detail={item.detail} meta={item.projectName} />
        ))}
      </ul>
      {items.length > TOP ? <p className="border-t border-border/60 px-5 py-3 text-sm text-muted-foreground sm:px-6">And {items.length - TOP} more.</p> : null}
    </DashCard>
  );
}

export function TodaySection({ groups, seenAt, now, setup }: { groups: TodayGroups; seenAt: string | null; now: Date; setup?: ReactNode }) {
  const order = todayOrder(groups);
  const unread = groups.needsYou.filter((item) => isUnread(item, seenAt)).length;
  const cards: Record<TodayGroupKey, ReactNode> = {
    needsYou: (
      <DashCard key="needsYou" title="Needs You" note={unread > 0 ? `${unread} new` : null} action={<QuietLink href="/inbox">Open Inbox</QuietLink>} guide="dashboard.attention">
        <ul aria-label="Needs you" className="divide-y divide-border/60">
          {foldRepeats(groups.needsYou)
            .slice(0, TOP)
            .map(({ item, count }) => (
              <DashRow
                key={item.id}
                href={item.href}
                icon={inboxIcons[item.kind]}
                title={count > 1 ? `${item.title} (${count})` : item.title}
                flag={isUnread(item, seenAt) ? "New" : null}
                detail={item.detail}
                meta={`${item.projectName}, ${whenLabel(item.at, now)}`}
              />
            ))}
        </ul>
        {groups.needsYou.length > TOP ? <p className="border-t border-border/60 px-5 py-3 text-sm text-muted-foreground sm:px-6">{plural(groups.needsYou.length, "item")} in all. Open Inbox for the rest.</p> : null}
      </DashCard>
    ),
    due: <AttentionCard key="due" title="Overdue and Due Today" items={groups.due} href="/tasks" linkLabel="Open Tasks" />,
    planning: <AttentionCard key="planning" title="Order By and At Risk" items={groups.planning} href="/tasks" linkLabel="Open Tasks" />,
    waiting: <AttentionCard key="waiting" title="Waiting on Others" items={groups.waiting} href="/tasks" linkLabel="Open Tasks" />,
  };

  return (
    <div data-guide="dashboard.today" className="grid gap-5">
      {order.length ? (
        order.map((key) => cards[key])
      ) : (
        <section aria-label="You are up to date" data-guide="dashboard.attention" className="flex items-center gap-4 rounded-2xl bg-card px-6 py-7 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
          <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <CheckCheck className="size-5" strokeWidth={1.6} />
          </span>
          <div>
            <h2 className="font-heading text-[1.4rem] leading-tight">You Are Up to Date</h2>
            <p className="mt-1 text-sm text-muted-foreground">Nothing needs you right now: no new replies, nothing overdue or due today, and nothing to order. This checks again each time the page opens.</p>
          </div>
        </section>
      )}
      {setup}
    </div>
  );
}
