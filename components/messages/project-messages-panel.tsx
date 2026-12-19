import { Panel, Pill } from "@/components/ui/panel";
import { loadThread } from "@/lib/messages/server";
import { unreadText } from "@/lib/messages/unread";
import { MessageThread } from "./message-thread";

/** The studio's side of a project's conversation with its client, for the project's Messages tab. */
export async function ProjectMessagesPanel({ studioId, projectId, className, title = "Messages" }: { studioId: string; projectId: string; className?: string; title?: string }) {
  const { messages, total } = await loadThread(studioId, projectId, "studio");
  const unread = messages.filter((m) => m.unread).length;
  return (
    <Panel
      id="messages"
      className={className}
      title={title}
      description={total ? `Your conversation with the client. ${total > messages.length ? `Showing the latest ${messages.length} of ${total}.` : ""}`.trim() : "Clients can message you from their home page. Anything you send here is emailed to them."}
      action={unread ? <Pill tone="brand">{unreadText(unread)}</Pill> : undefined}
    >
      <MessageThread compact projectId={projectId} side="studio" messages={messages} emptyText="No messages yet. Write to the client below and they will get an email with a link to reply." />
    </Panel>
  );
}
