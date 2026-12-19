import { z } from "zod";
import { defaultReminderSteps, unknownMergeFields } from "@/lib/finance/reminders";
import { parseMoney } from "@/lib/pricing/money";

// Shared by the forms and the server actions for the Cash Flow Forecast, Payment Reminders and Margin Guardrails,
// so the browser and the server check everything the same way.

const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
const optionalDate = (message: string) => z.string().trim().refine((v) => v === "" || isDate(v), message);

/** A bank balance in dollars. It can be overdrawn, so a leading minus is allowed. Null when the text is not an amount. */
export function parseBalance(input: string): number | null {
  const text = input.trim();
  const negative = text.startsWith("-");
  const cents = parseMoney(negative ? text.slice(1) : text);
  return cents == null ? null : negative ? -cents : cents;
}

// Both empty clears the opening balance. Otherwise both are needed.
export const openingBalanceSchema = z
  .object({
    balance: z.string().trim().refine((v) => v === "" || parseBalance(v) != null, "Enter the balance in dollars, such as 25000 or -1200.50"),
    date: optionalDate("Enter the day the balance was read"),
  })
  .refine((v) => (v.balance === "") === (v.date === ""), { path: ["date"], message: "Enter both the balance and its date, or leave both empty" });
export type OpeningBalanceInput = z.infer<typeof openingBalanceSchema>;

export const expectationSchema = z.object({
  expectedDate: optionalDate("Enter the day you expect to be paid"),
  likelihood: z.enum(["likely", "unsure", "unlikely"], "Choose how likely payment is"),
});
export type ExpectationInput = z.infer<typeof expectationSchema>;

export const projectPlanSchema = z.object({
  stillToInvoiceDate: optionalDate("Enter the day you expect to be paid for what is left to invoice"),
  designFeeBalanceDate: optionalDate("Enter the day you expect the design fee balance"),
  designFeeSettled: z.boolean(),
});
export type ProjectPlanInput = z.infer<typeof projectPlanSchema>;

const stepKeys = defaultReminderSteps.map((s) => s.key) as [string, ...string[]];
const wording = (max: number, empty: string) =>
  z
    .string()
    .trim()
    .min(1, empty)
    .max(max, `Keep this under ${max} characters`)
    .superRefine((value, ctx) => {
      const unknown = unknownMergeFields(value);
      if (unknown.length) ctx.addIssue({ code: "custom", message: `{${unknown[0]}} is not a merge field. Check the spelling against the list.` });
    });

export const splitEmails = (text: string) => text.split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);

export const reminderSettingsSchema = z.object({
  enabled: z.boolean(),
  steps: z.array(z.object({ key: z.enum(stepKeys), enabled: z.boolean(), subject: wording(200, "Enter a subject line"), body: wording(3000, "Enter the wording") })).length(defaultReminderSteps.length),
  copyTo: z
    .string()
    .trim()
    .max(500, "Keep this under 500 characters")
    .refine((v) => splitEmails(v).every((e) => z.email().safeParse(e).success), "Enter email addresses separated by commas")
    .refine((v) => splitEmails(v).length <= 5, "Copy five people at most"),
  bankDetails: z.string().trim().max(600, "Keep this under 600 characters"),
});
export type ReminderSettingsInput = z.infer<typeof reminderSettingsSchema>;

export const reminderHoldSchema = z.object({
  scope: z.enum(["invoice", "client"]),
  kind: z.enum(["paused", "disputed"]),
  reason: z.string().trim().max(300, "Keep the reason under 300 characters"),
});
export type ReminderHoldInput = z.infer<typeof reminderHoldSchema>;

const percent = (message: string) => z.string().trim().refine((v) => v === "" || (/^\d{1,2}(\.\d{1,2})?$/.test(v) && Number(v) > 0 && Number(v) < 100), message);

export const marginSettingsSchema = z
  .object({
    warnBelow: percent("Enter a percentage between 1 and 99, or leave empty to use each project's target"),
    blockBelow: percent("Enter a percentage between 1 and 99, or leave empty for no block"),
  })
  .refine((v) => v.warnBelow === "" || v.blockBelow === "" || Number(v.blockBelow) <= Number(v.warnBelow), { path: ["blockBelow"], message: "Block Below cannot be higher than Warn Below" });
export type MarginSettingsInput = z.infer<typeof marginSettingsSchema>;

/** What a person types to carry on past a margin warning. */
export const marginAckSchema = z.object({ reason: z.string().trim().min(5, "Say why in a few words, so there is a record").max(300, "Keep the reason under 300 characters") });
export type MarginAck = z.infer<typeof marginAckSchema>;
