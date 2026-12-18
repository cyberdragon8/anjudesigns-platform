"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import {
  acceptBriefChange,
  acceptMeetingTask,
  deleteMeeting,
  deleteMeetingAudio,
  deleteMeetingTranscript,
  processMeeting,
  rejectBriefChange,
  rejectMeetingTask,
  saveMeetingSummary,
} from "@/app/(app)/projects/meeting-actions";
import { FormError, genericFailure } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { ConfirmInline } from "@/components/ui/confirm-inline";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Pill } from "@/components/ui/panel";
import { Textarea } from "@/components/ui/textarea";
import { taskSchema } from "@/lib/validation/assistants";
import { briefTargetLabels, previewBriefChange, type MeetingBriefChange, type MeetingTask } from "@/lib/meetings/draft";

type ActionResult = { ok: true } | { ok: false; formError?: string; fieldErrors?: Record<string, string[] | undefined> };
const messageOf = (result: ActionResult | null) => (!result ? genericFailure : result.ok ? null : (result.formError ?? Object.values(result.fieldErrors ?? {}).find((m) => m?.[0])?.[0] ?? genericFailure));

/** Refreshes the page every few seconds while a meeting is being transcribed and summarised. */
export function MeetingWatcher() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}

/** For a meeting that has not been summarised, or could not be: edit the notes, then send it to be read. */
export function PendingMeeting({ meetingId, notes, action }: { meetingId: string; notes: string; action: string }) {
  const router = useRouter();
  const id = useId();
  const [value, setValue] = useState(notes);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <Label htmlFor={id}>Meeting Notes</Label>
        <Textarea id={id} value={value} rows={6} maxLength={60_000} className="min-h-24 bg-card" placeholder="Type or paste what was said, what was agreed and who is doing what." onChange={(e) => setValue(e.target.value)} />
      </div>
      <FormError message={error} />
      <Button
        type="button"
        className="justify-self-start pointer-coarse:h-11"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const result = await processMeeting(meetingId, { notes: value }).catch(() => null);
          setBusy(false);
          const message = messageOf(result);
          if (message) return setError(message);
          router.refresh();
        }}
      >
        {busy ? "Starting" : action}
      </Button>
    </div>
  );
}

export function SummaryEditor({ meetingId, summary }: { meetingId: string; summary: string }) {
  const router = useRouter();
  const id = useId();
  const [value, setValue] = useState(summary);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = value.trim() !== summary.trim();
  return (
    <div className="grid gap-3">
      <Label htmlFor={id} className="sr-only">
        Summary
      </Label>
      <Textarea id={id} value={value} rows={4} maxLength={4000} className="bg-card text-[15px] leading-relaxed" onChange={(e) => setValue(e.target.value)} />
      <FormError message={error} />
      {changed ? (
        <Button
          type="button"
          variant="outline"
          className="justify-self-start pointer-coarse:h-11"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            const result = await saveMeetingSummary(meetingId, { summary: value }).catch(() => null);
            setBusy(false);
            const message = messageOf(result);
            if (message) return setError(message);
            toast.success("Summary saved");
            router.refresh();
          }}
        >
          {busy ? "Saving" : "Save Summary"}
        </Button>
      ) : null}
    </div>
  );
}

const statusPill = { accepted: <Pill tone="good">Accepted</Pill>, rejected: <Pill tone="neutral">Rejected</Pill> };

function TextBox({ label, text, empty }: { label: string; text: string; empty: string }) {
  return (
    <div className="min-w-0">
      <p className="eyebrow mb-1.5 font-sans">{label}</p>
      <div className="max-h-56 overflow-y-auto rounded-xl bg-background/70 px-4 py-3 text-[15px] leading-relaxed whitespace-pre-line break-words ring-1 ring-foreground/[0.06]">{text || <span className="text-muted-foreground">{empty}</span>}</div>
    </div>
  );
}

/**
 * One proposed change to the brief, shown as the text now and the text after. The designer can edit the new
 * words, then accepts or rejects this change on its own. Nothing is saved to the brief until Accept.
 */
