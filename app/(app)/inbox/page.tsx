import { Inbox } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { InboxItemLink } from "@/components/inbox/inbox-item";
import { MarkSeenButton } from "@/components/inbox/mark-seen-button";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState, Panel } from "@/components/ui/panel";
import { requirePermission } from "@/lib/auth/session";
import { inboxFeed } from "@/lib/inbox/feed";
import { filterItems, groupByWhen, inboxFilters, isFilterKey, isUnread, whenLabel } from "@/lib/inbox/group";
import { cn } from "@/lib/utils";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Inbox" };

const chip = "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors pointer-coarse:h-11";

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const ctx = await requirePermission("projects.manage");
  const [feed, { type }] = await Promise.all([inboxFeed(ctx, { limit: 200 }), searchParams]);
  const active = isFilterKey(type) ? type : null;
  const shown = filterItems(feed.items, active);
  const now = new Date();
  const groups = groupByWhen(shown, now);
  const filters = inboxFilters.map((f) => ({ ...f, count: filterItems(feed.items, f.key).length })).filter((f) => f.count > 0 || f.key === active);

  return (
    <>
      <PageHeader title="Inbox" intro="Everything across your projects that is waiting on you, newest first." route="/inbox">
        <MarkSeenButton disabled={feed.unreadCount === 0} />
      </PageHeader>

      <p className="rise -mt-6 mb-8 text-[15px] text-muted-foreground" aria-live="polite">
        {feed.unreadCount > 0 ? `${feed.unreadCount} new since you last marked the inbox as seen.` : "Nothing new since you last marked the inbox as seen."}
      </p>

      {feed.items.length ? (
        <nav aria-label="Filter by type" className="rise mb-8 flex flex-wrap gap-2">
          <Link href="/inbox" aria-current={active ? undefined : "page"} className={cn(chip, active ? "bg-card text-foreground/80 ring-1 ring-foreground/12 hover:ring-foreground/30" : "bg-foreground text-background")}>
            All <span className={active ? "text-muted-foreground" : "text-background/70"}>{feed.items.length}</span>
          </Link>
          {filters.map((f) => {
            const on = f.key === active;
            return (
              <Link key={f.key} href={`/inbox?type=${f.key}`} aria-current={on ? "page" : undefined} className={cn(chip, on ? "bg-foreground text-background" : "bg-card text-foreground/80 ring-1 ring-foreground/12 hover:ring-foreground/30")}>
                {f.label} <span className={on ? "text-background/70" : "text-muted-foreground"}>{f.count}</span>
              </Link>
            );
          })}
        </nav>
      ) : null}

      {groups.length ? (
        <div className="grid gap-8">
          {groups.map((group, i) => (
            <Panel key={group.label} title={group.label} flush className="rise" as="section">
              <ul aria-label={group.label} className="divide-y divide-border/70" style={{ animationDelay: `${i * 60}ms` }}>
                {group.items.map((item) => (
                  <li key={item.id}>
                    <InboxItemLink item={item} when={whenLabel(item.at, now)} unread={isUnread(item, feed.seenAt)} />
                  </li>
                ))}
              </ul>
            </Panel>
          ))}
        </div>
      ) : (
        <EmptyState icon={Inbox} title={active ? "Nothing of This Type" : "All Caught Up"} className="rise">
          {active ? (
            <>
              Nothing of this type needs you right now.{" "}
              <Link href="/inbox" className="underline underline-offset-4">
                Show everything
              </Link>
              .
            </>
          ) : (
            "Client comments and decisions, supplier replies, finished renders and schemes, and overdue invoices show here as they happen."
          )}
        </EmptyState>
      )}
    </>
  );
}
