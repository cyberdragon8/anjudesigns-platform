"use client";

import { upload } from "@vercel/blob/client";
import { FileAudio, Mic, NotebookPen, Pause, Play, Square } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { createMeeting, processMeeting, registerMeetingAudio } from "@/app/(app)/projects/meeting-actions";
import { FormError, genericFailure } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Panel, Pill } from "@/components/ui/panel";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { MEETING_MAX_SECONDS, MEETING_PART_SECONDS, meetingKinds } from "@/lib/validation/assistants";
import { audioUploadTypes, baseMediaType, MAX_AUDIO_BYTES } from "@/lib/validation/site-visits";

type Mode = "recording" | "upload" | "notes";
type RecordState = "idle" | "starting" | "recording" | "paused" | "finishing";

const recorderTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
const extensionFor = (type: string) => (type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : type.includes("mpeg") ? "mp3" : type.includes("wav") ? "wav" : "webm");
const clock = (s: number) => `${Math.floor(s / 3600) ? `${Math.floor(s / 3600)}:` : ""}${String(Math.floor((s % 3600) / 60)).padStart(Math.floor(s / 3600) ? 2 : 1, "0")}:${String(s % 60).padStart(2, "0")}`;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const modes: { key: Mode; label: string; icon: typeof Mic; hint: string }[] = [
  { key: "recording", label: "Record a Meeting", icon: Mic, hint: "Record in this browser. Pause when you need to." },
  { key: "upload", label: "Upload Audio", icon: FileAudio, hint: "An MP3, M4A, WAV, WebM or OGG file up to 25 MB." },
  { key: "notes", label: "Type or Paste Notes", icon: NotebookPen, hint: "Your own notes, or a transcript from another tool." },
];

/**
 * Starts a meeting record three ways: recording in the browser, uploading an audio file, or typing notes.
 * A recording is saved in parts of a few minutes, each uploaded as it finishes, so a long meeting is never
 * held in the browser all at once and what has been recorded survives a dropped connection.
 */
