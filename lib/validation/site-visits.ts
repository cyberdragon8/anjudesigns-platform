import { z } from "zod";
import { parseMetres } from "@/lib/site-visits/measure";
import { metresText } from "@/lib/validation/projects";

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max.toLocaleString("en-AU")} characters`);

// Each captured item can be tagged to an existing room (roomId) or to a room named on site (roomName).
export const roomTagSchema = z.object({
  roomId: z.union([z.literal(""), z.uuid()]),
  roomName: text(80),
});
export type RoomTag = z.infer<typeof roomTagSchema>;

export const visitNoteSchema = roomTagSchema.extend({
  text: z.string().trim().min(1, "Write a note first").max(4000, "Keep a note under 4,000 characters"),
});
export type VisitNoteInput = z.infer<typeof visitNoteSchema>;

export const visitMeasurementSchema = roomTagSchema.extend({
  label: z.string().trim().min(2, "Say what you measured, like Living Room Length").max(80, "Keep the label under 80 characters"),
  metres: z
    .string()
    .trim()
    .refine((v) => parseMetres(v) !== null, "Enter metres between 0.01 and 100, like 4.2"),
});
export type VisitMeasurementInput = z.infer<typeof visitMeasurementSchema>;

export const audioUploadTypes = ["audio/webm", "audio/mp4", "audio/mpeg", "audio/ogg", "audio/wav", "audio/x-m4a", "audio/aac"];
export const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

/** "audio/webm;codecs=opus" becomes "audio/webm". */
export const baseMediaType = (type: string) => type.split(";")[0].trim().toLowerCase();

export const registerVisitFileSchema = roomTagSchema.extend({
  visitId: z.uuid(),
  kind: z.enum(["photo", "voice"]),
  pathname: z.string().min(1).max(600),
});

export const retagSchema = roomTagSchema.extend({ itemId: z.uuid() });

export const visitTitleSchema = z.object({ title: z.string().trim().min(2, "Enter a title").max(120, "Keep the title under 120 characters") });

// The review form: each section can be accepted or left out, and edited first.
export const visitDraftRoomSchema = z.object({
  include: z.boolean(),
  // The matching room already in the project, or "" to create a new one.
  roomId: z.union([z.literal(""), z.uuid()]),
  name: z.string().trim().min(2, "Enter a room name, like Living Room").max(80, "Keep the name under 80 characters"),
  type: text(60),
  length: metresText,
  width: metresText,
  height: metresText,
  notes: text(2000),
});
export type VisitDraftRoom = z.infer<typeof visitDraftRoomSchema>;

export const visitDraftFormSchema = z.object({
  summary: text(4000),
  includeBrief: z.boolean(),
  brief: text(10000),
  includeScope: z.boolean(),
  scope: text(10000),
  includeConstraints: z.boolean(),
  constraints: text(10000),
  rooms: z.array(visitDraftRoomSchema).max(60),
});
export type VisitDraftForm = z.infer<typeof visitDraftFormSchema>;
