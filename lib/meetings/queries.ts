import "server-only";
import { and, asc, count, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { meetingAudioParts, projectMeetings, projectTasks } from "@/lib/db/schema";

// Every query here takes the studio id first and filters on it.

export function listMeetings(studioId: string, projectId: string) {
  return db
    .select({
      id: projectMeetings.id,
      title: projectMeetings.title,
      kind: projectMeetings.kind,
      source: projectMeetings.source,
      status: projectMeetings.status,
      summary: projectMeetings.summary,
      heldAt: projectMeetings.heldAt,
    })
    .from(projectMeetings)
    .where(and(eq(projectMeetings.studioId, studioId), eq(projectMeetings.projectId, projectId)))
    .orderBy(desc(projectMeetings.heldAt));
}

export async function getMeeting(studioId: string, projectId: string, meetingId: string) {
  const rows = await db
    .select()
    .from(projectMeetings)
    .where(and(eq(projectMeetings.studioId, studioId), eq(projectMeetings.projectId, projectId), eq(projectMeetings.id, meetingId)))
    .limit(1);
  return rows[0] ?? null;
}

/** A meeting by id within a studio, for actions that are given only the meeting. */
export async function getMeetingById(studioId: string, meetingId: string) {
  const rows = await db
    .select()
    .from(projectMeetings)
    .where(and(eq(projectMeetings.studioId, studioId), eq(projectMeetings.id, meetingId)))
    .limit(1);
  return rows[0] ?? null;
}

export function listAudioParts(studioId: string, meetingId: string) {
  return db
    .select()
    .from(meetingAudioParts)
    .where(and(eq(meetingAudioParts.studioId, studioId), eq(meetingAudioParts.meetingId, meetingId)))
    .orderBy(asc(meetingAudioParts.seq), asc(meetingAudioParts.createdAt));
}

/** One audio part with the meeting it belongs to, scoped to the studio. */
export async function getAudioPart(studioId: string, partId: string) {
  const rows = await db
    .select({ part: meetingAudioParts, projectId: projectMeetings.projectId })
    .from(meetingAudioParts)
    .innerJoin(projectMeetings, eq(meetingAudioParts.meetingId, projectMeetings.id))
    .where(and(eq(meetingAudioParts.studioId, studioId), eq(projectMeetings.studioId, studioId), eq(meetingAudioParts.id, partId)))
    .limit(1);
  return rows[0] ?? null;
}

/** How far transcription has got, for the progress shown while a recording is processed. */
export async function transcriptionProgress(studioId: string, meetingId: string) {
  const [row] = await db
    .select({ total: count(), done: sql<number>`count(${meetingAudioParts.transcribedAt})` })
    .from(meetingAudioParts)
    .where(and(eq(meetingAudioParts.studioId, studioId), eq(meetingAudioParts.meetingId, meetingId)));
  return { total: Number(row?.total ?? 0), done: Number(row?.done ?? 0) };
}

/** Tasks that came from a meeting's draft, by the draft's own task id where it was recorded. */
export function listMeetingTasks(studioId: string, meetingId: string) {
  return db
    .select({ id: projectTasks.id, title: projectTasks.title })
    .from(projectTasks)
    .where(and(eq(projectTasks.studioId, studioId), eq(projectTasks.meetingId, meetingId), isNotNull(projectTasks.meetingId)));
}
