"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";
import { applyTemplate, copyTasksFromProject, saveProjectAsTemplate } from "@/app/(app)/projects/task-actions";
import { templateNameSchema } from "@/lib/validation/tasks";
import { control, failureText, fieldError, smallButton } from "./task-bits";

type Choice = { id: string; name: string; summary?: string };

/** One select and a button, used for both adding from a template and copying from a project. */
function PickAndRun({ label, button, busyText, empty, placeholder, choices, missing, run, done }: { label: string; button: string; busyText: string; empty: string; placeholder: string; choices: Choice[]; missing: string; run: (id: string) => Promise<{ ok: boolean; added?: number; formError?: string } | null>; done: (added: number) => string }) {
  const router = useRouter();
  const id = useId();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!choices.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <form
      aria-label={button}
      noValidate
      className="grid gap-1.5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!value) return setError(missing);
        setBusy(true);
        setError(null);
        const result = await run(value).catch(() => null);
        setBusy(false);
        if (!result || !result.ok) return setError(failureText(result));
        toast.success(done(result.added ?? 0));
        setValue("");
        router.refresh();
      }}
    >
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="flex flex-wrap gap-2">
        <select id={id} value={value} className={`${control} min-w-[12rem] flex-1`} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} onChange={(e) => { setValue(e.target.value); setError(null); }}>
          <option value="">{placeholder}</option>
          {choices.map((c) => (
            <option key={c.id} value={c.id}>
              {c.summary ? `${c.name} (${c.summary})` : c.name}
            </option>
          ))}
        </select>
        <button type="submit" disabled={busy} className={smallButton}>
          {busy ? busyText : button}
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className={fieldError}>
          {error}
        </p>
      ) : null}
    </form>
  );
}

/** Ways to fill a project's plan: add a studio template, copy another project's tasks, or save this plan as a template. */
export function PlanTools({ projectId, templates, projects, canSaveTemplate, hasTasks }: { projectId: string; templates: Choice[]; projects: Choice[]; canSaveTemplate: boolean; hasTasks: boolean }) {
  const router = useRouter();
  const id = useId();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const plural = (n: number) => `${n} ${n === 1 ? "task" : "tasks"} added`;
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <PickAndRun label="Add From a Template" button="Add From a Template" busyText="Adding" placeholder="Choose a Template" missing="Choose a template to add." empty="Your studio has no project templates yet. A studio admin can add one under Project Templates." choices={templates} run={(templateId) => applyTemplate(projectId, templateId)} done={plural} />
      <PickAndRun label="Copy Tasks From Another Project" button="Copy Tasks" busyText="Copying" placeholder="Choose a Project" missing="Choose a project to copy from." empty="There is no other project to copy from yet." choices={projects} run={(sourceId) => copyTasksFromProject(projectId, sourceId)} done={plural} />
      {canSaveTemplate ? (
        <form
          aria-label="Save as a template"
          noValidate
          className="grid gap-1.5"
          onSubmit={async (e) => {
            e.preventDefault();
            const parsed = templateNameSchema.safeParse({ name });
            if (!parsed.success) return setError(parsed.error.issues[0].message);
            if (!hasTasks) return setError("This project has no tasks to save yet.");
            setBusy(true);
            setError(null);
            const result = await saveProjectAsTemplate(projectId, parsed.data).catch(() => null);
            setBusy(false);
            if (!result || !result.ok) return setError(failureText(result));
            toast.success("Template saved");
            setName("");
            router.refresh();
          }}
        >
          <label htmlFor={id} className="text-sm font-medium">
            Save This Project&rsquo;s Tasks as a Template
          </label>
          <div className="flex flex-wrap gap-2">
            <input id={id} value={name} maxLength={80} placeholder="Template name" autoComplete="off" className={`${control} min-w-[12rem] flex-1`} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} onChange={(e) => { setName(e.target.value); setError(null); }} />
            <button type="submit" disabled={busy} className={smallButton}>
              {busy ? "Saving" : "Save as a Template"}
            </button>
          </div>
          {error ? (
            <p id={`${id}-error`} role="alert" className={fieldError}>
              {error}
            </p>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
