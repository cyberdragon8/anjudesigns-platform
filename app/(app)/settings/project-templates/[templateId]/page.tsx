import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { TemplateWorkspace, type TemplateTab } from "@/components/tasks/template-workspace";
import { requirePermission } from "@/lib/auth/session";
import { defaultTemplateIdFor } from "@/lib/planning/server";
import { listDesigners } from "@/lib/projects/designers";
import { listTemplates } from "@/lib/tasks/templates-server";
import { stages } from "@/lib/validation/projects";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Project Template" };

// A new template starts with a phase for each project stage, ready for tasks.
const blank = { name: "", description: "", content: { phases: stages.map((s) => ({ name: s.label, stage: s.value, startOffsetDays: null, lengthDays: null, tasks: [] })) } };
const tabKeys = ["timeline", "tasks", "settings"] as const;

export default async function ProjectTemplatePage({ params, searchParams }: PageProps<"/settings/project-templates/[templateId]">) {
  const [ctx, { templateId }, query] = await Promise.all([requirePermission("studio.manage_team"), params, searchParams]);
  const isNew = templateId === "new";
  if (!isNew && !z.uuid().safeParse(templateId).success) notFound();
  const [templates, team] = await Promise.all([listTemplates(ctx.studio.id), listDesigners(ctx.studio.id)]);
  const template = isNew ? null : (templates.find((t) => t.id === templateId) ?? null);
  if (!isNew && !template) notFound();
  const defaultId = template ? await defaultTemplateIdFor(ctx.studio.id, templates) : null;
  const tab: TemplateTab = (tabKeys as readonly string[]).includes(String(query.tab)) ? (query.tab as TemplateTab) : "timeline";
  return (
    <>
      <Link href="/settings/project-templates" className="group -ml-1 mb-3 inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-sm text-muted-foreground transition-colors hover:text-foreground pointer-fine:min-h-0">
        <ArrowLeft aria-hidden className="size-3.5 transition-transform group-hover:-translate-x-0.5" strokeWidth={1.8} />
        Project Templates
      </Link>
      <TemplateWorkspace key={template?.id ?? "new"} templateId={template?.id ?? null} initial={template ? { name: template.name, description: template.description ?? "", content: template.content } : blank} team={team} isDefault={Boolean(template && template.id === defaultId)} initialTab={tab} />
    </>
  );
}
