"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";
import { quickAddTask } from "@/app/(app)/projects/task-actions";
import type { TaskStatus } from "@/lib/tasks/model";
import { quickTaskSchema } from "@/lib/validation/tasks";
import { control, failureText, fieldError, smallButton } from "./task-bits";

/**
 * One line to add a task: type what needs doing and press Enter. Where it sits decides its phase or status. With
 * a list of projects it also asks which project and when it is due, for My Tasks.
 */
export function QuickAdd({ projectId, phaseId, status, assigneeId, label, projects, placeholder = "Add a task" }: { projectId?: string; phaseId?: string | null; status?: TaskStatus; assigneeId?: string; label: string; projects?: { id: string; name: string }[]; placeholder?: string }) {
  const router = useRouter();
  const id = useId();
  const [title, setTitle] = useState("");
  const [project, setProject] = useState(projectId ?? "");
  const [dueDate, setDueDate] = useState("");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [busy, setBusy] = useState(false);

  const check = (values: { title: string; projectId: string; dueDate: string }) => {
    const parsed = quickTaskSchema.safeParse({ ...values, phaseId: phaseId ?? "", status, assigneeId: assigneeId ?? "" });
    if (parsed.success) return { data: parsed.data, errors: {} as Record<string, string | undefined> };
    const found: Record<string, string | undefined> = {};
    for (const issue of parsed.error.issues) found[String(issue.path[0])] ??= issue.message;
    return { data: null, errors: found };
  };

  return (
    <form
      aria-label={label}
      noValidate
      className="grid gap-1.5"
      onSubmit={async (e) => {
        e.preventDefault();
        const checked = check({ title, projectId: project, dueDate });
        setErrors(checked.errors);
        if (!checked.data) return;
        setBusy(true);
        const result = await quickAddTask(checked.data).catch(() => null);
        setBusy(false);
        if (!result || !result.ok) return setErrors({ form: failureText(result) });
        setTitle("");
        setDueDate("");
        toast.success("Task added");
        router.refresh();
      }}
    >
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-[12rem] flex-[2]">
          <label htmlFor={`${id}-title`} className="sr-only">
            {label}
          </label>
          <input
            id={`${id}-title`}
            value={title}
            maxLength={200}
            placeholder={placeholder}
            autoComplete="off"
            className={control}
            aria-invalid={errors.title ? true : undefined}
            aria-describedby={errors.title ? `${id}-title-error` : undefined}
            onChange={(e) => {
              setTitle(e.target.value);
              // Once a message is showing it clears as soon as the text is long enough.
              if (errors.title) setErrors((prev) => ({ ...prev, title: check({ title: e.target.value, projectId: project, dueDate }).errors.title }));
            }}
            // Leaving the field empty is not a mistake yet. A title that is started and too short is.
            onBlur={() => setErrors((prev) => ({ ...prev, title: title.trim() ? check({ title, projectId: project, dueDate }).errors.title : undefined }))}
          />
        </div>
        {projects ? (
          <>
            <div className="min-w-[11rem] flex-1">
              <label htmlFor={`${id}-project`} className="sr-only">
                Project
              </label>
              <select id={`${id}-project`} value={project} className={control} aria-invalid={errors.projectId ? true : undefined} aria-describedby={errors.projectId ? `${id}-project-error` : undefined} onChange={(e) => { setProject(e.target.value); setErrors((prev) => ({ ...prev, projectId: undefined })); }}>
                <option value="">Choose a Project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="w-full sm:w-44">
              <label htmlFor={`${id}-due`} className="sr-only">
                Due Date
              </label>
              <input id={`${id}-due`} type="date" value={dueDate} className={control} aria-invalid={errors.dueDate ? true : undefined} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </>
        ) : null}
        <button type="submit" disabled={busy} className={smallButton}>
          {busy ? "Adding" : "Add Task"}
        </button>
      </div>
      {errors.title ? (
        <p id={`${id}-title-error`} role="alert" className={fieldError}>
          {errors.title}
        </p>
      ) : null}
      {errors.projectId ? (
        <p id={`${id}-project-error`} role="alert" className={fieldError}>
          {errors.projectId}
        </p>
      ) : null}
      {errors.dueDate || errors.form ? (
        <p role="alert" className={fieldError}>
          {errors.dueDate ?? errors.form}
        </p>
      ) : null}
    </form>
  );
}
