"use server";

import { reindexSoon } from "@/lib/knowledge/sync";
import { and, asc, eq, inArray, max } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { z } from "zod";
import { requirePermission, type StudioContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { projectPhases, projectTasks, taskAttachments, taskComments, taskLinks, taskMentions, taskSubtasks, taskTemplates } from "@/lib/db/schema";
import { formatDate } from "@/lib/format";
import { removeStoredFile } from "@/lib/inspiration/store";
import { listDesigners } from "@/lib/projects/designers";
import { getProject } from "@/lib/projects/queries";
import { projectPrefix } from "@/lib/storage";
import { applyBoardMoves, moveOnBoard } from "@/lib/tasks/group";
import { effectiveStatus, findMentions, isPriority, parseTags, priorityLabels, statusLabels, type TaskPriority, type TaskStatus } from "@/lib/tasks/model";
import { canDeleteComment, canManageTemplates } from "@/lib/tasks/permissions";
import { getPhase, getTask, linkTargetLabel, logTaskActivity, matchOwner, phaseRows } from "@/lib/tasks/queries";
import { movedBy, phaseMovedBy, shiftDependents, shiftPhaseTasks, wouldLoop, type DateChange } from "@/lib/tasks/schedule";
import { toTemplate } from "@/lib/tasks/templates";
import { addTemplateToProject, getTemplate } from "@/lib/tasks/templates-server";
import { taskSchema } from "@/lib/validation/assistants";
import { attachmentSchema, boardMoveSchema, bulkSchema, commentSchema, linkSchema, phaseSchema, quickTaskSchema, subtaskSchema, taskFormSchema, taskPatchSchema, templateNameSchema } from "@/lib/validation/tasks";
import { startTimer } from "./time-actions";

// Everything that changes a task, a phase or a project's plan. Tasks are for the studio only: every action
// checks the person can run projects (clients cannot) and that the task or project belongs to their studio.

const invalid = (error: z.ZodError) => ({ ok: false as const, fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[] | undefined> });
const fail = (formError: string) => ({ ok: false as const, formError });
const uuid = z.uuid();
const gone = fail("That task no longer exists.");
const noProject = fail("That project no longer exists.");
const actorOf = (ctx: StudioContext) => ({ platformRole: ctx.user.platformRole, role: ctx.role });

type TaskRow = typeof projectTasks.$inferSelect;

async function taskScope(taskId: string): Promise<{ ctx: StudioContext; task: TaskRow } | null> {
  const ctx = await requirePermission("projects.manage");
  if (!uuid.safeParse(taskId).success) return null;
  const task = await getTask(ctx.studio.id, taskId);
  return task ? { ctx, task } : null;
}

async function projectScope(projectId: string) {
  const ctx = await requirePermission("projects.manage");
  const found = uuid.safeParse(projectId).success ? await getProject(ctx.studio.id, projectId) : null;
  return found ? { ctx, project: found.project } : null;
}

const mine = (ctx: StudioContext, taskId: string) => and(eq(projectTasks.studioId, ctx.studio.id), eq(projectTasks.id, taskId));

/** Who a task is for: a team member, someone outside the team written as text, or nobody. */
function whoFor(assigneeId: string, owner: string, team: { id: string; name: string }[]): { ownerUserId: string | null; owner: string | null } | null {
  if (!assigneeId) return { ownerUserId: null, owner: null };
  if (assigneeId === "other") {
    const matched = matchOwner(owner, team);
    const person = team.find((t) => t.id === matched);
    return person ? { ownerUserId: person.id, owner: person.name } : { ownerUserId: null, owner: owner || null };
  }
  const person = team.find((t) => t.id === assigneeId);
  return person ? { ownerUserId: person.id, owner: person.name } : null;
}

/** The phase a new task goes in when none is chosen: the one for the project's current stage. */
async function phaseForStage(studioId: string, projectId: string, stage: string): Promise<string | null> {
  const phases = await phaseRows(studioId, projectId);
  return phases.find((p) => p.stage === stage)?.id ?? null;
}

async function phaseInProject(studioId: string, projectId: string, phaseId: string): Promise<boolean> {
  const phase = await getPhase(studioId, phaseId);
  return Boolean(phase && phase.projectId === projectId);
}

// ----- Adding -----

/** The short form: a title, an owner as written and a due date. Kept for the places that add a task in one line. */
export async function addTask(projectId: string, input: unknown) {
  reindexSoon({ type: "task", projectId });
  const parsed = taskSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await projectScope(projectId);
  if (!s) return noProject;
  const { ctx, project } = s;
  const team = await listDesigners(ctx.studio.id);
  const d = parsed.data;
  const ownerUserId = matchOwner(d.owner, team);
  const [row] = await db
    .insert(projectTasks)
    .values({ studioId: ctx.studio.id, projectId, title: d.title, owner: d.owner || null, ownerUserId, assignedAt: ownerUserId ? new Date() : null, assignedBy: ownerUserId ? ctx.user.id : null, dueDate: d.dueDate || null, phaseId: await phaseForStage(ctx.studio.id, projectId, project.stage), source: "manual", createdBy: ctx.user.id })
    .returning({ id: projectTasks.id });
  await logTaskActivity({ studioId: ctx.studio.id, projectId, taskId: row.id, user: ctx.user, action: "created", detail: "Added the task" });
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "task.added", targetType: "project", targetId: projectId, meta: { title: d.title } });
  return { ok: true as const, id: row.id };
}

