import { z } from "zod";
import { leadSources } from "@/lib/leads/pipeline";
import { parseMoney } from "@/lib/pricing/money";
import { proposalTypes } from "@/lib/proposals/types";

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max.toLocaleString("en-AU")} characters`);

const optionalEmail = z
  .string()
  .trim()
  .max(254)
  .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address, like name@example.com");

const optionalPhone = z
  .string()
  .trim()
  .refine((v) => v === "" || /^[+()\d\s-]{6,20}$/.test(v), "Enter a phone number using digits, spaces, + or brackets");

const moneyText = z
  .string()
  .trim()
  .refine((v) => v === "" || parseMoney(v) !== null, "Enter an amount like 45000 or 45,000.50");

export const leadSchema = z.object({
  clientName: z.string().trim().min(2, "Enter who the work is for").max(120, "Keep the name under 120 characters"),
  contactName: text(120),
  email: optionalEmail,
  phone: optionalPhone,
  siteAddress: text(300),
  source: z.enum(leadSources.map((s) => s.value) as [string, ...string[]], "Choose how they found you"),
  proposalType: z.enum([...proposalTypes, ""], "Choose the kind of proposal"),
  rooms: text(1500),
  budget: moneyText,
  notes: text(6000),
});
export type LeadInput = z.infer<typeof leadSchema>;

export const lostReasons = [
  { value: "chose_another", label: "Chose Another Designer" },
  { value: "budget", label: "Budget" },
  { value: "timing", label: "Timing" },
  { value: "no_response", label: "No Response" },
  { value: "not_a_fit", label: "Not a Fit for the Studio" },
  { value: "other", label: "Other" },
] as const;

export const lostSchema = z.object({
  reason: z.enum(lostReasons.map((r) => r.value) as [string, ...string[]], "Choose a reason"),
  detail: text(500),
});
export type LostInput = z.infer<typeof lostSchema>;

export const lostReasonText = (input: LostInput) => {
  const label = lostReasons.find((r) => r.value === input.reason)?.label ?? "Other";
  return input.detail ? `${label}: ${input.detail}` : label;
};

export const enquirySchema = z.object({
  text: z.string().trim().min(30, "Paste the enquiry, at least a sentence or two").max(20000, "That is too long. Paste just the enquiry"),
});
export type EnquiryInput = z.infer<typeof enquirySchema>;

export const startProjectSchema = z.object({
  invitePortal: z.boolean(),
  depositInvoice: z.boolean(),
});
export type StartProjectInput = z.infer<typeof startProjectSchema>;
