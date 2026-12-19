import type { Metadata } from "next";
import { EmailLog } from "@/components/mail/email-log";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { PageHeader } from "@/components/shell/page-header";
import { readLogParams } from "@/lib/email/log-view";
import { loadProject } from "@/lib/projects/load";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Project Email Log" };

// One project's part of the Email Log, for the people who run the project.
export default async function ProjectEmailLogPage({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { ctx, project } = await loadProject(params);
  const base = `/projects/${project.id}/mail/log`;
  return (
    <>
      <Breadcrumbs items={[{ label: "Projects", href: "/projects" }, { label: project.name, href: `/projects/${project.id}` }, { label: "Mail", href: `/projects/${project.id}/mail` }, { label: "Email Log" }]} />
      <PageHeader title="Project Email Log" intro={`Every email and text message sent about ${project.name}, with whether it was delivered.`} route="/projects/[projectId]/mail/log" />
      <EmailLog studioId={ctx.studio.id} basePath={base} params={readLogParams(await searchParams)} fixedProjectId={project.id} />
    </>
  );
}