/** The quick add row on the list, the board and My Tasks. */
export async function quickAddTask(input: unknown) {
  const parsed = quickTaskSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const d = parsed.data;
  const s = await projectScope(d.projectId);
  if (!s) return { ok: false as const, fieldErrors: { projectId: ["Choose a project"] } as Record<string, string[] | undefined> };
  const { ctx, project } = s;
  const team = await listDesigners(ctx.studio.id);
  const who = whoFor(d.assigneeId, "", team);
  if (!who) return { ok: false as const, fieldErrors: { assigneeId: ["Choose someone on the team"] } as Record<string, string[] | undefined> };
  if (d.phaseId && !(await phaseInProject(ctx.studio.id, project.id, d.phaseId))) return fail("That phase no longer exists.");
  const status = d.status ?? "todo";
  const [row] = await db
    .insert(projectTasks)
    .values({
      studioId: ctx.studio.id,
      projectId: project.id,
      title: d.title,
      ...who,
      assignedAt: who.ownerUserId ? new Date() : null,
      assignedBy: who.ownerUserId ? ctx.user.id : null,
      dueDate: d.dueDate || null,
      status,
      done: status === "done",
      doneAt: status === "done" ? new Date() : null,
      phaseId: d.phaseId || (await phaseForStage(ctx.studio.id, project.id, project.stage)),
      source: "manual",
      createdBy: ctx.user.id,
    })
    .returning({ id: projectTasks.id });
  await logTaskActivity({ studioId: ctx.studio.id, projectId: project.id, taskId: row.id, user: ctx.user, action: "created", detail: "Added the task" });
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "task.added", targetType: "project", targetId: project.id, meta: { title: d.title } });
  return { ok: true as const, id: row.id };
}

// ----- Changing -----

type Change = Partial<{ title: string; notes: string | null; ownerUserId: string | null; owner: string | null; startDate: string | null; dueDate: string | null; priority: TaskPriority; status: TaskStatus; phaseId: string | null; tags: string[]; dependsOnId: string | null }>;

const dateWords = (value: string | null) => (value ? formatDate(value) : "no date");

/**
 * Applies a change to one task: keeps done and status in step, notes when it was given to someone, moves the
 * tasks that follow it when its dates move, and writes the history. Returns how many other tasks moved.
 */
