"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { upload } from "@vercel/blob/client";
import { Paperclip, Timer, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import {
  addSubtask,
  addTaskComment,
  addTaskLink,
  deleteSubtask,
  deleteTask,
  deleteTaskAttachment,
  deleteTaskComment,
  registerTaskAttachment,
  removeTaskLink,
  saveTask,
  setSubtaskDone,
  startTaskTimer,
} from "@/app/(app)/projects/task-actions";
import { applyServerErrors, fieldGrid, FieldLayoutProvider, FormError, genericFailure, SelectField, TextAreaField, TextField } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { ConfirmInline } from "@/components/ui/confirm-inline";
import { formatFileSize } from "@/lib/format";
import { linkTypeLabels, linkTypes, priorityLabels, statusLabels, taskPriorities, taskStatuses, type LinkChip, type LinkType, type PhaseView } from "@/lib/tasks/model";
import { checkTaskFile, commentSchema, linkSchema, subtaskSchema, taskFileTypes, taskFormSchema, type TaskFormInput } from "@/lib/validation/tasks";
import Link from "next/link";
import { control, failureText, fieldError, smallButton } from "./task-bits";

type Person = { id: string; name: string };

/** The whole task: what, who, when, where it sits, and what it comes after. */
export function TaskForm({ taskId, initial, team, phases, otherTasks }: { taskId: string; initial: TaskFormInput; team: Person[]; phases: PhaseView[]; otherTasks: { id: string; title: string }[] }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<TaskFormInput>({ resolver: zodResolver(taskFormSchema), mode: "onTouched", defaultValues: initial });
  const assigneeId = useWatch({ control: form.control, name: "assigneeId" });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await saveTask(taskId, values);
      if (!result.ok) {
        if ("fieldErrors" in result) applyServerErrors<TaskFormInput>(form.setError, result.fieldErrors);
        else setFormError(result.formError);
        return;
      }
      toast.success(result.shifted ? `Task saved. ${result.shifted} ${result.shifted === 1 ? "task that follows it" : "tasks that follow it"} moved too` : "Task saved");
      form.reset(values);
      router.refresh();
    } catch {
      setFormError(genericFailure);
    }
  });

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate aria-label="Task details" className="grid gap-4">
        {/* One tight grid: short fields two across, the task name and notes across both columns. */}
        <FieldLayoutProvider flow hints="tip">
          <div className={fieldGrid}>
            <TextField<TaskFormInput> name="title" label="Task" size="lg" maxLength={200} autoComplete="off" />
            <TextAreaField<TaskFormInput> name="notes" label="Notes" rows={4} className="min-h-24" hint="Anything that helps whoever picks this up" />
            <SelectField<TaskFormInput> name="assigneeId" label="Assignee" placeholder="Unassigned" allowEmpty options={[...team.map((p) => ({ value: p.id, label: p.name })), { value: "other", label: "Someone Outside the Team" }]} />
            {assigneeId === "other" ? <TextField<TaskFormInput> name="owner" label="Who Is Doing It" maxLength={80} autoComplete="off" hint="For example, Client or the electrician" /> : null}
            <SelectField<TaskFormInput> name="priority" label="Priority" placeholder="Choose" options={taskPriorities.map((p) => ({ value: p, label: priorityLabels[p] }))} />
            <TextField<TaskFormInput> name="startDate" label="Start Date" type="date" hint="Optional" />
            <TextField<TaskFormInput> name="dueDate" label="Due Date" type="date" />
            <SelectField<TaskFormInput> name="status" label="Status" placeholder="Choose" options={taskStatuses.map((s) => ({ value: s, label: statusLabels[s] }))} />
            <SelectField<TaskFormInput> name="phaseId" label="Phase" placeholder="No Phase" allowEmpty options={phases.map((p) => ({ value: p.id, label: p.current ? `${p.name} (Current Stage)` : p.name }))} />
            <SelectField<TaskFormInput> name="dependsOnId" label="Comes After" placeholder="Nothing" allowEmpty options={otherTasks.map((t) => ({ value: t.id, label: t.title }))} hint="When that task's due date moves, this one moves with it" />
            <TextField<TaskFormInput> name="tags" label="Tags" size="md" autoComplete="off" hint="Words separated by commas" />
          </div>
        </FieldLayoutProvider>
        <FormError message={formError} />
        <Button type="submit" className="justify-self-start pointer-coarse:h-11" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? "Saving" : "Save Task"}
        </Button>
      </form>
    </FormProvider>
  );
}

