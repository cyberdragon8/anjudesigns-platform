import { BellRing } from "lucide-react";
import Link from "next/link";
import { Panel, Pill } from "@/components/ui/panel";
import { getContext, type StudioContext } from "@/lib/auth/session";
import { needsAttention, type AttentionOptions } from "@/lib/tasks/attention";
import { attentionCounts, attentionKinds, attentionLabels, type AttentionItem, type AttentionKind } from "@/lib/tasks/attention-items";
import { canUseTasks } from "@/lib/tasks/permissions";

const tones: Record<AttentionKind, "warn" | "ochre" | "plum" | "clay"> = { overdue: "warn", today: "ochre", approval: "plum", supplier: "clay" };

/** The list itself, for a page that has already read the items. */
export function NeedsAttentionList({ items, max = 12, className }: { items: AttentionItem[]; max?: number; className?: string }) {
  const counts = attentionCounts(items);
  const summary = attentionKinds.filter((k) => counts[k]).map((k) => `${counts[k]} ${attentionLabels[k].toLowerCase()}`);
  return (
    <Panel
      className={className}
      title="Needs Attention"
      description={items.length ? `Today: ${summary.join(", ")}.` : "Nothing is overdue, due today or waiting too long. Checked each time this page opens."}
      action={
        <Link href="/tasks" className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 pointer-fine:min-h-0">
          Open Tasks
        </Link>
      }
      flush={items.length > 0}
    >
      {items.length ? (
        <>
          <ul aria-label="Needs attention" className="divide-y divide-border/70">
            {items.slice(0, max).map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-6 py-3 sm:px-8">
                <Pill tone={tones[item.kind]}>{attentionLabels[item.kind]}</Pill>
                <span className="min-w-0 flex-1 basis-56">
                  <Link href={item.href} className="inline-flex min-h-11 items-center font-medium break-words underline-offset-4 hover:underline pointer-fine:min-h-0">
                    {item.title}
                  </Link>
                  <span className="block text-sm text-muted-foreground">
                    {item.projectName}. {item.detail}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {items.length > max ? <p className="border-t border-border/70 px-6 py-3 text-sm text-muted-foreground sm:px-8">And {items.length - max} more. Deal with these first.</p> : null}
        </>
      ) : (
        <p className="flex items-center gap-3 text-muted-foreground">
          <BellRing aria-hidden className="size-5 shrink-0" strokeWidth={1.6} />
          You are up to date.
        </p>
      )}
    </Panel>
  );
}

/**
 * The daily Needs Attention list: overdue tasks, tasks due today, client approvals that have waited too long and
 * things waiting on suppliers. A server component that reads its own data, so a page only has to place it:
 *
 *   <NeedsAttention />
 *
 * It works out who is signed in by itself. A page that already has the signed-in context can pass it as ctx.
 * A studio admin sees the whole studio. A designer sees their own tasks and the projects they run. A client, or
 * nobody signed in, gets nothing. A problem reading it never stops the page around it from showing.
 */
export async function NeedsAttention({ ctx, max, className, ...options }: { ctx?: StudioContext; max?: number; className?: string } & AttentionOptions) {
  const who = ctx ?? (await getContext());
  if (!who || !canUseTasks({ platformRole: who.user.platformRole, role: who.role })) return null;
  const items = await needsAttention(who, options).catch((error) => {
    console.error("Needs Attention failed", error instanceof Error ? error.message : error);
    return null;
  });
  if (!items) return null;
  return <NeedsAttentionList items={items} max={max} className={className} />;
}
