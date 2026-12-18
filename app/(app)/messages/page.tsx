import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MessageThread } from "@/components/messages/message-thread";
import { PageHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { requireContext } from "@/lib/auth/session";
import { clientProjects, loadThread, unreadCounts } from "@/lib/messages/server";
import { unreadText } from "@/lib/messages/unread";
import { cn } from "@/lib/utils";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Messages" };

// A client's conversation with the studio, one thread per project. The studio answers from each project's page.
export default async function MessagesPage({ searchParams }: PageProps<"/messages">) {
  const [ctx, { project: requested }] = await Promise.all([requireContext(), searchParams]);
  if (ctx.role !== "client") redirect("/inbox?type=message");
  const mine = await clientProjects(ctx);
  const header = <PageHeader eyebrow={ctx.studio.name} title="Messages" intro="Ask your designer anything, any time. They are emailed straight away, and we email you when they reply." route="/messages" />;
  if (!mine.length) {
    return (
      <>
        {header}
        <p className="rise max-w-xl rounded-2xl border border-dashed border-foreground/15 bg-card/60 px-6 py-10 text-[17px] leading-relaxed text-muted-foreground sm:px-8">Messages open once your designer invites you to a project.</p>
      </>
    );
  }
  const project = mine.find((p) => p.id === requested) ?? mine[0];
  const [thread, unread] = await Promise.all([loadThread(ctx.studio.id, project.id, "client"), unreadCounts(ctx.studio.id, mine.map((p) => p.id), "client")]);

  return (
    <>
      {header}
      {mine.length > 1 ? (
        <nav aria-label="Your projects" className="rise -mt-6 mb-8">
          <ul className="flex flex-wrap gap-2.5">
            {mine.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/messages?project=${p.id}`}
                  aria-current={p.id === project.id ? "page" : undefined}
                  className={cn("inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-medium ring-1 ring-inset transition-colors", p.id === project.id ? "bg-foreground text-background ring-foreground" : "bg-card ring-foreground/15 hover:ring-foreground/35")}
                >
                  {p.name}
                  {unread.get(p.id) ? <span className={p.id === project.id ? "text-background/75" : "text-brand"}>{unreadText(unread.get(p.id) ?? 0)}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <Panel id="messages" className="rise" title={project.name} description={thread.total > thread.messages.length ? `Showing the latest ${thread.messages.length} of ${thread.total} messages.` : unread.get(project.id) ? `${unreadText(unread.get(project.id) ?? 0)}.` : undefined}>
        <MessageThread projectId={project.id} side="client" messages={thread.messages} emptyText="No messages yet. Write to your designer below. They will reply here, and we will email you when they do." />
      </Panel>
    </>
  );
}