async function applyChange(ctx: StudioContext, task: TaskRow, change: Change): Promise<{ ok: true; shifted: number } | { ok: false; formError: string }> {
  const now = new Date();
  const set: Partial<typeof projectTasks.$inferInsert> = {};
  const history: { action: string; detail: string }[] = [];
  const before = effectiveStatus(task);

  if (change.title !== undefined && change.title !== task.title) {
    set.title = change.title;
    history.push({ action: "title", detail: `Renamed the task to "${change.title}"` });
  }
  if (change.notes !== undefined && (change.notes ?? "") !== (task.notes ?? "")) {
    set.notes = change.notes;
    history.push({ action: "notes", detail: change.notes ? "Changed the notes" : "Cleared the notes" });
  }
  if (change.ownerUserId !== undefined || change.owner !== undefined) {
    const ownerUserId = change.ownerUserId ?? null;
    const owner = change.owner ?? null;
    if (ownerUserId !== task.ownerUserId || (owner ?? "") !== (task.owner ?? "")) {
      set.ownerUserId = ownerUserId;
      set.owner = owner;
      if (ownerUserId !== task.ownerUserId) {
        set.assignedAt = ownerUserId ? now : null;
        set.assignedBy = ownerUserId ? ctx.user.id : null;
      }
      history.push({ action: "assignee", detail: owner ? `Assigned the task to ${owner}` : "Left the task with nobody assigned" });
    }
  }
  if (change.priority !== undefined && change.priority !== task.priority) {
    set.priority = change.priority;
    history.push({ action: "priority", detail: `Changed the priority from ${priorityLabels[isPriority(task.priority) ? task.priority : "normal"]} to ${priorityLabels[change.priority]}` });
  }
  if (change.status !== undefined && change.status !== before) {
    set.status = change.status;
    set.done = change.status === "done";
    set.doneAt = change.status === "done" ? now : null;
    history.push({ action: "status", detail: `Moved the task from ${statusLabels[before]} to ${statusLabels[change.status]}` });
  }
  if (change.phaseId !== undefined && change.phaseId !== task.phaseId) {
    const phase = change.phaseId ? await getPhase(ctx.studio.id, change.phaseId) : null;
    if (change.phaseId && (!phase || phase.projectId !== task.projectId)) return fail("That phase no longer exists.");
    set.phaseId = change.phaseId;
    history.push({ action: "phase", detail: phase ? `Moved the task to the ${phase.name} phase` : "Took the task out of its phase" });
  }
  if (change.tags !== undefined && JSON.stringify(change.tags) !== JSON.stringify(task.tags ?? [])) {
    set.tags = change.tags;
    history.push({ action: "tags", detail: change.tags.length ? `Set the tags to ${change.tags.join(", ")}` : "Removed the tags" });
  }

  // The other tasks on the project are only read when something that involves them changes.
  const dates: DateChange = { startDate: change.startDate !== undefined ? change.startDate : task.startDate, dueDate: change.dueDate !== undefined ? change.dueDate : task.dueDate };
  const datesChanged = dates.startDate !== task.startDate || dates.dueDate !== task.dueDate;
  const followsChanged = change.dependsOnId !== undefined && change.dependsOnId !== task.dependsOnId;
  if (datesChanged && dates.startDate && dates.dueDate && dates.startDate > dates.dueDate) return fail("The start date must be on or before the due date.");
  let shifted = new Map<string, DateChange>();
  if (datesChanged || followsChanged) {
    const others = await db
      .select({ id: projectTasks.id, title: projectTasks.title, startDate: projectTasks.startDate, dueDate: projectTasks.dueDate, dependsOnId: projectTasks.dependsOnId, done: projectTasks.done })
      .from(projectTasks)
      .where(and(eq(projectTasks.studioId, ctx.studio.id), eq(projectTasks.projectId, task.projectId)));
    if (followsChanged) {
      const after = change.dependsOnId ? others.find((t) => t.id === change.dependsOnId) : null;
      if (change.dependsOnId && !after) return fail("The task to follow is no longer on this project.");
      if (after && wouldLoop(others, task.id, after.id)) return fail("These tasks would be waiting on each other. Choose a different task to follow.");
      set.dependsOnId = change.dependsOnId ?? null;
      history.push({ action: "follows", detail: after ? `Set the task to come after "${after.title}"` : "Removed the task it came after" });
    }
    if (datesChanged) {
      set.startDate = dates.startDate;
      set.dueDate = dates.dueDate;
      if (dates.dueDate !== task.dueDate) history.push({ action: "dates", detail: `Moved the due date from ${dateWords(task.dueDate)} to ${dateWords(dates.dueDate)}` });
      else history.push({ action: "dates", detail: `Moved the start date from ${dateWords(task.startDate)} to ${dateWords(dates.startDate)}` });
      shifted = shiftDependents(others, task.id, movedBy({ startDate: task.startDate, dueDate: task.dueDate }, dates));
    }
  }

  if (!Object.keys(set).length) return { ok: true, shifted: 0 };
  const statements = [
    db.update(projectTasks).set({ ...set, updatedAt: now }).where(mine(ctx, task.id)),
    ...[...shifted].map(([id, d]) => db.update(projectTasks).set({ startDate: d.startDate, dueDate: d.dueDate, updatedAt: now }).where(mine(ctx, id))),
  ];
  await db.batch(statements as unknown as [BatchItem<"pg">, ...BatchItem<"pg">[]]);
  for (const line of history) await logTaskActivity({ studioId: ctx.studio.id, projectId: task.projectId, taskId: task.id, user: ctx.user, ...line });
  for (const [id] of shifted) await logTaskActivity({ studioId: ctx.studio.id, projectId: task.projectId, taskId: id, user: ctx.user, action: "dates", detail: `Dates moved with "${set.title ?? task.title}", which this task comes after` });
  if (set.done) await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "task.done", targetType: "project", targetId: task.projectId, meta: { title: task.title } });
  return { ok: true, shifted: shifted.size };
}

/** Saves the whole task form. */
export async function saveTask(taskId: string, input: unknown) {
  reindexSoon({ type: "task", id: taskId });
  const parsed = taskFormSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await taskScope(taskId);
  if (!s) return gone;
  const d = parsed.data;
  const who = whoFor(d.assigneeId, d.owner, await listDesigners(s.ctx.studio.id));
  if (!who) return { ok: false as const, fieldErrors: { assigneeId: ["Choose someone on the team"] } as Record<string, string[] | undefined> };
  if (d.assigneeId === "other" && !d.owner) return { ok: false as const, fieldErrors: { owner: ["Write who is doing it"] } as Record<string, string[] | undefined> };
  return applyChange(s.ctx, s.task, { title: d.title, notes: d.notes || null, ...who, startDate: d.startDate || null, dueDate: d.dueDate || null, priority: d.priority, status: d.status, phaseId: d.phaseId || null, tags: parseTags(d.tags), dependsOnId: d.dependsOnId || null });
}

