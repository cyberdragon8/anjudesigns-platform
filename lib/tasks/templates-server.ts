import "server-only";
import { and, asc, eq, isNull, max } from "drizzle-orm";
import { db } from "@/lib/db";
import { projectPhases, projectTasks, taskActivity, taskSubtasks, taskTemplates } from "@/lib/db/schema";
import { listDesigners } from "@/lib/projects/designers";
import { templateContentSchema, type TemplateContent } from "@/lib/validation/tasks";
import { brisbaneDate } from "@/lib/weekly/week";
import { ensurePhases, phaseRows } from "./queries";
import { phaseKey, resolveTemplate, STANDARD_TEMPLATE_KEY, STANDARD_TEMPLATE_NAME, standardResidentialTemplate } from "./templates";

// The studio's project templates, and putting one onto a project. Every query filters on the studio.

export type TemplateRow = { id: string; name: string; description: string | null; content: TemplateContent; standard: boolean; updatedAt: Date };

// A template whose saved content no longer fits the rules reads as empty rather than breaking the page.
const readContent = (value: unknown): TemplateContent => {
  const parsed = templateContentSchema.safeParse(value);
  return parsed.success ? parsed.data : { phases: [] };
};

/**
 * Gives a studio the Standard Residential Project template the first time its templates are read. It is an
 * ordinary template after that: the studio can change it or remove it, and it is never made again.
 */
async function ensureStandardTemplate(studioId: string) {
  const [seeded] = await db
    .select({ id: taskTemplates.id })
    .from(taskTemplates)
    .where(and(eq(taskTemplates.studioId, studioId), eq(taskTemplates.seedKey, STANDARD_TEMPLATE_KEY)))
    .limit(1);
  if (seeded) return;
  await db.insert(taskTemplates).values({
    studioId,
    name: STANDARD_TEMPLATE_NAME,
    description: "The usual steps of a residential interior design project, from the brief to handover. Change it to suit how your studio works.",
    content: standardResidentialTemplate,
    seedKey: STANDARD_TEMPLATE_KEY,
  });
}

export async function listTemplates(studioId: string): Promise<TemplateRow[]> {
  await ensureStandardTemplate(studioId);
  const rows = await db
    .select()
    .from(taskTemplates)
    .where(and(eq(taskTemplates.studioId, studioId), isNull(taskTemplates.archivedAt)))
    .orderBy(asc(taskTemplates.name));
  return rows.map((t) => ({ id: t.id, name: t.name, description: t.description, content: readContent(t.content), standard: t.seedKey === STANDARD_TEMPLATE_KEY, updatedAt: t.updatedAt }));
}

export async function getTemplate(studioId: string, templateId: string): Promise<TemplateRow | null> {
  const [t] = await db
    .select()
    .from(taskTemplates)
    .where(and(eq(taskTemplates.studioId, studioId), eq(taskTemplates.id, templateId), isNull(taskTemplates.archivedAt)))
    .limit(1);
  return t ? { id: t.id, name: t.name, description: t.description, content: readContent(t.content), standard: t.seedKey === STANDARD_TEMPLATE_KEY, updatedAt: t.updatedAt } : null;
}

/**
 * Adds a template's phases and tasks to a project. Dates count from the project's start date, or from today
 * when it has none. A phase the project already has keeps its own dates. Returns how many tasks were added.
 */
export async function addTemplateToProject(input: {
  studioId: string;
  user: { id: string; name: string };
  project: { id: string; startDate: string | null; assignedTo: string | null };
  content: TemplateContent;
  source: "template" | "copy";
  from: string;
  now?: Date;
}): Promise<number> {
  const { studioId, project, user } = input;
  const now = input.now ?? new Date();
  await ensurePhases(studioId, project.id);
  const [team, existing] = await Promise.all([listDesigners(studioId), phaseRows(studioId, project.id)]);
  const byKey = new Map(existing.map((p) => [phaseKey(p), p]));
  const phaseStarts = new Map(existing.flatMap((p) => (p.plannedStart ? [[phaseKey(p), p.plannedStart] as const] : [])));
  const resolved = resolveTemplate(input.content, { start: project.startDate ?? brisbaneDate(now), designerId: project.assignedTo, teamIds: team.map((t) => t.id), phaseStarts });
  const names = new Map(team.map((t) => [t.id, t.name]));

  const [{ last } = { last: 0 }] = await db
    .select({ last: max(projectPhases.sortOrder) })
    .from(projectPhases)
    .where(and(eq(projectPhases.studioId, studioId), eq(projectPhases.projectId, project.id)));
  let nextOrder = Number(last ?? 0);
  let added = 0;

  for (const phase of resolved) {
    let row = byKey.get(phaseKey(phase));
    if (!row) {
      // A stage phase always exists by now, so this is one of the studio's own.
      nextOrder += 10;
      [row] = await db.insert(projectPhases).values({ studioId, projectId: project.id, name: phase.name, stage: null, plannedStart: phase.plannedStart, plannedEnd: phase.plannedEnd, sortOrder: nextOrder }).returning();
      byKey.set(phaseKey(phase), row);
    } else if (!row.plannedStart && !row.plannedEnd && (phase.plannedStart || phase.plannedEnd)) {
      await db.update(projectPhases).set({ plannedStart: phase.plannedStart, plannedEnd: phase.plannedEnd }).where(and(eq(projectPhases.studioId, studioId), eq(projectPhases.id, row.id)));
    }
    if (!phase.tasks.length) continue;
    const inserted = await db
      .insert(projectTasks)
      .values(
        phase.tasks.map((t) => ({
          studioId,
          projectId: project.id,
          title: t.title,
          notes: t.notes,
          owner: t.assigneeId ? (names.get(t.assigneeId) ?? null) : null,
          ownerUserId: t.assigneeId,
          assignedAt: t.assigneeId ? now : null,
          assignedBy: t.assigneeId ? user.id : null,
          startDate: t.startDate,
          dueDate: t.dueDate,
          priority: t.priority,
          phaseId: row!.id,
          tags: t.tags,
          source: input.source,
          createdBy: user.id,
        })),
      )
      .returning({ id: projectTasks.id });
    added += inserted.length;
    const steps = inserted.flatMap((task, i) => phase.tasks[i].subtasks.map((title, order) => ({ studioId, taskId: task.id, title, sortOrder: order })));
    if (steps.length) await db.insert(taskSubtasks).values(steps);
    await db.insert(taskActivity).values(inserted.map((task) => ({ studioId, taskId: task.id, projectId: project.id, userId: user.id, userName: user.name, action: "created", detail: input.source === "template" ? `Added from the template ${input.from}` : `Copied from ${input.from}` })));
  }
  return added;
}
