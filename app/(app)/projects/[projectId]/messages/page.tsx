import type { Metadata } from "next";
import { ProjectMessagesPanel } from "@/components/messages/project-messages-panel";
import { SectionHeader } from "@/components/shell/page-header";
import { loadProject } from "@/lib/projects/load";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Messages" };

export default async function ProjectMessagesPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  return (
    <>
      <SectionHeader title="Messages" intro="Write to the client about this project. They are emailed each message, and can reply from their home page." route="/projects/[projectId]/messages" />
      <ProjectMessagesPanel studioId={ctx.studio.id} projectId={project.id} title="Conversation With the Client" className="rise max-w-4xl" />
    </>
  );
}
