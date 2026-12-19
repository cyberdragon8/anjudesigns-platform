"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { toast } from "sonner";
import { deleteTemplate, saveTemplate } from "@/app/(app)/settings/project-templates/actions";
import { Button } from "@/components/ui/button";
import { ConfirmInline } from "@/components/ui/confirm-inline";
import { parseTags, priorityLabels, taskPriorities, type TaskPriority } from "@/lib/tasks/model";
import { stages, type Stage } from "@/lib/validation/projects";
import { templateSchema, type TemplateContent, type TemplatePhase, type TemplateTask } from "@/lib/validation/tasks";
import { control, failureText, fieldError, smallButton } from "./task-bits";

type Person = { id: string; name: string };
type Errors = Record<string, string>;

const blankTask: TemplateTask = { title: "", notes: "", anchor: "phase", offsetDays: 7, durationDays: 0, priority: "normal", assignee: { kind: "designer" }, subtasks: [], tags: [] };
const blankPhase: TemplatePhase = { name: "", stage: null, startOffsetDays: null, lengthDays: null, tasks: [] };

/** Reads every problem with a template, keyed by where it is, such as "content.phases.0.tasks.1.title". */
function check(values: { name: string; description: string; content: TemplateContent }) {
  const parsed = templateSchema.safeParse(values);
  if (parsed.success) return { data: parsed.data, errors: {} as Errors };
  const errors: Errors = {};
  for (const issue of parsed.error.issues) errors[issue.path.join(".")] ??= issue.message;
  return { data: null, errors };
}

