"use server";

import { getContext } from "@/lib/auth/session";
import { hasInbox, inboxFeed, setInboxSeen } from "@/lib/inbox/feed";

// The latest few items for the notification bell, fetched when it is opened.
export async function latestInbox() {
  const ctx = await getContext();
  if (!ctx || !hasInbox(ctx)) return { items: [], unreadCount: 0, seenAt: null };
  return inboxFeed(ctx, { limit: 8 });
}

export async function markInboxSeen() {
  const ctx = await getContext();
  if (!ctx || !hasInbox(ctx)) return { ok: false as const };
  await setInboxSeen(ctx);
  return { ok: true as const };
}
