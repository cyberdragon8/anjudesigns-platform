import { z } from "zod";
import { isIsoDate, linkTypes, taskPriorities, taskStatuses } from "@/lib/tasks/model";
import { stages, type Stage } from "./projects";

// Forms for tasks, phases and project templates. Checked in the browser as the form is filled in, and again on
// the server with the same rules.

const dateText = z
  .string()
  .trim()
  .refine((v) => v === "" || isIsoDate(v), "Enter a valid date");
const optionalId = z
  .string()
  .trim()
  .refine((v) => v === "" || z.uuid().safeParse(v).success, "Choose from the list");
const title = z.string().trim().min(2, "Say what needs doing").max(200, "Keep the task under 200 characters");
const startBeforeDue = (v: { startDate?: string; dueDate?: string }) => !v.startDate || !v.dueDate || v.startDate <= v.dueDate;
const startBeforeDueMessage = { message: "The start date must be on or before the due date", path: ["startDate"] };

const taskFields = {
  title,
  notes: z.string().trim().max(5000, "Keep the notes under 5,000 characters"),
  // A team member's id, "other" for someone outside the team (named in owner), or empty for nobody.
  assigneeId: z.string().trim().max(100),
  owner: z.string().trim().max(80, "Keep the name under 80 characters"),
  startDate: dateText,
  dueDate: dateText,
  priority: z.enum(taskPriorities, "Choose a priority"),
  status: z.enum(taskStatuses, "Choose a status"),
  phaseId: optionalId,
  // Typed as words separated by commas.
  tags: z.string().trim().max(400, "Keep the tags under 400 characters"),
  dependsOnId: optionalId,
};

export const taskFormSchema = z.object(taskFields).refine(startBeforeDue, startBeforeDueMessage);
export type TaskFormInput = z.infer<typeof taskFormSchema>;
export const emptyTask: TaskFormInput = { title: "", notes: "", assigneeId: "", owner: "", startDate: "", dueDate: "", priority: "normal", status: "todo", phaseId: "", tags: "", dependsOnId: "" };

/** The quick add row: a title is enough, everything else is optional. */
export const quickTaskSchema = z.object({
  title,
  projectId: z.uuid("Choose a project"),
  dueDate: dateText,
  phaseId: optionalId,
  status: z.enum(taskStatuses).optional(),
  assigneeId: z.string().trim().max(100),
});
export type QuickTaskInput = z.infer<typeof quickTaskSchema>;

/** A change to some fields of one task, from inline editing, the board or the timeline. */
export const taskPatchSchema = z
  .object({
    title: title.optional(),
    assigneeId: z.string().trim().max(100).optional(),
    startDate: dateText.optional(),
    dueDate: dateText.optional(),
    priority: z.enum(taskPriorities).optional(),
    status: z.enum(taskStatuses).optional(),
    phaseId: optionalId.optional(),
    dependsOnId: optionalId.optional(),
  })
  .refine(startBeforeDue, startBeforeDueMessage);
export type TaskPatchInput = z.infer<typeof taskPatchSchema>;

export const bulkActions = ["assign", "due", "phase", "done"] as const;
export const bulkSchema = z.object({
  taskIds: z.array(z.uuid()).min(1, "Tick at least one task").max(300),
  action: z.enum(bulkActions),
  assigneeId: z.string().trim().max(100),
  dueDate: dateText,
  phaseId: optionalId,
});
export type BulkInput = z.infer<typeof bulkSchema>;

export const boardMoveSchema = z.object({ taskId: z.uuid(), status: z.enum(taskStatuses), index: z.number().int().min(0).max(5000) });

export const subtaskSchema = z.object({ title: z.string().trim().min(1, "Write the step").max(200, "Keep the step under 200 characters") });

export const commentSchema = z.object({ body: z.string().trim().min(1, "Write a comment").max(4000, "Keep the comment under 4,000 characters") });
export type CommentInput = z.infer<typeof commentSchema>;

export const linkSchema = z.object({ targetType: z.enum(linkTypes, "Choose what to link"), targetId: z.uuid("Choose what to link") });