/** A whole number of days, or empty. Anything else typed is ignored. */
function DaysField({ label, value, onChange, error, allowEmpty, hint }: { label: string; value: number | null; onChange: (value: number | null) => void; error?: string; allowEmpty?: boolean; hint?: string }) {
  const id = useId();
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        inputMode="numeric"
        value={value ?? ""}
        placeholder={allowEmpty ? "No date" : undefined}
        autoComplete="off"
        className={control}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        onChange={(e) => {
          const text = e.target.value.trim();
          if (text === "") return onChange(allowEmpty ? null : 0);
          if (/^\d{1,4}$/.test(text)) onChange(Number(text));
        }}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className={fieldError}>
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[13px] text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function TextInput({ label, value, onChange, error, maxLength, placeholder, hint }: { label: string; value: string; onChange: (value: string) => void; error?: string; maxLength: number; placeholder?: string; hint?: string }) {
  const id = useId();
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input id={id} value={value} maxLength={maxLength} placeholder={placeholder} autoComplete="off" className={control} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined} onChange={(e) => onChange(e.target.value)} />
      {error ? (
        <p id={`${id}-error`} role="alert" className={fieldError}>
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[13px] text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Edits a project template: its name, its phases, and the tasks in each phase with dates counted in days from the
 * project start or from the start of the phase.
 */
export function TemplateEditor({ templateId, initial, team }: { templateId: string | null; initial: { name: string; description: string; content: TemplateContent }; team: Person[] }) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [phases, setPhases] = useState<TemplatePhase[]>(initial.content.phases);
  const [tried, setTried] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Checklists and tags are kept as typed, blank lines and all, and tidied into lists when the template is checked.
  const values = useMemo(() => ({ name, description, content: { phases: phases.map((p) => ({ ...p, tasks: p.tasks.map((t) => ({ ...t, subtasks: t.subtasks.map((step) => step.trim()).filter(Boolean), tags: parseTags(t.tags.join(",")) })) })) } }), [name, description, phases]);
  // Problems show after the first try to save, then clear as each one is put right.
  const errors = useMemo(() => (tried ? check(values).errors : {}), [tried, values]);

  const setPhase = (index: number, change: Partial<TemplatePhase>) => setPhases((all) => all.map((p, i) => (i === index ? { ...p, ...change } : p)));
  const setTask = (phase: number, index: number, change: Partial<TemplateTask>) => setPhases((all) => all.map((p, i) => (i === phase ? { ...p, tasks: p.tasks.map((t, j) => (j === index ? { ...t, ...change } : t)) } : p)));
  const usedStages = new Set(phases.flatMap((p) => (p.stage ? [p.stage] : [])));

  return (
    <form
      aria-label="Project template"
      noValidate
      className="grid max-w-4xl gap-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setTried(true);
        setFormError(null);
        const checked = check(values);
        if (!checked.data) return setFormError("Some details need fixing. Each one is marked below.");
        setBusy(true);
        const result = await saveTemplate(templateId, checked.data).catch(() => null);
        setBusy(false);
        if (!result || !result.ok) return setFormError(failureText(result));
        toast.success("Template saved");
        router.push("/settings/project-templates");
        router.refresh();
      }}
    >
      <fieldset className="grid min-w-0 gap-5 rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-8">
        <legend className="float-left w-full font-heading text-[1.75rem] leading-tight">Template</legend>
        <TextInput label="Template Name" value={name} onChange={setName} maxLength={80} error={errors.name} placeholder="For example, Kitchen Renovation" />
        <TextInput label="Description" value={description} onChange={setDescription} maxLength={300} error={errors.description} hint="A line to help the team choose the right template" />
      </fieldset>

      {errors["content.phases"] ? (
        <p role="alert" className={fieldError}>
          {errors["content.phases"]}
        </p>
      ) : null}

      {phases.map((phase, pi) => {
        const at = `content.phases.${pi}`;
        const title = phase.name || `Phase ${pi + 1}`;
        return (
          <fieldset key={pi} className="grid min-w-0 gap-5 rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-8">
            <legend className="float-left flex w-full flex-wrap items-center justify-between gap-3 font-heading text-[1.5rem] leading-tight">
              {title}
              <button type="button" className="inline-flex min-h-11 items-center gap-2 font-sans text-sm text-destructive underline-offset-4 hover:underline pointer-fine:min-h-0" onClick={() => setPhases((all) => all.filter((_, i) => i !== pi))}>
                <Trash2 aria-hidden className="size-4" strokeWidth={1.7} />
                Remove Phase<span className="sr-only"> {title}</span>
              </button>
            </legend>
            <div className="grid gap-5 sm:grid-cols-2">
              <TextInput label="Phase Name" value={phase.name} onChange={(v) => setPhase(pi, { name: v })} maxLength={60} error={errors[`${at}.name`]} />
              <div className="grid gap-1">
                <label htmlFor={`stage-${pi}`} className="text-sm font-medium">
                  Stands for the Stage
                </label>
                <select
                  id={`stage-${pi}`}
                  value={phase.stage ?? ""}
                  className={control}
                  onChange={(e) => {
                    const stage = (e.target.value || null) as Stage | null;
                    // Choosing a stage names the phase after it when the phase has no name yet.
                    setPhase(pi, { stage, ...(stage && !phase.name ? { name: stages.find((s) => s.value === stage)!.label } : {}) });
                  }}
                >
                  <option value="">None, a Phase of Our Own</option>
                  {stages.map((s) => (
                    <option key={s.value} value={s.value} disabled={usedStages.has(s.value) && phase.stage !== s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <DaysField label="Starts, in Days After the Project Starts" value={phase.startOffsetDays} onChange={(v) => setPhase(pi, { startOffsetDays: v })} allowEmpty error={errors[`${at}.startOffsetDays`]} hint="Leave empty for a phase with no planned dates" />
              <DaysField label="Runs For, in Days" value={phase.lengthDays} onChange={(v) => setPhase(pi, { lengthDays: v })} allowEmpty error={errors[`${at}.lengthDays`]} />
            </div>

            <ol aria-label={`Tasks in ${title}`} className="grid gap-4">
              {phase.tasks.map((task, ti) => {
                const key = `${at}.tasks.${ti}`;
                const taskTitle = task.title || `Task ${ti + 1}`;
                return (
                  <li key={ti} className="grid gap-4 rounded-xl bg-background/70 p-4 ring-1 ring-foreground/[0.06]">
                    <TextInput label="Task" value={task.title} onChange={(v) => setTask(pi, ti, { title: v })} maxLength={200} error={errors[`${key}.title`]} />
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <DaysField label="Due, in Days" value={task.offsetDays} onChange={(v) => setTask(pi, ti, { offsetDays: v })} allowEmpty error={errors[`${key}.offsetDays`]} />
                      <div className="grid gap-1">
                        <label htmlFor={`anchor-${pi}-${ti}`} className="text-sm font-medium">
                          Counted From
                        </label>
                        <select id={`anchor-${pi}-${ti}`} value={task.anchor} className={control} onChange={(e) => setTask(pi, ti, { anchor: e.target.value as TemplateTask["anchor"] })}>
                          <option value="phase">The Start of the Phase</option>
                          <option value="project">The Start of the Project</option>
                        </select>
                      </div>
                      <DaysField label="Takes, in Days" value={task.durationDays} onChange={(v) => setTask(pi, ti, { durationDays: v ?? 0 })} error={errors[`${key}.durationDays`]} hint="0 for a single day" />
                      <div className="grid gap-1">
                        <label htmlFor={`priority-${pi}-${ti}`} className="text-sm font-medium">
                          Priority
                        </label>
                        <select id={`priority-${pi}-${ti}`} value={task.priority} className={control} onChange={(e) => setTask(pi, ti, { priority: e.target.value as TaskPriority })}>
                          {taskPriorities.map((p) => (
                            <option key={p} value={p}>
                              {priorityLabels[p]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="grid gap-1">
                        <label htmlFor={`assignee-${pi}-${ti}`} className="text-sm font-medium">
                          Assigned To
                        </label>
                        <select
                          id={`assignee-${pi}-${ti}`}
                          value={task.assignee.kind === "person" ? task.assignee.userId : task.assignee.kind}
                          className={control}
                          onChange={(e) => setTask(pi, ti, { assignee: e.target.value === "designer" ? { kind: "designer" } : e.target.value === "none" ? { kind: "none" } : { kind: "person", userId: e.target.value } })}
                        >
                          <option value="designer">The Project Designer</option>
                          <option value="none">Nobody</option>
                          {team.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <TextInput label="Tags" value={task.tags.join(", ")} onChange={(v) => setTask(pi, ti, { tags: v.split(",").map((tag) => tag.trimStart()) })} maxLength={300} hint="Words separated by commas" error={errors[`${key}.tags`]} />
                    </div>
                    <div className="grid gap-1">
                      <label htmlFor={`steps-${pi}-${ti}`} className="text-sm font-medium">
                        Checklist
                      </label>
                      <textarea id={`steps-${pi}-${ti}`} rows={3} value={task.subtasks.join("\n")} className="min-h-20 w-full rounded-md border border-input bg-card px-3.5 py-2.5 text-sm" aria-describedby={`steps-${pi}-${ti}-hint`} onChange={(e) => setTask(pi, ti, { subtasks: e.target.value.split("\n").slice(0, 30) })} />
                      <p id={`steps-${pi}-${ti}-hint`} className="text-[13px] text-muted-foreground">
                        One step per line
                      </p>
                    </div>
                    <button type="button" className="inline-flex min-h-11 items-center gap-2 justify-self-start text-sm text-destructive underline-offset-4 hover:underline pointer-fine:min-h-0" onClick={() => setPhase(pi, { tasks: phase.tasks.filter((_, j) => j !== ti) })}>
                      <Trash2 aria-hidden className="size-4" strokeWidth={1.7} />
                      Remove Task<span className="sr-only"> {taskTitle}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {errors[`${at}.tasks`] ? (
              <p role="alert" className={fieldError}>
                {errors[`${at}.tasks`]}
              </p>
            ) : null}
            <button type="button" className={`${smallButton} justify-self-start`} onClick={() => setPhase(pi, { tasks: [...phase.tasks, { ...blankTask }] })}>
              <Plus aria-hidden className="size-4" />
              Add a Task<span className="sr-only"> to {title}</span>
            </button>
          </fieldset>
        );
      })}

      <button type="button" className={`${smallButton} justify-self-start`} onClick={() => setPhases((all) => [...all, { ...blankPhase }])}>
        <Plus aria-hidden className="size-4" />
        Add a Phase
      </button>

      {formError ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {formError}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? "Saving" : "Save Template"}
        </Button>
        <button type="button" className="inline-flex min-h-11 items-center text-sm underline underline-offset-4" onClick={() => router.push("/settings/project-templates")}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Removes a template from the list, after asking once more. */
export function RemoveTemplate({ templateId, name }: { templateId: string; name: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <ConfirmInline
        label="Remove"
        ariaLabel={`Remove the template ${name}`}
        confirmLabel="Remove the Template"
        keepLabel="Keep the Template"
        message="Projects already started from it keep their tasks."
        onConfirm={async () => {
          const result = await deleteTemplate(templateId).catch(() => null);
          if (!result || !result.ok) return setError(failureText(result));
          toast.success("Template removed");
          router.refresh();
        }}
      />
      {error ? (
        <p role="alert" className={fieldError}>
          {error}
        </p>
      ) : null}
    </>
  );
}
