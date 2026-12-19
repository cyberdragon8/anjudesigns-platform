import "server-only";
import { and, desc, eq, notInArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { assistantConversations } from "@/lib/db/schema";
import { compactMessages, conversationTitle } from "./compact";

// A person's recent assistant conversations. Only ever read back by the person who had them, in their studio.

export const KEEP_CONVERSATIONS = 12;

type Owner = { studioId: string; userId: string };

export async function saveConversation(owner: Owner, id: string, messages: { role: string; parts: unknown[] }[]) {
  const kept = compactMessages(messages);
  const title = conversationTitle(kept);
  if (!title) return;
  const now = new Date();
  const [existing] = await db
    .select({ userId: assistantConversations.userId, studioId: assistantConversations.studioId })
    .from(assistantConversations)
    .where(eq(assistantConversations.id, id))
    .limit(1);
  // An id that belongs to someone else is never written over.
  if (existing && (existing.userId !== owner.userId || existing.studioId !== owner.studioId)) return;
  await db
    .insert(assistantConversations)
    .values({ id, studioId: owner.studioId, userId: owner.userId, title, messages: kept, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({ target: assistantConversations.id, set: { messages: kept, updatedAt: now } });
  // Only the last few are kept.
  const recent = await db
    .select({ id: assistantConversations.id })
    .from(assistantConversations)
    .where(and(eq(assistantConversations.studioId, owner.studioId), eq(assistantConversations.userId, owner.userId)))
    .orderBy(desc(assistantConversations.updatedAt))
    .limit(KEEP_CONVERSATIONS);
  await db
    .delete(assistantConversations)
    .where(and(eq(assistantConversations.studioId, owner.studioId), eq(assistantConversations.userId, owner.userId), notInArray(assistantConversations.id, recent.map((r) => r.id))));
}

export async function listConversations(owner: Owner, limit = 5) {
  return db
    .select({ id: assistantConversations.id, title: assistantConversations.title, updatedAt: assistantConversations.updatedAt })
    .from(assistantConversations)
    .where(and(eq(assistantConversations.studioId, owner.studioId), eq(assistantConversations.userId, owner.userId)))
    .orderBy(desc(assistantConversations.updatedAt))
    .limit(limit);
}

export async function getConversation(owner: Owner, id: string) {
  const [row] = await db
    .select({ id: assistantConversations.id, title: assistantConversations.title, messages: assistantConversations.messages })
    .from(assistantConversations)
    .where(and(eq(assistantConversations.id, id), eq(assistantConversations.studioId, owner.studioId), eq(assistantConversations.userId, owner.userId)))
    .limit(1);
  return row ?? null;
}
