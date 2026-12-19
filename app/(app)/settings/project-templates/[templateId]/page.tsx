import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeader } from "@/components/shell/page-header";
import { TemplateEditor } from "@/components/tasks/template-editor";
import { requirePermission } from "@/lib/auth/session";
import { listDesigners } from "@/lib/projects/designers";
import { getTemplate } from "@/lib/tasks/templates-server";
import { stages } from "@/lib/validation/projects";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Project Template" };

// A new template starts with a phase for each project stage, ready for tasks.
const blank = { name: "", description: "", content: { phases: stages.map((s) => ({ name: s.label, stage: s.value, startOffsetDays: null, lengthDays: null, tasks: [] })) } };

export default async function ProjectTemplatePage({ params }: PageProps<"/settings/project-templates/[templateId]">) {
  const [ctx, { templateId }] = await Promise.all([requirePermission("studio.manage_team"), params]);
  const isNew = templateId === "new";
  const template = isNew ? null : z.uuid().safeParse(templateId).success ? await getTemplate(ctx.studio.id, templateId) : null;
  if (!isNew && !template) notFound();
  const team = await listDesigners(ctx.studio.id);
  return (
    <>
      <Link href="/settings/project-templates" className="group -ml-1 mb-3 inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-sm text-muted-foreground transition-colors hover:text-foreground pointer-fine:min-h-0">
        <ArrowLeft aria-hidden className="size-3.5 transition-transform group-hover:-translate-x-0.5" strokeWidth={1.8} />
        Project Templates
      </Link>
      <PageHeader title={template ? template.name : "New Template"} intro="Phases and the tasks in each. A task's due date is counted in days from the start of its phase or the start of the project, so the same template fits a project starting on any day." route="/settings/project-templates/[templateId]" />
      <div className="rise">
        <TemplateEditor key={template ? `${template.id}:${template.updatedAt.getTime()}` : "new"} templateId={template?.id ?? null} initial={template ? { name: template.name, description: template.description ?? "", content: template.content } : blank} team={team} />
      </div>
    </>
  );
}