/** Changes a few fields of one task, from the list, the board or the timeline. */
export async function patchTask(taskId: string, input: unknown) {
  reindexSoon({ type: "task", id: taskId });
  const parsed = taskPatchSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await taskScope(taskId);
  if (!s) return gone;
  const d = parsed.data;
  const change: Change = {};
  if (d.title !== undefined) change.title = d.title;
  if (d.assigneeId !== undefined) {
    const who = whoFor(d.assigneeId === "other" ? "" : d.assigneeId, "", await listDesigners(s.ctx.studio.id));
    if (!who) return fail("That person is no longer on the team.");
    Object.assign(change, who);
  }
  if (d.startDate !== undefined) change.startDate = d.startDate || null;
  if (d.dueDate !== undefined) change.dueDate = d.dueDate || null;
  if (d.priority !== undefined) change.priority = d.priority;
  if (d.status !== undefined) change.status = d.status;
  if (d.phaseId !== undefined) change.phaseId = d.phaseId || null;
  if (d.dependsOnId !== undefined) change.dependsOnId = d.dependsOnId || null;
  return applyChange(s.ctx, s.task, change);
}

export async function setTaskDone(taskId: string, done: boolean) {
  reindexSoon({ type: "task", id: taskId });
  const s = await taskScope(taskId);
  if (!s) return gone;
  // Bringing a task back puts it where it was before it was finished, or in To Do.
  const back = s.task.status === "in_progress" || s.task.status === "waiting" ? s.task.status : "todo";
  const result = await applyChange(s.ctx, s.task, { status: done ? "done" : back });
  return result.ok ? { ok: true as const } : result;
}

export async function deleteTask(taskId: string) {
  reindexSoon({ type: "task", id: taskId });
  const s = await taskScope(taskId);
  if (!s) return gone;
  const files = await db.select({ pathname: taskAttachments.blobPathname }).from(taskAttachments).where(and(eq(taskAttachments.studioId, s.ctx.studio.id), eq(taskAttachments.taskId, taskId)));
  await db.delete(projectTasks).where(mine(s.ctx, taskId));
  await Promise.all(files.map((f) => removeStoredFile(f.pathname)));
  await audit({ studioId: s.ctx.studio.id, userId: s.ctx.user.id, action: "task.deleted", targetType: "project", targetId: s.task.projectId, meta: { title: s.task.title } });
  return { ok: true as const };
}

/** One change to every ticked task on a project: assign, set the due date, move phase or mark done. */
export async function bulkUpdateTasks(projectId: string, input: unknown) {
  reindexSoon({ type: "task", projectId });
  const parsed = bulkSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await projectScope(projectId);
  if (!s) return noProject;
  const { ctx } = s;
  const d = parsed.data;
  let change: Change;
  if (d.action === "assign") {
    const who = whoFor(d.assigneeId, "", await listDesigners(ctx.studio.id));
    if (!who) return fail("That person is no longer on the team.");
    change = who;
  } else if (d.action === "due") change = { dueDate: d.dueDate || null };
  else if (d.action === "phase") {
    if (d.phaseId && !(await phaseInProject(ctx.studio.id, projectId, d.phaseId))) return fail("That phase no longer exists.");
    change = { phaseId: d.phaseId || null };
  } else change = { status: "done" };
  const tasks = await db
    .select()
    .from(projectTasks)
    .where(and(eq(projectTasks.studioId, ctx.studio.id), eq(projectTasks.projectId, projectId), inArray(projectTasks.id, d.taskIds)));
  let changed = 0;
  for (const task of tasks) {
    // A due date before a task's own start date would not make sense, so its start is cleared with it.
    const forTask = d.action === "due" && change.dueDate && task.startDate && task.startDate > change.dueDate ? { ...change, startDate: null } : change;
    // Each task is read again so a task moved by an earlier one in this batch is not moved back.
    const fresh = d.action === "due" ? ((await getTask(ctx.studio.id, task.id)) ?? task) : task;
    const result = await applyChange(ctx, fresh, forTask);
    if (result.ok) changed++;
  }
  return { ok: true as const, changed };
}

