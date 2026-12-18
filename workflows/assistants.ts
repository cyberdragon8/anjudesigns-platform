import { draftMeeting, listUntranscribedParts, transcribePart } from "@/lib/meetings/process";
import { emailWeeklySummary, listActiveProjects, listSummaryRecipients, summariseProjectWeek } from "@/lib/weekly/generate";

// Durable jobs for the AI assistants. Each step does one piece of work and records its own outcome,
// so a long recording or a studio with many projects finishes even if it takes several minutes.

async function pendingPartsStep(studioId: string, meetingId: string) {
  "use step";
  return listUntranscribedParts(studioId, meetingId);
}
async function transcribePartStep(studioId: string, partId: string) {
  "use step";
  await transcribePart(studioId, partId);
}
async function draftMeetingStep(studioId: string, meetingId: string) {
  "use step";
  await draftMeeting(studioId, meetingId);
}
// A meeting: transcribe each part of the recording, a few at a time, then draft the notes for review.
// The meeting page shows how many parts are done while this runs.
export async function meetingNotesWorkflow(studioId: string, meetingId: string) {
  "use workflow";
  const ids = await pendingPartsStep(studioId, meetingId);
  for (let i = 0; i < ids.length; i += 3) await Promise.all(ids.slice(i, i + 3).map((id) => transcribePartStep(studioId, id)));
  await draftMeetingStep(studioId, meetingId);
  return { transcribed: ids.length };
}

async function activeProjectsStep() {
  "use step";
  return listActiveProjects();
}
async function summariseProjectStep(studioId: string, projectId: string, weekStart: string) {
  "use step";
  await summariseProjectWeek(studioId, projectId, weekStart, { trigger: "cron", userId: null });
}
async function recipientsStep(weekStart: string) {
  "use step";
  return listSummaryRecipients(weekStart);
}
async function emailStep(studioId: string, userId: string, weekStart: string) {
  "use step";
  return emailWeeklySummary(studioId, userId, weekStart);
}
// Monday morning: one summary per active project for the week just finished, then one email per person.
export async function weeklySummariesWorkflow(weekStart: string) {
  "use workflow";
  const projects = await activeProjectsStep();
  for (let i = 0; i < projects.length; i += 4) await Promise.all(projects.slice(i, i + 4).map((p) => summariseProjectStep(p.studioId, p.projectId, weekStart)));
  const recipients = await recipientsStep(weekStart);
  let sent = 0;
  for (const r of recipients) if (await emailStep(r.studioId, r.userId, weekStart)) sent++;
  return { projects: projects.length, emails: sent };
}
