"use client";

import { KeyRound, LogOut, Shield, UserMinus, UserPlus, type LucideIcon } from "lucide-react";
import { useState } from "react";
import type { FeedKind } from "@/lib/team/people";

export type FeedItem = { id: string; kind: FeedKind; actor: string; verb: string; subject: string | null; rest: string; time: string; day: string };

const icons: Record<FeedKind, LucideIcon> = { added: UserPlus, removed: UserMinus, key: KeyRound, signout: LogOut, shield: Shield };
const SHORT = 8;

/** Team and security changes, newest first, under a heading for each day. Long feeds show the latest few first. */
export function ActivityFeed({ items }: { items: FeedItem[] }) {
  const [all, setAll] = useState(false);
  if (!items.length) return <p className="px-6 py-5 text-sm text-muted-foreground sm:px-8">Nothing yet. Changes to the team appear here.</p>;
  const shown = all ? items : items.slice(0, SHORT);
  const days = shown.reduce<{ day: string; items: FeedItem[] }[]>((groups, item) => {
    const last = groups.at(-1);
    if (last && last.day === item.day) last.items.push(item);
    else groups.push({ day: item.day, items: [item] });
    return groups;
  }, []);

  return (
    <div>
      <ul aria-label="Recent team activity">
      {days.map((group) => (
        <li key={group.day}>
          <h3 className="bg-background/60 px-6 py-2 font-sans text-xs font-semibold text-muted-foreground sm:px-8">{group.day}</h3>
          <ul aria-label={group.day} className="divide-y divide-border/70">
            {group.items.map((a) => {
              const Icon = icons[a.kind];
              return (
                <li key={a.id} className="flex items-start gap-3 px-6 py-3 text-sm sm:px-8">
                  <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" strokeWidth={1.7} />
                  <p className="min-w-0 flex-1">
                    <span className="font-medium">{a.actor}</span> {a.verb}
                    {a.subject ? (
                      <>
                        {" "}
                        <span className="font-medium">{a.subject}</span>
                      </>
                    ) : null}
                    {a.rest}
                  </p>
                  <span className="shrink-0 text-[13px] text-muted-foreground">{a.time}</span>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
      </ul>
      {items.length > SHORT ? (
        <p className="flex items-center justify-between gap-3 border-t border-border/70 px-6 py-3 text-sm text-muted-foreground sm:px-8">
          <span>{all ? `All ${items.length} changes are showing.` : `Showing ${SHORT} of ${items.length} changes.`}</span>
          <button type="button" onClick={() => setAll(!all)} className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4 pointer-fine:min-h-0">
            {all ? "Show Fewer" : "Show More"}
          </button>
        </p>
      ) : null}
    </div>
  );
}