/** Drops a card at a place in a board column, by mouse, touch or keyboard. */
export async function moveTaskOnBoard(input: unknown) {
  const parsed = boardMoveSchema.safeParse(input);
  if (!parsed.success) return gone;
  const s = await taskScope(parsed.data.taskId);
  if (!s) return gone;
  const { ctx, task } = s;
  const rows = await db
    .select({ id: projectTasks.id, status: projectTasks.status, done: projectTasks.done, sortOrder: projectTasks.sortOrder, dueDate: projectTasks.dueDate, createdAt: projectTasks.createdAt })
    .from(projectTasks)
    .where(and(eq(projectTasks.studioId, ctx.studio.id), eq(projectTasks.projectId, task.projectId)));
  const cards = rows.map((r) => ({ id: r.id, status: effectiveStatus(r), sortOrder: r.sortOrder, dueDate: r.dueDate, createdAt: r.createdAt.toISOString() }));
  const moves = moveOnBoard(cards, task.id, parsed.data.status, parsed.data.index);
  if (!moves.length) return { ok: true as const };
  const after = applyBoardMoves(cards, moves);
  const places = moves.map((m) => db.update(projectTasks).set({ sortOrder: m.sortOrder }).where(mine(ctx, m.id)));
  await db.batch(places as unknown as [BatchItem<"pg">, ...BatchItem<"pg">[]]);
  const status = after.find((c) => c.id === task.id)!.status;
  if (status !== effectiveStatus(task)) {
    const result = await applyChange(ctx, task, { status });
    if (!result.ok) return result;
  }
  return { ok: true as const };
}

/** Starts the person's project timer with the task's title as the note. */
export async function startTaskTimer(taskId: string) {
  const s = await taskScope(taskId);
  if (!s) return gone;
  const result = await startTimer({ projectId: s.task.projectId, category: "design", note: s.task.title.slice(0, 500), billable: false });
  if (!result.ok) return fail("formError" in result && result.formError ? result.formError : "The timer could not be started.");
  await logTaskActivity({ studioId: s.ctx.studio.id, projectId: s.task.projectId, taskId, user: s.ctx.user, action: "timer", detail: "Started a timer on the task" });
  return { ok: true as const };
}

// ----- Checklist -----

export async function addSubtask(taskId: string, input: unknown) {
  const parsed = subtaskSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await taskScope(taskId);
  if (!s) return gone;
  const [{ last } = { last: 0 }] = await db.select({ last: max(taskSubtasks.sortOrder) }).from(taskSubtasks).where(and(eq(taskSubtasks.studioId, s.ctx.studio.id), eq(taskSubtasks.taskId, taskId)));
  await db.insert(taskSubtasks).values({ studioId: s.ctx.studio.id, taskId, title: parsed.data.title, sortOrder: Number(last ?? 0) + 1 });
  await logTaskActivity({ studioId: s.ctx.studio.id, projectId: s.task.projectId, taskId, user: s.ctx.user, action: "checklist", detail: `Added the step "${parsed.data.title}"` });
  return { ok: true as const };
}

async function subtaskScope(subtaskId: string) {
  const ctx = await requirePermission("projects.manage");
  if (!uuid.safeParse(subtaskId).success) return null;
  const [row] = await db
    .select({ subtask: taskSubtasks, projectId: projectTasks.projectId })
    .from(taskSubtasks)
    .innerJoin(projectTasks, eq(taskSubtasks.taskId, projectTasks.id))
    .where(and(eq(taskSubtasks.studioId, ctx.studio.id), eq(projectTasks.studioId, ctx.studio.id), eq(taskSubtasks.id, subtaskId)))
    .limit(1);
  return row ? { ctx, ...row } : null;
}

export async function setSubtaskDone(subtaskId: string, done: boolean) {
  const s = await subtaskScope(subtaskId);
  if (!s) return fail("That step no longer exists.");
  await db.update(taskSubtasks).set({ done }).where(and(eq(taskSubtasks.studioId, s.ctx.studio.id), eq(taskSubtasks.id, subtaskId)));
  await logTaskActivity({ studioId: s.ctx.studio.id, projectId: s.projectId, taskId: s.subtask.taskId, user: s.ctx.user, action: "checklist", detail: `${done ? "Ticked" : "Unticked"} the step "${s.subtask.title}"` });
  return { ok: true as const };
}

export async function deleteSubtask(subtaskId: string) {
  const s = await subtaskScope(subtaskId);
  if (!s) return fail("That step no longer exists.");
  await db.delete(taskSubtasks).where(and(eq(taskSubtasks.studioId, s.ctx.studio.id), eq(taskSubtasks.id, subtaskId)));
  await logTaskActivity({ studioId: s.ctx.studio.id, projectId: s.projectId, taskId: s.subtask.taskId, user: s.ctx.user, action: "checklist", detail: `Removed the step "${s.subtask.title}"` });
  return { ok: true as const };
}

// ----- Links to records -----

