"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";
import { addTask, deleteTask, setTaskDone } from "@/app/(app)/projects/task-actions";
import { FormError, genericFailure } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { ConfirmInline } from "@/components/ui/confirm-inline";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Pill } from "@/components/ui/panel";
import { cn } from "@/lib/utils";
import { taskSchema } from "@/lib/validation/assistants";

export type TaskRow = { id: string; title: string; owner: string | null; due: string | null; overdue: boolean; done: boolean; fromMeeting: boolean };

/** Adds a task by hand. */
export function AddTaskForm({ projectId }: { projectId: string }) {
  const router = useRouter();
  const id = useId();
  const [title, setTitle] = useState("");
  const [owner, setOwner] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);
  // The same check the server makes, shown under the field as it is left and again on Add Task.
  const titleProblem = (value: string) => {
    const result = taskSchema.shape.title.safeParse(value);
    return result.success ? null : (result.error.issues[0]?.message ?? "Say what needs doing");
  };

  return (
    <form
      aria-label="Add task"
      noValidate
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        const checked = taskSchema.safeParse({ title, owner, dueDate });
        if (!checked.success) {
          const fields = checked.error.issues.map((i) => ({ name: String(i.path[0]), message: i.message }));
          setTitleError(fields.find((f) => f.name === "title")?.message ?? null);
          setError(fields.find((f) => f.name !== "title")?.message ?? null);
          document.getElementById(`${id}-${fields[0]?.name === "dueDate" ? "due" : (fields[0]?.name ?? "title")}`)?.focus();
          return;
        }
        setBusy(true);
        setTitleError(null);
        const result = await addTask(projectId, { title, owner, dueDate }).catch(() => null);
        setBusy(false);
        if (!result) return setError(genericFailure);
        if (!result.ok) {
          if ("fieldErrors" in result && result.fieldErrors) {
            setTitleError(result.fieldErrors.title?.[0] ?? null);
            setError(result.fieldErrors.dueDate?.[0] ?? result.fieldErrors.owner?.[0] ?? null);
          } else if ("formError" in result) setError(result.formError);
          return;
        }
        setTitle("");
        setOwner("");
        setDueDate("");
        toast.success("Task added");
        router.refresh();
      }}
    >
      <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-title`}>Task</Label>
          <Input
            id={`${id}-title`}
            value={title}
            maxLength={200}
            autoComplete="off"
            placeholder="What needs doing"
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? `${id}-title-error` : undefined}
            onChange={(e) => {
              setTitle(e.target.value);
              if (titleError) setTitleError(titleProblem(e.target.value));
            }}
            // Leaving the field empty is not a mistake yet. A title that is started and too short is.
            onBlur={() => setTitleError(title.trim() ? titleProblem(title) : null)}
          />
          {titleError ? (
            <p id={`${id}-title-error`} role="alert" className="text-[13px] font-medium text-destructive">
              {titleError}
            </p>
          ) : null}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-owner`}>Owner</Label>
          <Input id={`${id}-owner`} value={owner} maxLength={80} autoComplete="off" placeholder="Who is doing it" onChange={(e) => setOwner(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-due`}>Due Date</Label>
          <Input id={`${id}-due`} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </div>
      </div>
      <FormError message={error} />
      <Button type="submit" className="justify-self-start pointer-coarse:h-11" disabled={busy}>
        {busy ? "Adding" : "Add Task"}
      </Button>
    </form>
  );
}

/** A project's tasks: tick one off, bring it back, or delete it. */
export function TaskList({ tasks, label }: { tasks: TaskRow[]; label: string }) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggle = async (task: TaskRow) => {
    setPending(task.id);
    setError(null);
    const result = await setTaskDone(task.id, !task.done).catch(() => null);
    setPending(null);
    if (!result || !result.ok) return setError(result && "formError" in result ? result.formError : genericFailure);
    router.refresh();
  };

  return (
    <>
      <ul aria-label={label} className="divide-y divide-border/70">
        {tasks.map((task) => (
          <li key={task.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-6 py-3 sm:px-8">
            <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
              <input type="checkbox" checked={task.done} disabled={pending === task.id} aria-label={`${task.done ? "Done" : "Mark done"}: ${task.title}`} className="size-5 shrink-0 accent-[var(--foreground)]" onChange={() => toggle(task)} />
              <span className="min-w-0">
                <span className={cn("block font-medium break-words", task.done && "text-muted-foreground line-through")}>{task.title}</span>
                <span className="block text-sm text-muted-foreground">{[task.owner ?? "No owner", task.due ? `due ${task.due}` : "no due date", task.fromMeeting ? "from a meeting" : null].filter(Boolean).join(", ")}</span>
              </span>
            </label>
            {task.overdue && !task.done ? <Pill tone="warn">Overdue</Pill> : null}
            <ConfirmInline
              label="Delete"
              ariaLabel={`Delete task: ${task.title}`}
              confirmLabel="Delete the Task"
              keepLabel="Keep the Task"
              onConfirm={async () => {
                const result = await deleteTask(task.id).catch(() => null);
                if (!result || !result.ok) return setError(result && "formError" in result ? result.formError : genericFailure);
                router.refresh();
              }}
            />
          </li>
        ))}
      </ul>
      {error ? (
        <div className="px-6 pb-4 sm:px-8">
          <FormError message={error} />
        </div>
      ) : null}
    </>
  );
}