export const TASK_FILE_MAX_BYTES = 25 * 1024 * 1024;
export const TASK_IMAGE_MAX_BYTES = 15 * 1024 * 1024;
/** The kinds of file a task can hold: the same documents and images the rest of a project takes. */
export const taskFileTypes: Record<string, "document" | "image"> = {
  "application/pdf": "document",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "document",
  "text/plain": "document",
  "text/markdown": "document",
  "image/jpeg": "image",
  "image/png": "image",
  "image/webp": "image",
};
export function checkTaskFile(file: { type: string; size: number }): string | null {
  if (!taskFileTypes[file.type]) return "Attach a PDF, Word (.docx), text file, JPEG, PNG or WebP image";
  // The upload service takes images up to 15 MB and documents up to 25 MB.
  if (taskFileTypes[file.type] === "image" && file.size > TASK_IMAGE_MAX_BYTES) return "That image is larger than 15 MB";
  if (file.size > TASK_FILE_MAX_BYTES) return "That file is larger than 25 MB";
  if (file.size === 0) return "That file is empty";
  return null;
}
export const attachmentSchema = z.object({
  taskId: z.uuid(),
  pathname: z.string().min(1).max(600),
  filename: z.string().trim().min(1).max(200),
  contentType: z.string().refine((t) => Boolean(taskFileTypes[t]), "Unsupported file type"),
  sizeBytes: z.number().int().positive().max(TASK_FILE_MAX_BYTES),
});

export const phaseSchema = z
  .object({
    name: z.string().trim().min(2, "Give the phase a name").max(60, "Keep the name under 60 characters"),
    plannedStart: dateText,
    plannedEnd: dateText,
  })
  .refine((v) => !v.plannedStart || !v.plannedEnd || v.plannedStart <= v.plannedEnd, { message: "The start must be on or before the end", path: ["plannedStart"] });
export type PhaseInput = z.infer<typeof phaseSchema>;

// ----- Project templates -----

const stageValues = stages.map((s) => s.value) as [Stage, ...Stage[]];
const days = (max: number, message: string) => z.number({ error: message }).int(message).min(0, message).max(max, message);

export const templateAssigneeSchema = z.discriminatedUnion("kind", [z.object({ kind: z.literal("designer") }), z.object({ kind: z.literal("person"), userId: z.string().min(1).max(100) }), z.object({ kind: z.literal("none") })]);

export const templateTaskSchema = z.object({
  title,
  notes: z.string().trim().max(2000, "Keep the notes under 2,000 characters"),
  // What the due date counts from: the day the project starts, or the day its phase starts.
  anchor: z.enum(["project", "phase"]),
  // Days from the anchor to the due date. Empty means the task gets no dates.
  offsetDays: days(1500, "Enter whole days from 0 to 1,500").nullable(),
  // How many days before the due date the task starts. 0 means a single day.
  durationDays: days(365, "Enter whole days from 0 to 365"),
  priority: z.enum(taskPriorities),
  assignee: templateAssigneeSchema,
  subtasks: z.array(z.string().trim().min(1).max(200)).max(30),
  tags: z.array(z.string().trim().min(1).max(30)).max(10),
});
export type TemplateTask = z.infer<typeof templateTaskSchema>;

export const templatePhaseSchema = z.object({
  name: z.string().trim().min(2, "Give the phase a name").max(60, "Keep the name under 60 characters"),
  // The project stage this phase stands for, or null for a phase of the studio's own.
  stage: z.enum(stageValues).nullable(),
  // Days from the project start to the start of the phase, and how long it runs. Empty leaves the phase undated.
  startOffsetDays: days(1500, "Enter whole days from 0 to 1,500").nullable(),
  lengthDays: days(1500, "Enter whole days from 0 to 1,500").nullable(),
  tasks: z.array(templateTaskSchema).max(80, "A phase can hold up to 80 tasks"),
});
export type TemplatePhase = z.infer<typeof templatePhaseSchema>;

export const templateContentSchema = z.object({ phases: z.array(templatePhaseSchema).min(1, "Add at least one phase").max(30, "A template can hold up to 30 phases") });
export type TemplateContent = z.infer<typeof templateContentSchema>;

export const templateSchema = z.object({
  name: z.string().trim().min(2, "Give the template a name").max(80, "Keep the name under 80 characters"),
  description: z.string().trim().max(300, "Keep the description under 300 characters"),
  content: templateContentSchema,
});
export type TemplateInput = z.infer<typeof templateSchema>;

export const templateNameSchema = z.object({ name: templateSchema.shape.name });
