"use server";

import { reindexSoon } from "@/lib/knowledge/sync";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { requirePermission, type StudioContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { audit } from "@/lib/db/audit";
import { meetingAudioParts, memberships, projectMeetings, projects, projectTasks, rooms, users } from "@/lib/db/schema";
import { removeStoredFile } from "@/lib/inspiration/store";
import { jobs } from "@/lib/jobs/start";
import { applyBriefChange, markDraftItem, meetingDraftSchema, type MeetingDraft } from "@/lib/meetings/draft";
import { getMeetingById, listAudioParts } from "@/lib/meetings/queries";
import { getProject, listRooms } from "@/lib/projects/queries";
import { sniffAudio } from "@/lib/site-visits/audio";
import { projectPrefix, readPrivateFile } from "@/lib/storage";
import { matchOwner } from "@/lib/tasks/queries";
import { acceptBriefChangeSchema, acceptTaskSchema, MEETING_MAX_PARTS, meetingNotesSchema, meetingSummarySchema, newMeetingSchema, registerMeetingAudioSchema } from "@/lib/validation/assistants";
import { MAX_AUDIO_BYTES } from "@/lib/validation/site-visits";

const invalid = (error: z.ZodError) => ({ ok: false as const, fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[] | undefined> });
const fail = (formError: string) => ({ ok: false as const, formError });
const uuid = z.uuid();
const gone = fail("That meeting no longer exists.");
const log = (ctx: StudioContext, action: string, projectId: string, meta?: Record<string, unknown>) =>
  audit({ studioId: ctx.studio.id, userId: ctx.user.id, action, targetType: "project", targetId: projectId, meta });

// Confirms the meeting belongs to the signed-in studio. Everyone who can run projects can open every project in their studio.
async function scopeMeeting(meetingId: string) {
  const ctx = await requirePermission("projects.manage");
  if (!uuid.safeParse(meetingId).success) return null;
  const meeting = await getMeetingById(ctx.studio.id, meetingId);
  return meeting ? { ctx, meeting } : null;
}

const whereMeeting = (ctx: StudioContext, meetingId: string) => and(eq(projectMeetings.studioId, ctx.studio.id), eq(projectMeetings.id, meetingId));

async function startProcessing(ctx: StudioContext, meetingId: string) {
  await db.update(projectMeetings).set({ status: "processing", error: null, updatedAt: new Date() }).where(whereMeeting(ctx, meetingId));
  await jobs.processMeeting(ctx.studio.id, meetingId);
}

// Creates the meeting record. Typed notes are summarised straight away. A recording or an upload starts in
// capturing, takes its audio, and is processed when the designer says it is finished.
export async function createMeeting(projectId: string, input: unknown) {
  reindexSoon({ type: "meeting", projectId });
  const parsed = newMeetingSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const ctx = await requirePermission("projects.manage");
  if (!uuid.safeParse(projectId).success || !(await getProject(ctx.studio.id, projectId))) return fail("That project no longer exists.");
  const d = parsed.data;
  if (d.source === "notes" && d.notes.length < 10) return { ok: false as const, fieldErrors: { notes: ["Type or paste the notes from the meeting first"] } };
  const [row] = await db
    .insert(projectMeetings)
    .values({ studioId: ctx.studio.id, projectId, title: d.title, kind: d.kind, source: d.source, notes: d.notes || null, status: "capturing", createdBy: ctx.user.id })
    .returning({ id: projectMeetings.id });
  await log(ctx, "meeting.created", projectId, { meetingId: row.id, source: d.source });
  if (d.source === "notes") await startProcessing(ctx, row.id);
  return { ok: true as const, meetingId: row.id };
}

// Records one part of a recording, or an uploaded audio file, that the browser has just sent to the private store.
export async function registerMeetingAudio(input: unknown) {
  const parsed = registerMeetingAudioSchema.safeParse(input);
  if (!parsed.success) return fail("That audio could not be saved. Try again.");
  const d = parsed.data;
  const s = await scopeMeeting(d.meetingId);
  if (!s) return gone;
  if (s.meeting.status !== "capturing") return fail("This meeting is already being summarised. Start a new meeting to record more.");
  if (!d.pathname.startsWith(`${projectPrefix(s.ctx.studio.id, s.meeting.projectId)}meetings/${d.meetingId}/`) || d.pathname.includes("..")) return fail("That audio could not be saved. Try again.");

  const existing = await listAudioParts(s.ctx.studio.id, d.meetingId);
  if (existing.length >= MEETING_MAX_PARTS) {
    await removeStoredFile(d.pathname);
    return fail("This meeting already has as much audio as one meeting can hold.");
  }
  // Trust the file's real contents, not what the browser said it was.
  const bytes = await readPrivateFile(d.pathname).catch(() => null);
  const contentType = bytes ? sniffAudio(bytes) : null;
  if (!bytes || !contentType || bytes.byteLength > MAX_AUDIO_BYTES) {
    await removeStoredFile(d.pathname);
    return fail("That file is not audio we can read. Use an MP3, M4A, WAV, WebM or OGG file up to 25 MB.");
  }
  const [row] = await db
    .insert(meetingAudioParts)
    .values({ studioId: s.ctx.studio.id, meetingId: d.meetingId, seq: d.seq, blobPathname: d.pathname, contentType, sizeBytes: bytes.byteLength, durationSeconds: d.seconds })
    .returning({ id: meetingAudioParts.id });
  return { ok: true as const, id: row.id };
}

export async function saveMeetingNotes(meetingId: string, input: unknown) {
  reindexSoon({ type: "meeting", id: meetingId });
  const parsed = meetingNotesSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await scopeMeeting(meetingId);
  if (!s) return gone;
  if (s.meeting.status === "processing") return fail("This meeting is being summarised. Wait for it to finish, then edit the notes.");
  await db.update(projectMeetings).set({ notes: parsed.data.notes || null, updatedAt: new Date() }).where(whereMeeting(s.ctx, meetingId));
  return { ok: true as const };
}

// Sends the meeting to be transcribed and summarised. Used when a recording or upload is finished, to try again
// after a failure, and to summarise again after the notes were edited.
export async function processMeeting(meetingId: string, input?: unknown) {
  reindexSoon({ type: "meeting", id: meetingId });
  const s = await scopeMeeting(meetingId);
  if (!s) return gone;
  if (s.meeting.status === "processing") return { ok: true as const };
  let notes = s.meeting.notes;
  if (input !== undefined) {
    const parsed = meetingNotesSchema.safeParse(input);
    if (!parsed.success) return invalid(parsed.error);
    notes = parsed.data.notes || null;
    await db.update(projectMeetings).set({ notes, updatedAt: new Date() }).where(whereMeeting(s.ctx, meetingId));
  }
  const parts = await listAudioParts(s.ctx.studio.id, meetingId);
  if (!parts.length && !s.meeting.transcript && (notes ?? "").trim().length < 10) return fail("Record or upload audio, or type the notes from the meeting first.");
  await startProcessing(s.ctx, meetingId);
  return { ok: true as const };
}

export async function saveMeetingSummary(meetingId: string, input: unknown) {
  reindexSoon({ type: "meeting", id: meetingId });
  const parsed = meetingSummarySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await scopeMeeting(meetingId);
  if (!s) return gone;
  await db.update(projectMeetings).set({ summary: parsed.data.summary, updatedAt: new Date() }).where(whereMeeting(s.ctx, meetingId));
  return { ok: true as const };
}

async function readyDraft(meetingId: string): Promise<{ ctx: StudioContext; meeting: NonNullable<Awaited<ReturnType<typeof getMeetingById>>>; draft: MeetingDraft } | null> {
  const s = await scopeMeeting(meetingId);
  if (!s || s.meeting.status !== "ready") return null;
  const draft = meetingDraftSchema.safeParse(s.meeting.draft);
  return draft.success ? { ...s, draft: draft.data } : null;
}
const notReady = fail("This draft is no longer available. Refresh the page and try again.");
const saveDraft = (ctx: StudioContext, meetingId: string, draft: MeetingDraft) => db.update(projectMeetings).set({ draft, updatedAt: new Date() }).where(whereMeeting(ctx, meetingId));

// Applies one proposed change to the brief, with the wording the designer approved. The change is worked out
// again against the brief as it is now, so an edit made since the meeting is never overwritten blindly.
export async function acceptBriefChange(meetingId: string, input: unknown) {
  reindexSoon({ type: "meeting", id: meetingId });
  const parsed = acceptBriefChangeSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await readyDraft(meetingId);
  if (!s) return notReady;
  const { ctx, meeting, draft } = s;
  const change = draft.briefChanges.find((c) => c.id === parsed.data.changeId);
  if (!change) return notReady;
  if (change.status === "accepted") return { ok: true as const, applied: "unchanged" as const };
  const edited = { ...change, text: parsed.data.text };
  if (edited.mode === "add" && !edited.text) return { ok: false as const, fieldErrors: { text: ["Write what to add, or reject this change"] } };

  let applied: "replaced" | "added" | "unchanged";
  if (change.target === "room") {
    const room = (await listRooms(ctx.studio.id, meeting.projectId)).find((r) => r.name.toLowerCase() === (change.roomName ?? "").toLowerCase());
    if (!room) return fail(`${change.roomName ?? "That room"} is no longer in this project. Reject this change, or add the room first.`);
    const result = applyBriefChange(room.notes, edited, 2000);
    applied = result.applied;
    if (applied !== "unchanged") await db.update(rooms).set({ notes: result.next }).where(and(eq(rooms.studioId, ctx.studio.id), eq(rooms.id, room.id)));
  } else {
    const found = await getProject(ctx.studio.id, meeting.projectId);
    if (!found) return fail("That project no longer exists.");
    const field = change.target;
    const result = applyBriefChange(found.project[field], edited);
    applied = result.applied;
    if (applied !== "unchanged") {
      await db
        .update(projects)
        .set({ [field]: result.next, updatedAt: new Date() })
        .where(and(eq(projects.studioId, ctx.studio.id), eq(projects.id, meeting.projectId)));
    }
  }
  await saveDraft(ctx, meetingId, markDraftItem({ ...draft, briefChanges: draft.briefChanges.map((c) => (c.id === change.id ? edited : c)) }, "briefChanges", change.id, "accepted"));
  await log(ctx, "meeting.brief_change_accepted", meeting.projectId, { meetingId, target: change.target, room: change.roomName, applied });
  return { ok: true as const, applied };
}

export async function rejectBriefChange(meetingId: string, changeId: string) {
  const s = await readyDraft(meetingId);
  if (!s) return notReady;
  const change = s.draft.briefChanges.find((c) => c.id === changeId);
  if (!change || change.status === "accepted") return notReady;
  await saveDraft(s.ctx, meetingId, markDraftItem(s.draft, "briefChanges", changeId, "rejected"));
  return { ok: true as const };
}

// Turns one proposed task into a project task, as edited by the designer.
export async function acceptMeetingTask(meetingId: string, input: unknown) {
  const parsed = acceptTaskSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const s = await readyDraft(meetingId);
  if (!s) return notReady;
  const { ctx, meeting, draft } = s;
  const task = draft.tasks.find((t) => t.id === parsed.data.taskId);
  if (!task) return notReady;
  if (task.status === "accepted") return { ok: true as const };
  const team = await db
    .select({ id: users.id, name: users.name })
    .from(memberships)
    .innerJoin(users, eq(memberships.userId, users.id))
    .where(and(eq(memberships.studioId, ctx.studio.id), inArray(memberships.role, ["studio_admin", "designer"])));
  const d = parsed.data;
  await db.insert(projectTasks).values({
    studioId: ctx.studio.id,
    projectId: meeting.projectId,
    title: d.title,
    owner: d.owner || null,
    ownerUserId: matchOwner(d.owner, team),
    dueDate: d.dueDate || null,
    source: "meeting",
    meetingId,
    createdBy: ctx.user.id,
  });
  const edited = { ...task, title: d.title, owner: d.owner, dueDate: d.dueDate || null };
  await saveDraft(ctx, meetingId, markDraftItem({ ...draft, tasks: draft.tasks.map((t) => (t.id === task.id ? edited : t)) }, "tasks", task.id, "accepted"));
  await log(ctx, "meeting.task_accepted", meeting.projectId, { meetingId, title: d.title });
  return { ok: true as const };
}

export async function rejectMeetingTask(meetingId: string, taskId: string) {
  const s = await readyDraft(meetingId);
  if (!s) return notReady;
  const task = s.draft.tasks.find((t) => t.id === taskId);
  if (!task || task.status === "accepted") return notReady;
  await saveDraft(s.ctx, meetingId, markDraftItem(s.draft, "tasks", taskId, "rejected"));
  return { ok: true as const };
}

async function removeAudio(ctx: StudioContext, meetingId: string) {
  const parts = await listAudioParts(ctx.studio.id, meetingId);
  await db.delete(meetingAudioParts).where(and(eq(meetingAudioParts.studioId, ctx.studio.id), eq(meetingAudioParts.meetingId, meetingId)));
  for (const part of parts) await removeStoredFile(part.blobPathname);
  return parts.length;
}

// Removes the recording from storage. The transcript and the notes made from it are kept.
export async function deleteMeetingAudio(meetingId: string) {
  const s = await scopeMeeting(meetingId);
  if (!s) return gone;
  if (s.meeting.status === "processing") return fail("This meeting is being summarised. Wait for it to finish first.");
  const removed = await removeAudio(s.ctx, meetingId);
  if (removed) await log(s.ctx, "meeting.audio_deleted", s.meeting.projectId, { meetingId });
  return { ok: true as const };
}

// Removes the transcript, here and on each part of the recording. The summary and accepted items are kept.
export async function deleteMeetingTranscript(meetingId: string) {
  reindexSoon({ type: "meeting", id: meetingId });
  const s = await scopeMeeting(meetingId);
  if (!s) return gone;
  if (s.meeting.status === "processing") return fail("This meeting is being summarised. Wait for it to finish first.");
  await db.update(meetingAudioParts).set({ transcript: null }).where(and(eq(meetingAudioParts.studioId, s.ctx.studio.id), eq(meetingAudioParts.meetingId, meetingId)));
  await db.update(projectMeetings).set({ transcript: null, updatedAt: new Date() }).where(whereMeeting(s.ctx, meetingId));
  await log(s.ctx, "meeting.transcript_deleted", s.meeting.projectId, { meetingId });
  return { ok: true as const };
}

// Removes the meeting with its audio, transcript and draft. Brief changes and tasks already accepted stay on the project.
export async function deleteMeeting(meetingId: string) {
  reindexSoon({ type: "meeting", id: meetingId });
  const s = await scopeMeeting(meetingId);
  if (!s) return gone;
  await removeAudio(s.ctx, meetingId);
  await db.delete(projectMeetings).where(whereMeeting(s.ctx, meetingId));
  await log(s.ctx, "meeting.deleted", s.meeting.projectId, { title: s.meeting.title });
  return { ok: true as const, projectId: s.meeting.projectId };
}
