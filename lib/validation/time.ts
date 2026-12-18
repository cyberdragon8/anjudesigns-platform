import { z } from "zod";
import { parseMoney } from "@/lib/pricing/money";
import { parseDuration, timeCategories, type TimeCategory } from "@/lib/time/burn";

// Checked in the browser as the form is filled in, and again on the server with the same rules.

const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
const categoryValues = timeCategories.map((c) => c.value) as [TimeCategory, ...TimeCategory[]];
const category = z.enum(categoryValues, "Choose the kind of work");
const note = z.string().trim().max(500, "Keep the note under 500 characters");

export const timeEntrySchema = z.object({
  projectId: z.uuid("Choose a project"),
  entryDate: z.string().trim().refine(isDate, "Enter the date the work was done"),
  // Empty means the person filling in the form. Only a studio admin can log time for someone else.
  userId: z.string().trim().max(100),
  duration: z
    .string()
    .trim()
    .refine((v) => parseDuration(v) !== null, "Enter the time as hours like 1.5, or as 1:30 or 90m"),
  category,
  note,
  billable: z.boolean(),
});
export type TimeEntryInput = z.infer<typeof timeEntrySchema>;

export const startTimerSchema = z.object({ projectId: z.uuid("Choose a project"), category, note, billable: z.boolean() });
export type StartTimerInput = z.infer<typeof startTimerSchema>;

const rate = z
  .string()
  .trim()
  .refine((v) => {
    const cents = parseMoney(v);
    return cents !== null && cents > 0 && cents <= 500_000;
  }, "Enter an hourly rate in dollars, such as 200");
const rounds = z
  .string()
  .trim()
  .refine((v) => /^\d{1,2}$/.test(v) && Number(v) <= 20, "Enter a number of rounds from 0 to 20");

// Hours the fee covers, as a decimal. Returns whole minutes, or null when the text is not a usable number.
export function parseHoursAllowed(value: string): number | null {
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(value)) return null;
  const minutes = Math.round(Number(value) * 60);
  return minutes >= 1 && minutes <= 600_000 ? minutes : null;
}

export const feeSettingsSchema = z.object({
  designFee: z
    .string()
    .trim()
    .refine((v) => v === "" || parseMoney(v) !== null, "Enter the fee in dollars, such as 12000"),
  hoursAllowed: z
    .string()
    .trim()
    .refine((v) => v === "" || parseHoursAllowed(v) !== null, "Enter a number of hours, such as 60"),
  hourlyRate: rate,
  revisionRounds: rounds,
});
export type FeeSettingsInput = z.infer<typeof feeSettingsSchema>;

export const studioTimeSettingsSchema = z.object({ hourlyRate: rate, revisionRounds: rounds });
export type StudioTimeSettingsInput = z.infer<typeof studioTimeSettingsSchema>;

export const revisionRoundSchema = z.object({
  roundDate: z.string().trim().refine(isDate, "Enter the date of the revision"),
  note: z.string().trim().min(2, "Say what was revised").max(200, "Keep this under 200 characters"),
});
export type RevisionRoundInput = z.infer<typeof revisionRoundSchema>;