export function BriefChangeCard({ meetingId, change, current }: { meetingId: string; change: MeetingBriefChange; current: string | null }) {
  const router = useRouter();
  const id = useId();
  const [text, setText] = useState(change.text);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const where = change.target === "room" ? `${change.roomName ?? "Room"} Notes` : briefTargetLabels[change.target];
  const preview = previewBriefChange(current, { ...change, text });
  const pending = change.status === "pending";

  const run = async (accept: boolean) => {
    setBusy(true);
    setError(null);
    const result = await (accept ? acceptBriefChange(meetingId, { changeId: change.id, text }) : rejectBriefChange(meetingId, change.id)).catch(() => null);
    setBusy(false);
    const message = messageOf(result);
    if (message) return setError(message);
    if (accept) toast.success(result && "applied" in result && result.applied === "unchanged" ? `${where} already says this` : `${where} updated`);
    router.refresh();
  };

  return (
    <li role="group" aria-label={`Change to ${where}`} className="grid gap-4 px-6 py-5 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="font-medium">
          {where}
          <span className="ml-2 text-sm font-normal text-muted-foreground">{change.mode === "replace" ? "Replaces existing words" : "Adds to what is there"}</span>
        </p>
        {pending ? <Pill tone="brand">Waiting for You</Pill> : statusPill[change.status as "accepted" | "rejected"]}
      </div>
      {change.reason ? <p className="-mt-2 text-sm text-muted-foreground">{change.reason}</p> : null}
      {pending ? (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <TextBox label="Before" text={preview.before} empty="Nothing written yet" />
            <TextBox label="After" text={preview.after} empty="Nothing left" />
          </div>
          {preview.applied === "unchanged" ? <p className="text-sm text-muted-foreground">The project already says this, so accepting will change nothing.</p> : null}
          <div className="grid gap-1.5">
            <Label htmlFor={id}>{change.mode === "replace" ? "New Words" : "Words to Add"}</Label>
            <Textarea id={id} value={text} rows={2} maxLength={2000} className="bg-card" onChange={(e) => setText(e.target.value)} />
          </div>
          <FormError message={error} />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" className="pointer-coarse:h-11" disabled={busy} onClick={() => run(true)}>
              Accept Change
            </Button>
            <Button type="button" variant="outline" className="pointer-coarse:h-11" disabled={busy} onClick={() => run(false)}>
              Reject Change
            </Button>
          </div>
        </>
      ) : (
        <p className="text-[15px] leading-relaxed whitespace-pre-line break-words">{change.text || "Removed the old words."}</p>
      )}
    </li>
  );
}