export function NewMeeting({ projectId, uploadPrefix, defaultTitle }: { projectId: string; uploadPrefix: string; defaultTitle: string }) {
  const router = useRouter();
  const id = useId();
  const [mode, setMode] = useState<Mode>("recording");
  const [title, setTitle] = useState(defaultTitle);
  const [kind, setKind] = useState<(typeof meetingKinds)[number]["value"]>("client_call");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [state, setState] = useState<RecordState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [partsSaved, setPartsSaved] = useState(0);
  const [partsFailed, setPartsFailed] = useState(0);

  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const mimeType = useRef<string | undefined>(undefined);
  const meetingId = useRef<string | null>(null);
  const seq = useRef(0);
  const total = useRef(0);
  const inPart = useRef(0);
  const uploads = useRef<Promise<void>>(Promise.resolve());
  const notesRef = useRef(notes);
  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);

  const live = state === "recording" || state === "paused" || state === "finishing";

  const fail = (message: string) => {
    setFormError(message);
    setBusy(false);
  };

  const create = async (source: Mode) => {
    setErrors({});
    setFormError(null);
    const result = await createMeeting(projectId, { title, kind, source, notes }).catch(() => null);
    if (!result) {
      fail(genericFailure);
      return null;
    }
    if (!result.ok) {
      if ("fieldErrors" in result && result.fieldErrors) setErrors(Object.fromEntries(Object.entries(result.fieldErrors).map(([k, v]) => [k, v?.[0]])));
      else if ("formError" in result) setFormError(result.formError);
      setBusy(false);
      return null;
    }
    return result.meetingId;
  };

  // Sends one piece of audio to the private store and records it on the meeting. Tried a few times, since a
  // connection on site can drop for a moment.
  const sendAudio = useCallback(
    async (blob: Blob, index: number, length: number | null) => {
      const type = baseMediaType(blob.type || mimeType.current || "audio/webm");
      const name = `${uploadPrefix}meetings/${meetingId.current}/part-${String(index).padStart(3, "0")}.${extensionFor(type)}`;
      let pathname: string | null = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          pathname ??= (await upload(name, blob, { access: "private", handleUploadUrl: "/api/uploads", clientPayload: `${projectId}|audio`, contentType: type })).pathname;
          const saved = await registerMeetingAudio({ meetingId: meetingId.current, pathname, seq: index, seconds: length });
          if (saved.ok) return { ok: true as const };
          return { ok: false as const, message: saved.formError };
        } catch {
          await wait(1500 * (attempt + 1));
        }
      }
      return { ok: false as const, message: "Some audio could not be uploaded. Check your connection." };
    },
    [projectId, uploadPrefix],
  );

  const beginPart = useCallback(() => {
    if (!stream.current) return;
    const rec = new MediaRecorder(stream.current, { ...(mimeType.current ? { mimeType: mimeType.current } : {}), audioBitsPerSecond: 48_000 });
    const chunks: Blob[] = [];
    const index = seq.current++;
    const startedAt = total.current;
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: baseMediaType(rec.mimeType || mimeType.current || "audio/webm") });
      const length = total.current - startedAt;
      if (!blob.size || length < 1) return;
      uploads.current = uploads.current.then(async () => {
        const result = await sendAudio(blob, index, length);
        if (result.ok) setPartsSaved((n) => n + 1);
        else setPartsFailed((n) => n + 1);
      });
    };
    rec.start(1000);
    recorder.current = rec;
    inPart.current = 0;
  }, [sendAudio]);

  const finish = useCallback(async () => {
    setState("finishing");
    // The last part is queued for upload when the recorder reports it has stopped, a moment after stop() is called.
    const rec = recorder.current;
    if (rec && rec.state !== "inactive") {
      await new Promise<void>((resolve) => {
        rec.addEventListener("stop", () => resolve(), { once: true });
        rec.stop();
        // Never wait for ever on a browser that does not report the stop.
        setTimeout(resolve, 3000);
      });
    }
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    await uploads.current;
    // If this does not go through, what was recorded is kept on the meeting and can be summarised from its own page.
    await processMeeting(meetingId.current!, { notes: notesRef.current }).catch(() => null);
    router.push(`/projects/${projectId}/meetings/${meetingId.current}`);
  }, [projectId, router]);

  // One tick a second while recording: count the time, start a new part when this one is long enough.
  useEffect(() => {
    if (state !== "recording") return;
    const timer = setInterval(() => {
      total.current += 1;
      inPart.current += 1;
      setSeconds(total.current);
      if (total.current >= MEETING_MAX_SECONDS) {
        toast.message("Recording stopped at three hours.");
        void finish();
      } else if (inPart.current >= MEETING_PART_SECONDS && recorder.current?.state === "recording") {
        recorder.current.stop();
        beginPart();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [state, beginPart, finish]);

  // Leaving while recording would lose the part in progress.
  useEffect(() => {
    if (!live) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [live]);
  useEffect(
    () => () => {
      if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
      stream.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  const startRecording = async () => {
    setFormError(null);
    if (title.trim().length < 2) return setErrors({ title: "Give the meeting a title, like Kitchen Walk Through" });
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return setFormError("This browser cannot record audio. Upload a recording or type your notes instead.");
    setState("starting");
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setState("idle");
      return setFormError("Allow microphone access in your browser settings to record, or type your notes instead.");
    }
    const created = await create("recording");
    if (!created) {
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
      return setState("idle");
    }
    meetingId.current = created;
    mimeType.current = recorderTypes.find((t) => MediaRecorder.isTypeSupported(t));
    seq.current = 0;
    total.current = 0;
    setSeconds(0);
    setPartsSaved(0);
    setPartsFailed(0);
    uploads.current = Promise.resolve();
    beginPart();
    setState("recording");
  };

  const pause = () => {
    if (recorder.current?.state === "recording") recorder.current.pause();
    setState("paused");
  };
  const resume = () => {
    if (recorder.current?.state === "paused") recorder.current.resume();
    setState("recording");
  };

  const submitUpload = async () => {
    if (!file) return setErrors({ file: "Choose an audio file first" });
    if (file.size > MAX_AUDIO_BYTES) return setErrors({ file: "That file is larger than 25 MB. Use a shorter or more compressed recording, or paste the notes instead." });
    setBusy(true);
    const created = await create("upload");
    if (!created) return;
    meetingId.current = created;
    const sent = await sendAudio(file, 0, null);
    if (!sent.ok) {
      setBusy(false);
      setFormError(sent.message ?? genericFailure);
      router.push(`/projects/${projectId}/meetings/${created}`);
      return;
    }
    await processMeeting(created, { notes }).catch(() => null);
    router.push(`/projects/${projectId}/meetings/${created}`);
  };

  const submitNotes = async () => {
    setBusy(true);
    const created = await create("notes");
    if (created) router.push(`/projects/${projectId}/meetings/${created}`);
  };

  return (
    <Panel title="New Meeting" description="Record a site visit conversation or a client call, upload a recording, or type up your notes. AI drafts a summary, decisions, changes to the brief and tasks for you to check.">
      <div className="grid gap-5">
        <div role="group" aria-label="How to capture the meeting" className="grid gap-2 sm:grid-cols-3">
          {modes.map((m) => (
            <button
              key={m.key}
              type="button"
              aria-pressed={mode === m.key}
              disabled={live || busy}
              onClick={() => {
                setMode(m.key);
                setErrors({});
                setFormError(null);
              }}
              className={cn(
                "flex min-h-16 items-start gap-3 rounded-2xl bg-background/70 px-4 py-3.5 text-left ring-1 ring-foreground/[0.08] transition-colors hover:ring-foreground/30 disabled:opacity-60",
                "aria-pressed:bg-foreground aria-pressed:text-background aria-pressed:ring-foreground",
              )}
            >
              <m.icon aria-hidden className="mt-0.5 size-5 shrink-0" strokeWidth={1.6} />
              <span>
                <span className="block font-medium">{m.label}</span>
                <span className="mt-0.5 block text-sm opacity-75">{m.hint}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-title`}>Meeting Title</Label>
            <Input id={`${id}-title`} value={title} maxLength={120} disabled={live} aria-invalid={errors.title ? true : undefined} aria-describedby={errors.title ? `${id}-title-error` : undefined} onChange={(e) => setTitle(e.target.value)} />
            {errors.title ? (
              <p id={`${id}-title-error`} role="alert" className="text-[13px] font-medium text-destructive">
                {errors.title}
              </p>
            ) : null}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-kind`}>Kind of Meeting</Label>
            <select id={`${id}-kind`} value={kind} disabled={live} className="h-11 w-full rounded-xl border border-input bg-card px-3.5 text-sm" onChange={(e) => setKind(e.target.value as typeof kind)}>
              {meetingKinds.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {mode === "recording" ? (
          <div className="grid gap-4 rounded-2xl bg-background/70 p-5 ring-1 ring-foreground/[0.06]">
            <p className="font-medium">Tell everyone they are being recorded</p>
            <p className="-mt-2 text-sm text-muted-foreground">Ask before you start. The recording is stored privately with this project and sent to an AI service to be turned into text. You can delete it afterwards.</p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              {state === "idle" || state === "starting" ? (
                <Button type="button" size="lg" disabled={state === "starting" || busy} onClick={startRecording}>
                  <Mic aria-hidden className="size-4" />
                  {state === "starting" ? "Starting" : "Start Recording"}
                </Button>
              ) : (
                <>
                  {state === "paused" ? (
                    <Button type="button" size="lg" variant="outline" onClick={resume}>
                      <Play aria-hidden className="size-4" />
                      Resume
                    </Button>
                  ) : (
                    <Button type="button" size="lg" variant="outline" disabled={state === "finishing"} onClick={pause}>
                      <Pause aria-hidden className="size-4" />
                      Pause
                    </Button>
                  )}
                  <Button type="button" size="lg" variant="destructive" disabled={state === "finishing"} onClick={() => void finish()}>
                    <Square aria-hidden className="size-4" />
                    {state === "finishing" ? "Saving the Recording" : "Stop and Summarise"}
                  </Button>
                </>
              )}
              <p role="timer" aria-live="off" aria-label="Recording time" className="font-heading text-3xl">
                {clock(seconds)}
              </p>
              <span role="status">
                {state === "recording" ? <Pill tone="warn">Recording</Pill> : state === "paused" ? <Pill tone="ink">Paused</Pill> : state === "finishing" ? <Pill tone="neutral">Saving</Pill> : <Pill tone="neutral">Not Recording</Pill>}
              </span>
            </div>
            {live ? (
              <p className="text-sm text-muted-foreground">
                Keep this page open while you record. {partsSaved ? `${partsSaved} ${partsSaved === 1 ? "part" : "parts"} saved so far. ` : ""}
                {partsFailed ? `${partsFailed} ${partsFailed === 1 ? "part" : "parts"} could not be uploaded. ` : ""}Recording stops by itself after three hours.
              </p>
            ) : null}
          </div>
        ) : null}

        {mode === "upload" ? (
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-file`}>Audio File</Label>
            <Input
              id={`${id}-file`}
              type="file"
              accept={[...audioUploadTypes, ".mp3", ".m4a", ".wav", ".webm", ".ogg"].join(",")}
              aria-invalid={errors.file ? true : undefined}
              aria-describedby={errors.file ? `${id}-file-error` : `${id}-file-hint`}
              className="h-auto py-2.5"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setErrors({});
              }}
            />
            {errors.file ? (
              <p id={`${id}-file-error`} role="alert" className="text-[13px] font-medium text-destructive">
                {errors.file}
              </p>
            ) : (
              <p id={`${id}-file-hint`} className="text-[13px] text-muted-foreground">
                Up to 25 MB and about 20 minutes. For a longer meeting, record it here or paste the notes. Make sure everyone knew they were being recorded.
              </p>
            )}
          </div>
        ) : null}

        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-notes`}>{mode === "notes" ? "Meeting Notes" : "Your Own Notes (Optional)"}</Label>
          <Textarea
            id={`${id}-notes`}
            value={notes}
            rows={mode === "notes" ? 8 : 3}
            maxLength={60_000}
            aria-invalid={errors.notes ? true : undefined}
            aria-describedby={errors.notes ? `${id}-notes-error` : undefined}
            placeholder={mode === "notes" ? "What was said, what was agreed, who is doing what." : "Anything worth adding to the recording, such as a decision made off the record."}
            className="min-h-24 bg-card"
            onChange={(e) => setNotes(e.target.value)}
          />
          {errors.notes ? (
            <p id={`${id}-notes-error`} role="alert" className="text-[13px] font-medium text-destructive">
              {errors.notes}
            </p>
          ) : null}
        </div>

        <FormError message={formError} />

        {mode === "upload" ? (
          <Button type="button" className="justify-self-start pointer-coarse:h-11" disabled={busy} onClick={submitUpload}>
            {busy ? "Uploading" : "Upload and Summarise"}
          </Button>
        ) : null}
        {mode === "notes" ? (
          <Button type="button" className="justify-self-start pointer-coarse:h-11" disabled={busy} onClick={submitNotes}>
            {busy ? "Saving" : "Summarise Notes"}
          </Button>
        ) : null}
      </div>
    </Panel>
  );
}
