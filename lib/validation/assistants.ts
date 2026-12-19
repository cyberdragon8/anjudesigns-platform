import { z } from "zod";
import { moneyText } from "./projects";

// Forms for meeting notes, project tasks and the budget rebalancer. Shared by the browser and the server.

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max.toLocaleString("en-AU")} characters`);
const dateText = z
  .string()
  .trim()
  .refine((v) => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))), "Enter a valid date");

export const meetingKinds = [
  { value: "client_call", label: "Client Call" },
  { value: "site_visit", label: "Site Visit" },
  { value: "other", label: "Other Meeting" },
] as const;
export const meetingKindLabel = (kind: string) => meetingKinds.find((k) => k.value === kind)?.label ?? "Meeting";

export const newMeetingSchema = z.object({
  title: z.string().trim().min(2, "Give the meeting a title, like Kitchen Walk Through").max(120, "Keep the title under 120 characters"),
  kind: z.enum(["client_call", "site_visit", "other"]),
  source: z.enum(["recording", "upload", "notes"]),
  notes: text(60_000),
});
export type NewMeetingInput = z.infer<typeof newMeetingSchema>;

export const meetingNotesSchema = z.object({ notes: text(60_000) });
export const meetingSummarySchema = z.object({ summary: z.string().trim().min(1, "Write a short summary").max(4000, "Keep the summary under 4,000 characters") });

/** A recording is saved in parts of this many seconds, so a long meeting uploads as it goes. */
export const MEETING_PART_SECONDS = 300;
/** Recording stops by itself after three hours. */
export const MEETING_MAX_SECONDS = 3 * 60 * 60;
export const MEETING_MAX_PARTS = 60;

export const registerMeetingAudioSchema = z.object({
  meetingId: z.uuid(),
  pathname: z.string().min(1).max(600),
  seq: z.number().int().min(0).max(MEETING_MAX_PARTS - 1),
  seconds: z.number().int().min(0).max(24 * 60 * 60).nullable(),
});

export const acceptBriefChangeSchema = z.object({ changeId: z.string().min(1).max(20), text: text(2000) });

export const taskSchema = z.object({
  title: z.string().trim().min(2, "Say what needs doing").max(200, "Keep the task under 200 characters"),
  owner: text(80),
  dueDate: dateText,
});
export type TaskInput = z.infer<typeof taskSchema>;

export const acceptTaskSchema = taskSchema.extend({ taskId: z.string().min(1).max(20) });

export const rebalanceSchema = z.object({
  targetSaving: moneyText.refine((v) => v !== "", "Enter how much to save, like 1500"),
  roomIds: z.array(z.uuid()).max(200),
  // A whole percentage such as 25, or empty for no minimum.
  minMargin: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d{1,2}(\.\d{1,2})?$/.test(v) && Number(v) <= 90), "Enter a percentage between 0 and 90, like 25"),
  includeApproved: z.boolean(),
  keepRoomBudgets: z.boolean(),
  // Swaps the designer has already accepted, kept as they are when asking again.
  keep: z.array(z.object({ slotId: z.uuid(), variantId: z.uuid() })).max(300),
  // Items the designer skipped, left alone when asking again.
  skipSlotIds: z.array(z.uuid()).max(300),
});
export type RebalanceInput = z.infer<typeof rebalanceSchema>;

export const applyRebalanceSchema = z.object({ swaps: z.array(z.object({ slotId: z.uuid(), variantId: z.uuid() })).min(1, "Accept at least one swap first").max(300) });