/** The checklist: steps ticked off one by one, with how far along it is. */
export function Checklist({ taskId, subtasks }: { taskId: string; subtasks: { id: string; title: string; done: boolean }[] }) {
  const router = useRouter();
  const id = useId();
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const done = subtasks.filter((s) => s.done).length;
  const act = async (key: string, action: () => Promise<{ ok: boolean; formError?: string }>) => {
    setPending(key);
    setError(null);
    const result = await action().catch(() => null);
    setPending(null);
    if (!result || !result.ok) return setError(failureText(result));
    router.refresh();
  };
  return (
    <div className="grid gap-4">
      {subtasks.length ? (
        <>
          <div className="flex items-center gap-3">
            <progress value={done} max={subtasks.length} aria-label="Checklist progress" className="h-2 w-full max-w-xs overflow-hidden rounded-full [&::-moz-progress-bar]:bg-sage [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-sage" />
            <span className="text-sm text-muted-foreground">
              {done} of {subtasks.length} done
            </span>
          </div>
          <ul aria-label="Checklist" className="grid gap-1">
            {subtasks.map((s) => (
              <li key={s.id} className="flex items-center gap-2">
                <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={s.done} disabled={pending === s.id} className="size-5 shrink-0 accent-[var(--foreground)]" onChange={() => act(s.id, () => setSubtaskDone(s.id, !s.done))} />
                  <span className={s.done ? "break-words text-muted-foreground line-through" : "break-words"}>{s.title}</span>
                </label>
                <button type="button" disabled={pending === s.id} className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground pointer-fine:size-8" onClick={() => act(s.id, () => deleteSubtask(s.id))}>
                  <X aria-hidden className="size-4" />
                  <span className="sr-only">Remove the step {s.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">No steps yet. Break the task into steps to tick off as you go.</p>
      )}
      <form
        aria-label="Add a checklist step"
        noValidate
        className="grid gap-1.5"
        onSubmit={async (e) => {
          e.preventDefault();
          const parsed = subtaskSchema.safeParse({ title });
          if (!parsed.success) return setError(parsed.error.issues[0].message);
          await act("new", () => addSubtask(taskId, parsed.data));
          setTitle("");
        }}
      >
        <div className="flex flex-wrap gap-2">
          <label htmlFor={id} className="sr-only">
            New Step
          </label>
          <input id={id} value={title} maxLength={200} placeholder="Add a step" autoComplete="off" className={`${control} min-w-[12rem] flex-1`} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} onChange={(e) => { setTitle(e.target.value); setError(null); }} onBlur={() => { const parsed = subtaskSchema.safeParse({ title }); if (title.trim() && !parsed.success) setError(parsed.error.issues[0].message); }} />
          <button type="submit" disabled={pending === "new"} className={smallButton}>
            Add Step
          </button>
        </div>
        {error ? (
          <p id={`${id}-error`} role="alert" className={fieldError}>
            {error}
          </p>
        ) : null}
      </form>
    </div>
  );
}

/** The records this task is about: an order line to chase, a selection item, a room, an invoice, a meeting or an email. */
export function TaskLinks({ taskId, links, options }: { taskId: string; links: LinkChip[]; options: Record<LinkType, { id: string; label: string }[]> }) {
  const router = useRouter();
  const id = useId();
  const available = linkTypes.filter((t) => options[t].length);
  const [type, setType] = useState<LinkType | "">(available[0] ?? "");
  const [targetId, setTargetId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="grid gap-4">
      {links.length ? (
        <ul aria-label="Linked records" className="flex flex-wrap gap-2">
          {links.map((link) => (
            <li key={link.id} className="inline-flex items-center gap-1 rounded-xl bg-background/70 py-0.5 pr-1 pl-2 ring-1 ring-foreground/10">
              <Link href={link.href} className="inline-flex min-h-11 items-center gap-2 rounded-md px-1.5 underline-offset-4 hover:underline pointer-fine:min-h-8">
                <span className="text-sm text-muted-foreground">{linkTypeLabels[link.type]}</span>
                <span className="text-sm font-medium break-words">{link.label}</span>
              </Link>
              <button
                type="button"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground pointer-fine:size-7"
                onClick={async () => {
                  const result = await removeTaskLink(link.id).catch(() => null);
                  if (!result || !result.ok) return setError(failureText(result));
                  router.refresh();
                }}
              >
                <X aria-hidden className="size-3.5" />
                <span className="sr-only">Remove the link to {link.label}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Not linked to anything yet. Link an order line to keep a supplier follow up beside the order it is about.</p>
      )}
      {available.length ? (
        <form
          aria-label="Link a record"
          noValidate
          className="grid gap-1.5"
          onSubmit={async (e) => {
            e.preventDefault();
            const parsed = linkSchema.safeParse({ targetType: type, targetId });
            if (!parsed.success) return setError(parsed.error.issues[0].message);
            setBusy(true);
            setError(null);
            const result = await addTaskLink(taskId, parsed.data).catch(() => null);
            setBusy(false);
            if (!result || !result.ok) return setError(failureText(result));
            setTargetId("");
            toast.success("Linked");
            router.refresh();
          }}
        >
          <div className="flex flex-wrap items-end gap-2">
            <label className="grid w-full gap-1 text-sm font-medium sm:w-44">
              Link To
              <select value={type} className={control} onChange={(e) => { setType(e.target.value as LinkType); setTargetId(""); setError(null); }}>
                {available.map((t) => (
                  <option key={t} value={t}>
                    {linkTypeLabels[t]}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor={id} className="sr-only">
              Record to Link
            </label>
            <select id={id} value={targetId} className={`${control} min-w-[12rem] flex-1`} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} onChange={(e) => { setTargetId(e.target.value); setError(null); }}>
              <option value="">Choose {type ? linkTypeLabels[type] : "a Record"}</option>
              {(type ? options[type] : []).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
            <button type="submit" disabled={busy} className={smallButton}>
              {busy ? "Linking" : "Add Link"}
            </button>
          </div>
          {error ? (
            <p id={`${id}-error`} role="alert" className={fieldError}>
              {error}
            </p>
          ) : null}
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">This project has no rooms, orders, invoices, meetings or emails to link yet.</p>
      )}
    </div>
  );
}

const safeName = (name: string) => name.normalize("NFKD").replace(/[^\w.\- ]+/g, "").trim().replace(/\s+/g, "-").slice(-120) || "file";

/** Files kept with the task in the studio's private store. */
export function TaskFiles({ taskId, projectId, uploadPrefix, files }: { taskId: string; projectId: string; uploadPrefix: string; files: { id: string; filename: string; sizeBytes: number }[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const attach = async (file: File) => {
    const problem = checkTaskFile(file);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      // Images and documents are checked by the upload service against their own lists of allowed types.
      const blob = await upload(`${uploadPrefix}tasks/${taskId}/${safeName(file.name)}`, file, { access: "private", handleUploadUrl: "/api/uploads", clientPayload: taskFileTypes[file.type] === "image" ? `${projectId}|image` : projectId, contentType: file.type });
      const result = await registerTaskAttachment({ taskId, pathname: blob.pathname, filename: file.name.slice(0, 200), contentType: file.type, sizeBytes: file.size });
      if (!result.ok) setError(failureText(result));
      else {
        toast.success("File attached");
        router.refresh();
      }
    } catch {
      setError("That file could not be uploaded. Check your connection and try again.");
    }
    setBusy(false);
    if (input.current) input.current.value = "";
  };

  return (
    <div className="grid gap-4">
      {files.length ? (
        <ul aria-label="Attached files" className="grid gap-2">
          {files.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-background/70 px-4 py-2 ring-1 ring-foreground/[0.06]">
              <a href={`/api/tasks/attachments/${f.id}`} download className="inline-flex min-h-11 min-w-0 items-center gap-2 font-medium break-all underline-offset-4 hover:underline pointer-fine:min-h-8">
                <Paperclip aria-hidden className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.7} />
                {f.filename}
              </a>
              <span className="flex items-center gap-4 text-sm text-muted-foreground">
                {formatFileSize(f.sizeBytes)}
                <ConfirmInline
                  label="Remove"
                  ariaLabel={`Remove the file ${f.filename}`}
                  confirmLabel="Remove the File"
                  keepLabel="Keep the File"
                  onConfirm={async () => {
                    const result = await deleteTaskAttachment(f.id).catch(() => null);
                    if (!result || !result.ok) return setError(failureText(result));
                    router.refresh();
                  }}
                />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No files yet.</p>
      )}
      <div className="grid gap-1.5">
        <label className="grid gap-1 text-sm font-medium">
          Attach a File
          <input ref={input} type="file" disabled={busy} accept={Object.keys(taskFileTypes).join(",")} className="block w-full text-sm file:mr-3 file:h-11 file:cursor-pointer file:rounded-md file:border-0 file:bg-muted file:px-4 file:text-sm file:font-medium pointer-fine:file:h-10" aria-describedby="task-file-hint" onChange={(e) => e.target.files?.[0] && attach(e.target.files[0])} />
        </label>
        <p id="task-file-hint" className="text-[13px] text-muted-foreground">
          {busy ? "Uploading" : "PDF, Word or text up to 25 MB, or a JPEG, PNG or WebP image up to 15 MB. Only your studio can open it."}
        </p>
        {error ? (
          <p role="alert" className={fieldError}>
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Comments on the task. Naming a team member with an @ sign puts the comment in their inbox. */
export function TaskComments({ taskId, comments, team, userId, canDeleteAny }: { taskId: string; comments: { id: string; authorId: string | null; authorName: string; body: string; when: string }[]; team: Person[]; userId: string; canDeleteAny: boolean }) {
  const router = useRouter();
  const id = useId();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div id="comments" className="grid scroll-mt-32 gap-5">
      {comments.length ? (
        <ol aria-label="Comments" className="grid gap-3">
          {comments.map((c) => (
            <li key={c.id} className="rounded-xl bg-background/70 px-4 py-3 ring-1 ring-foreground/[0.06]">
              <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
                <span className="font-semibold">{c.authorName}</span>
                <span className="text-muted-foreground">{c.when}</span>
              </p>
              <p className="mt-1.5 break-words whitespace-pre-wrap">{c.body}</p>
              {c.authorId === userId || canDeleteAny ? (
                <div className="mt-1">
                  <ConfirmInline
                    label="Delete"
                    ariaLabel={`Delete the comment by ${c.authorName}`}
                    confirmLabel="Delete the Comment"
                    keepLabel="Keep the Comment"
                    onConfirm={async () => {
                      const result = await deleteTaskComment(c.id).catch(() => null);
                      if (!result || !result.ok) return setError(failureText(result));
                      router.refresh();
                    }}
                  />
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">No comments yet.</p>
      )}
      <form
        aria-label="Add a comment"
        noValidate
        className="grid gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const parsed = commentSchema.safeParse({ body });
          if (!parsed.success) return setError(parsed.error.issues[0].message);
          setBusy(true);
          setError(null);
          const result = await addTaskComment(taskId, parsed.data).catch(() => null);
          setBusy(false);
          if (!result || !result.ok) return setError(failureText(result));
          setBody("");
          toast.success(result.mentioned ? `Comment added. ${result.mentioned === 1 ? "1 person was" : `${result.mentioned} people were`} told` : "Comment added");
          router.refresh();
        }}
      >
        <label htmlFor={id} className="text-sm font-medium">
          New Comment
        </label>
        <textarea id={id} value={body} rows={3} maxLength={4000} className="min-h-24 w-full rounded-md border border-input bg-card px-3.5 py-2.5 text-sm aria-invalid:border-destructive" aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : `${id}-hint`} onChange={(e) => { setBody(e.target.value); setError(null); }} />
        <p id={`${id}-hint`} className="text-[13px] text-muted-foreground">
          Type @ and a team member&rsquo;s name, or choose them below, and the comment goes to their inbox.
        </p>
        {error ? (
          <p id={`${id}-error`} role="alert" className={fieldError}>
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid w-full gap-1 text-sm font-medium sm:w-56">
            Mention Someone
            <select
              value=""
              className={control}
              onChange={(e) => {
                const person = team.find((p) => p.id === e.target.value);
                if (person) setBody((text) => `${text}${text && !/\s$/.test(text) ? " " : ""}@${person.name} `);
              }}
            >
              <option value="">Choose a Team Member</option>
              {team.filter((p) => p.id !== userId).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={busy} className={smallButton}>
            {busy ? "Adding" : "Add Comment"}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Start the project timer for this task, and delete the task. */
export function TaskSideActions({ taskId, projectId, title }: { taskId: string; projectId: string; title: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <button
          type="button"
          disabled={busy}
          className={`${smallButton} justify-self-start`}
          onClick={async () => {
            setBusy(true);
            setError(null);
            const result = await startTaskTimer(taskId).catch(() => null);
            setBusy(false);
            if (!result || !result.ok) return setError(failureText(result));
            toast.success("Timer started");
            router.refresh();
          }}
        >
          <Timer aria-hidden className="size-4" strokeWidth={1.7} />
          {busy ? "Starting" : "Start Timer"}
        </button>
        <p className="text-[13px] text-muted-foreground">
          Starts your timer on this project with the task as the note. Stop it on the{" "}
          <Link href={`/projects/${projectId}/time`} className="underline underline-offset-4">
            Time tab
          </Link>
          .
        </p>
      </div>
      {error ? (
        <p role="alert" className={fieldError}>
          {error}
        </p>
      ) : null}
      <ConfirmInline
        label="Delete Task"
        ariaLabel={`Delete task: ${title}`}
        confirmLabel="Delete the Task"
        keepLabel="Keep the Task"
        message="Its checklist, comments, files and history go with it."
        triggerClassName="text-destructive"
        onConfirm={async () => {
          const result = await deleteTask(taskId).catch(() => null);
          if (!result || !result.ok) return setError(failureText(result));
          toast.success("Task deleted");
          router.push(`/projects/${projectId}/tasks`);
          router.refresh();
        }}
      />
    </div>
  );
}