export async function addTaskLink(taskId: string, input: unknown) {
  const parsed = linkSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await taskScope(taskId);
  if (!s) return gone;
  const { ctx, task } = s;
  // The record must be on the same project in this studio. Its name is kept so the chip reads well later.
  const label = await linkTargetLabel(ctx.studio.id, task.projectId, parsed.data.targetType, parsed.data.targetId);
  if (!label) return fail("That record is no longer on this project.");
  const [existing] = await db
    .select({ id: taskLinks.id })
    .from(taskLinks)
    .where(and(eq(taskLinks.studioId, ctx.studio.id), eq(taskLinks.taskId, taskId), eq(taskLinks.targetType, parsed.data.targetType), eq(taskLinks.targetId, parsed.data.targetId)))
    .limit(1);
  if (existing) return fail("The task is already linked to that.");
  await db.insert(taskLinks).values({ studioId: ctx.studio.id, taskId, targetType: parsed.data.targetType, targetId: parsed.data.targetId, label: label.slice(0, 200), createdBy: ctx.user.id });
  await logTaskActivity({ studioId: ctx.studio.id, projectId: task.projectId, taskId, user: ctx.user, action: "link", detail: `Linked the task to ${label}` });
  return { ok: true as const };
}

export async function removeTaskLink(linkId: string) {
  const ctx = await requirePermission("projects.manage");
  if (!uuid.safeParse(linkId).success) return fail("That link no longer exists.");
  const [row] = await db
    .select({ link: taskLinks, projectId: projectTasks.projectId })
    .from(taskLinks)
    .innerJoin(projectTasks, eq(taskLinks.taskId, projectTasks.id))
    .where(and(eq(taskLinks.studioId, ctx.studio.id), eq(projectTasks.studioId, ctx.studio.id), eq(taskLinks.id, linkId)))
    .limit(1);
  if (!row) return fail("That link no longer exists.");
  await db.delete(taskLinks).where(and(eq(taskLinks.studioId, ctx.studio.id), eq(taskLinks.id, linkId)));
  await logTaskActivity({ studioId: ctx.studio.id, projectId: row.projectId, taskId: row.link.taskId, user: ctx.user, action: "link", detail: `Removed the link to ${row.link.label}` });
  return { ok: true as const };
}

// ----- Comments -----

export async function addTaskComment(taskId: string, input: unknown) {
  const parsed = commentSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await taskScope(taskId);
  if (!s) return gone;
  const { ctx, task } = s;
  const team = await listDesigners(ctx.studio.id);
  const [comment] = await db.insert(taskComments).values({ studioId: ctx.studio.id, taskId, authorId: ctx.user.id, authorName: ctx.user.name, body: parsed.data.body }).returning({ id: taskComments.id });
  // Naming yourself does not need a notice.
  const mentioned = findMentions(parsed.data.body, team).filter((id) => id !== ctx.user.id);
  if (mentioned.length) await db.insert(taskMentions).values(mentioned.map((userId) => ({ studioId: ctx.studio.id, taskId, commentId: comment.id, userId })));
  await logTaskActivity({ studioId: ctx.studio.id, projectId: task.projectId, taskId, user: ctx.user, action: "comment", detail: "Added a comment" });
  return { ok: true as const, mentioned: mentioned.length };
}

export async function deleteTaskComment(commentId: string) {
  const ctx = await requirePermission("projects.manage");
  const missing = fail("That comment no longer exists.");
  if (!uuid.safeParse(commentId).success) return missing;
  const [comment] = await db.select().from(taskComments).where(and(eq(taskComments.studioId, ctx.studio.id), eq(taskComments.id, commentId))).limit(1);
  if (!comment) return missing;
  if (!canDeleteComment(actorOf(ctx), ctx.user.id, comment.authorId)) return fail("Only the person who wrote a comment, or a studio admin, can delete it.");
  await db.delete(taskComments).where(and(eq(taskComments.studioId, ctx.studio.id), eq(taskComments.id, commentId)));
  return { ok: true as const };
}

// ----- Files -----

/** Records a file the browser has just sent to the private store, after checking it sits in this task's folder. */
export async function registerTaskAttachment(input: unknown) {
  const parsed = attachmentSchema.safeParse(input);
  if (!parsed.success) return fail("That file could not be attached.");
  const s = await taskScope(parsed.data.taskId);
  if (!s) return gone;
  const { ctx, task } = s;
  const d = parsed.data;
  if (!d.pathname.startsWith(`${projectPrefix(ctx.studio.id, task.projectId)}tasks/${task.id}/`) || d.pathname.includes("..")) return fail("That file could not be attached.");
  await db.insert(taskAttachments).values({ studioId: ctx.studio.id, taskId: task.id, filename: d.filename, blobPathname: d.pathname, contentType: d.contentType, sizeBytes: d.sizeBytes, uploadedBy: ctx.user.id });
  await logTaskActivity({ studioId: ctx.studio.id, projectId: task.projectId, taskId: task.id, user: ctx.user, action: "file", detail: `Attached ${d.filename}` });
  return { ok: true as const };
}