/** One proposed task. The designer can edit it, then adds it to the project's tasks or rejects it. */
export function TaskCard({ meetingId, task }: { meetingId: string; task: MeetingTask }) {
  const router = useRouter();
  const id = useId();
  const [title, setTitle] = useState(task.title);
  const [owner, setOwner] = useState(task.owner);
  const [dueDate, setDueDate] = useState(task.dueDate ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = task.status === "pending";

  const titleProblem = (value: string) => {
    const result = taskSchema.shape.title.safeParse(value);
    return result.success ? null : (result.error.issues[0]?.message ?? "Say what needs doing");
  };
  const [titleError, setTitleError] = useState<string | null>(null);

  const run = async (accept: boolean) => {
    setError(null);
    if (accept) {
      // The same checks the server makes, before anything is sent.
      const checked = taskSchema.safeParse({ title, owner, dueDate });
      if (!checked.success) {
        const wrong = checked.error.issues[0];
        if (wrong.path[0] === "title") {
          setTitleError(wrong.message);
          document.getElementById(`${id}-title`)?.focus();
        } else setError(wrong.message);
        return;
      }
    }
    setTitleError(null);
    setBusy(true);
    const result = await (accept ? acceptMeetingTask(meetingId, { taskId: task.id, title, owner, dueDate }) : rejectMeetingTask(meetingId, task.id)).catch(() => null);
    setBusy(false);
    const message = messageOf(result);
    if (message) return setError(message);
    if (accept) toast.success("Task added to the project");
    router.refresh();
  };

  if (!pending) {
    return (
      <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 py-4 sm:px-8">
        <span className="min-w-0">
          <span className="block font-medium break-words">{task.title}</span>
          <span className="block text-sm text-muted-foreground">{[task.owner || "No owner", task.dueDate ? `due ${task.dueDate.split("-").reverse().join("/")}` : "no due date"].join(", ")}</span>
        </span>
        {statusPill[task.status as "accepted" | "rejected"]}
      </li>
    );
  }
  return (
    <li role="group" aria-label={`Task: ${task.title}`} className="grid gap-4 px-6 py-5 sm:px-8">
      <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-title`}>Task</Label>
          <Input
            id={`${id}-title`}
            value={title}
            maxLength={200}
            autoComplete="off"
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? `${id}-title-error` : undefined}
            onChange={(e) => {
              setTitle(e.target.value);
              if (titleError) setTitleError(titleProblem(e.target.value));
            }}
            onBlur={() => setTitleError(titleProblem(title))}
          />
          {titleError ? (
            <p id={`${id}-title-error`} role="alert" className="text-[13px] font-medium text-destructive">
              {titleError}
            </p>
          ) : null}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-owner`}>Owner</Label>
          <Input id={`${id}-owner`} value={owner} maxLength={80} placeholder="Who is doing it" onChange={(e) => setOwner(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-due`}>Due Date</Label>
          <Input id={`${id}-due`} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </div>
      </div>
      <FormError message={error} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" className="pointer-coarse:h-11" disabled={busy} onClick={() => run(true)}>
          Add to Tasks
        </Button>
        <Button type="button" variant="outline" className="pointer-coarse:h-11" disabled={busy} onClick={() => run(false)}>
          Reject Task
        </Button>
      </div>
    </li>
  );
}

/** Delete controls for a meeting's recording, transcript and the meeting itself, and a way to summarise it again. */
export function MeetingRecordControls({ meetingId, projectId, hasAudio, hasTranscript, canResummarise }: { meetingId: string; projectId: string; hasAudio: boolean; hasTranscript: boolean; canResummarise: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<ActionResult>, done: string, then?: () => void) => {
    setError(null);
    const result = await work().catch(() => null);
    const message = messageOf(result);
    if (message) return setError(message);
    toast.success(done);
    if (then) then();
    else router.refresh();
  };
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-start gap-x-6 gap-y-2">
        {canResummarise ? (
          <ConfirmInline
            label="Summarise Again"
            confirmLabel="Summarise Again"
            keepLabel="Keep This Draft"
            message="A new draft replaces this one. Anything you have not accepted yet is drafted afresh. Changes and tasks you already accepted stay on the project."
            onConfirm={() => run(() => processMeeting(meetingId), "Summarising again")}
          />
        ) : null}
        {hasAudio ? (
          <ConfirmInline
            label="Delete Audio"
            confirmLabel="Delete the Audio"
            keepLabel="Keep the Audio"
            message="The recording is removed from storage for good. The transcript and notes are kept."
            onConfirm={() => run(() => deleteMeetingAudio(meetingId), "Audio deleted")}
          />
        ) : null}
        {hasTranscript ? (
          <ConfirmInline
            label="Delete Transcript"
            confirmLabel="Delete the Transcript"
            keepLabel="Keep the Transcript"
            message="The transcript is removed for good. The summary and anything you accepted are kept."
            onConfirm={() => run(() => deleteMeetingTranscript(meetingId), "Transcript deleted")}
          />
        ) : null}
        <ConfirmInline
          label="Delete Meeting"
          confirmLabel="Delete the Meeting"
          keepLabel="Keep the Meeting"
          message="The meeting, its audio, transcript and draft are removed for good. Brief changes and tasks you accepted stay on the project."
          onConfirm={() => run(() => deleteMeeting(meetingId), "Meeting deleted", () => router.push(`/projects/${projectId}/meetings`))}
        />
      </div>
      <FormError message={error} />
    </div>
  );
}
