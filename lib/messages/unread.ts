// The pure parts of project messages: who has read what. No database, so it is shared by the server and the tests.

export type MessageSide = "client" | "studio";

export type ReadState = { fromStudio: boolean; readByClientAt: Date | string | null; readByStudioAt: Date | string | null };

/** A message is unread for one side when the other side wrote it and this side has not opened the thread since. */
export function isUnreadFor(message: ReadState, side: MessageSide): boolean {
  return side === "client" ? message.fromStudio && !message.readByClientAt : !message.fromStudio && !message.readByStudioAt;
}

export function unreadCount(messages: ReadState[], side: MessageSide): number {
  return messages.filter((m) => isUnreadFor(m, side)).length;
}

/** Unread counts per project, for a switcher or a list. Projects with nothing unread are left out. */
export function unreadByProject(messages: (ReadState & { projectId: string })[], side: MessageSide): Map<string, number> {
  const counts = new Map<string, number>();
  for (const m of messages) if (isUnreadFor(m, side)) counts.set(m.projectId, (counts.get(m.projectId) ?? 0) + 1);
  return counts;
}

/** Plain words for a count, such as "2 new messages". Empty when there is nothing new. */
export function unreadText(count: number): string {
  if (count <= 0) return "";
  return count === 1 ? "1 new message" : `${count} new messages`;
}