export async function deleteTaskAttachment(attachmentId: string) {
  const ctx = await requirePermission("projects.manage");
  const missing = fail("That file no longer exists.");
  if (!uuid.safeParse(attachmentId).success) return missing;
  const [row] = await db
    .select({ file: taskAttachments, projectId: projectTasks.projectId })
    .from(taskAttachments)
    .innerJoin(projectTasks, eq(taskAttachments.taskId, projectTasks.id))
    .where(and(eq(taskAttachments.studioId, ctx.studio.id), eq(projectTasks.studioId, ctx.studio.id), eq(taskAttachments.id, attachmentId)))
    .limit(1);
  if (!row) return missing;
  await db.delete(taskAttachments).where(and(eq(taskAttachments.studioId, ctx.studio.id), eq(taskAttachments.id, attachmentId)));
  await removeStoredFile(row.file.blobPathname);
  await logTaskActivity({ studioId: ctx.studio.id, projectId: row.projectId, taskId: row.file.taskId, user: ctx.user, action: "file", detail: `Removed ${row.file.filename}` });
  return { ok: true as const };
}

// ----- Phases -----

/**
 * Adds a phase of the studio's own, or changes a phase's planned dates. A stage's phase keeps the stage's name.
 * When the phase moved and holds dated tasks, the answer says by how many days and how many tasks, so the
 * screen can offer to move them too. Nothing inside the phase moves until the person says so.
 */
export async function savePhase(projectId: string, phaseId: string | null, input: unknown) {
  reindexSoon({ type: "task", projectId });
  const parsed = phaseSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await projectScope(projectId);
  if (!s) return noProject;
  const { ctx } = s;
  const d = parsed.data;
  const dates = { plannedStart: d.plannedStart || null, plannedEnd: d.plannedEnd || null };
  if (!phaseId) {
    const [{ last } = { last: 0 }] = await db.select({ last: max(projectPhases.sortOrder) }).from(projectPhases).where(and(eq(projectPhases.studioId, ctx.studio.id), eq(projectPhases.projectId, projectId)));
    const [row] = await db.insert(projectPhases).values({ studioId: ctx.studio.id, projectId, name: d.name, stage: null, ...dates, sortOrder: Number(last ?? 0) + 10 }).returning({ id: projectPhases.id });
    await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "phase.added", targetType: "project", targetId: projectId, meta: { name: d.name } });
    return { ok: true as const, id: row.id, movedDays: 0, tasksToMove: 0 };
  }
  const phase = uuid.safeParse(phaseId).success ? await getPhase(ctx.studio.id, phaseId) : null;
  if (!phase || phase.projectId !== projectId) return fail("That phase no longer exists.");
  await db
    .update(projectPhases)
    .set({ ...dates, ...(phase.stage ? {} : { name: d.name }) })
    .where(and(eq(projectPhases.studioId, ctx.studio.id), eq(projectPhases.id, phaseId)));
  const movedDays = phaseMovedBy(phase, dates);
  const tasks = movedDays ? await phaseTasks(ctx.studio.id, projectId) : [];
  return { ok: true as const, id: phaseId, movedDays, tasksToMove: shiftPhaseTasks(tasks, phaseId, movedDays).size };
}

const phaseTasks = (studioId: string, projectId: string) =>
  db
    .select({ id: projectTasks.id, startDate: projectTasks.startDate, dueDate: projectTasks.dueDate, dependsOnId: projectTasks.dependsOnId, phaseId: projectTasks.phaseId, done: projectTasks.done })
    .from(projectTasks)
    .where(and(eq(projectTasks.studioId, studioId), eq(projectTasks.projectId, projectId)));

/** Moves the open, dated tasks in a phase by a number of days, after the phase itself moved. */
export async function movePhaseTasks(phaseId: string, days: number) {
  const ctx = await requirePermission("projects.manage");
  const phase = uuid.safeParse(phaseId).success ? await getPhase(ctx.studio.id, phaseId) : null;
  if (!phase) return fail("That phase no longer exists.");
  if (!Number.isInteger(days) || Math.abs(days) > 1500) return fail("That is too far to move the tasks.");
  const changes = shiftPhaseTasks(await phaseTasks(ctx.studio.id, phase.projectId), phaseId, days);
  if (!changes.size) return { ok: true as const, moved: 0 };
  const now = new Date();
  const statements = [...changes].map(([id, d]) => db.update(projectTasks).set({ startDate: d.startDate, dueDate: d.dueDate, updatedAt: now }).where(mine(ctx, id)));
  await db.batch(statements as unknown as [BatchItem<"pg">, ...BatchItem<"pg">[]]);
  const words = `${Math.abs(days)} ${Math.abs(days) === 1 ? "day" : "days"} ${days > 0 ? "later" : "earlier"}`;
  for (const [id] of changes) await logTaskActivity({ studioId: ctx.studio.id, projectId: phase.projectId, taskId: id, user: ctx.user, action: "dates", detail: `Dates moved ${words} with the ${phase.name} phase` });
  return { ok: true as const, moved: changes.size };
}

/** Removes one of the studio's own phases. Its tasks stay on the project with no phase. A stage's phase cannot be removed. */
export async function deletePhase(phaseId: string) {
  const ctx = await requirePermission("projects.manage");
  const phase = uuid.safeParse(phaseId).success ? await getPhase(ctx.studio.id, phaseId) : null;
  if (!phase) return fail("That phase no longer exists.");
  if (phase.stage) return fail("A phase that stands for a project stage cannot be removed.");
  await db.delete(projectPhases).where(and(eq(projectPhases.studioId, ctx.studio.id), eq(projectPhases.id, phaseId)));
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "phase.deleted", targetType: "project", targetId: phase.projectId, meta: { name: phase.name } });
  return { ok: true as const };
}

// ----- Templates and copying -----

/** Adds a template's phases and tasks to a project. Anyone who can run projects can do this. */
export async function applyTemplate(projectId: string, templateId: string) {
  reindexSoon({ type: "task", projectId });
  const s = await projectScope(projectId);
  if (!s) return noProject;
  const { ctx, project } = s;
  const template = uuid.safeParse(templateId).success ? await getTemplate(ctx.studio.id, templateId) : null;
  if (!template) return fail("That template no longer exists.");
  if (!template.content.phases.some((p) => p.tasks.length)) return fail("That template has no tasks yet.");
  const added = await addTemplateToProject({ studioId: ctx.studio.id, user: ctx.user, project, content: template.content, source: "template", from: template.name });
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "task.template_applied", targetType: "project", targetId: projectId, meta: { template: template.name, added } });
  return { ok: true as const, added };
}

/** The project's phases and tasks in the shape a template is saved in. */
async function projectAsTemplate(studioId: string, project: { id: string; startDate: string | null; assignedTo: string | null }, onlyOpen: boolean) {
  const [phases, tasks] = await Promise.all([phaseRows(studioId, project.id), db.select().from(projectTasks).where(and(eq(projectTasks.studioId, studioId), eq(projectTasks.projectId, project.id))).orderBy(asc(projectTasks.dueDate), asc(projectTasks.createdAt))]);
  const kept = onlyOpen ? tasks.filter((t) => !t.done) : tasks;
  const steps = kept.length
    ? await db
        .select({ taskId: taskSubtasks.taskId, title: taskSubtasks.title })
        .from(taskSubtasks)
        .where(and(eq(taskSubtasks.studioId, studioId), inArray(taskSubtasks.taskId, kept.map((t) => t.id))))
        .orderBy(asc(taskSubtasks.sortOrder))
    : [];
  return toTemplate(
    phases,
    kept.map((t) => ({ title: t.title, notes: t.notes, startDate: t.startDate, dueDate: t.dueDate, priority: isPriority(t.priority) ? t.priority : "normal", assigneeId: t.ownerUserId, phaseId: t.phaseId, subtasks: steps.filter((x) => x.taskId === t.id).map((x) => x.title), tags: Array.isArray(t.tags) ? t.tags : [] })),
    { startDate: project.startDate, designerId: project.assignedTo },
  );
}

/** Saves a project's phases and tasks as a new studio template. For studio admins, who look after the templates. */
export async function saveProjectAsTemplate(projectId: string, input: unknown) {
  const parsed = templateNameSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await projectScope(projectId);
  if (!s) return noProject;
  const { ctx, project } = s;
  if (!canManageTemplates(actorOf(ctx))) return fail("Only a studio admin can save a template.");
  const content = await projectAsTemplate(ctx.studio.id, project, false);
  if (!content.phases.some((p) => p.tasks.length)) return fail("This project has no tasks to save yet.");
  const [row] = await db.insert(taskTemplates).values({ studioId: ctx.studio.id, name: parsed.data.name, description: `Saved from ${project.name}.`, content, createdBy: ctx.user.id }).returning({ id: taskTemplates.id });
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "task.template_saved", targetType: "project", targetId: projectId, meta: { name: parsed.data.name } });
  return { ok: true as const, id: row.id };
}

/** Copies another project's open tasks, with their checklists, onto this one. Dates keep their distance from each project's start. */
export async function copyTasksFromProject(projectId: string, sourceProjectId: string) {
  reindexSoon({ type: "task", projectId });
  const s = await projectScope(projectId);
  if (!s) return noProject;
  const { ctx, project } = s;
  const source = uuid.safeParse(sourceProjectId).success && sourceProjectId !== projectId ? await getProject(ctx.studio.id, sourceProjectId) : null;
  if (!source) return fail("Choose another project to copy from.");
  const content = await projectAsTemplate(ctx.studio.id, source.project, true);
  if (!content.phases.some((p) => p.tasks.length)) return fail("That project has no open tasks to copy.");
  const added = await addTemplateToProject({ studioId: ctx.studio.id, user: ctx.user, project, content, source: "copy", from: source.project.name });
  await audit({ studioId: ctx.studio.id, userId: ctx.user.id, action: "task.copied", targetType: "project", targetId: projectId, meta: { from: source.project.name, added } });
  return { ok: true as const, added };
}
