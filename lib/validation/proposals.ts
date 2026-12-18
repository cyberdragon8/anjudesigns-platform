import { z } from "zod";
import { parseMoney } from "@/lib/pricing/money";
import { clauseGroups, proposalTypes } from "@/lib/proposals/types";
import { emailField } from "./auth";

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max.toLocaleString("en-AU")} characters`);
// Wording keeps its own line breaks and spacing, so it is only limited in length.
const wording = (max: number) => z.string().max(max, `Keep this under ${max.toLocaleString("en-AU")} characters`);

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
  .refine((v) => v === "" || parseMoney(v) !== null, "Enter an amount like 4500 or 4,500.50");

const wholeText = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .refine((v) => /^\d{1,3}$/.test(v) && Number(v) >= min && Number(v) <= max, message);

const percentText = z
  .string()
  .trim()
  .refine((v) => /^\d{1,3}(\.\d{1,2})?$/.test(v) && Number(v) <= 100, "Enter a percentage between 0 and 100, like 50");

// The numbers the terms use, as typed in a form.
const termFields = {
  paymentDays: wholeText(0, 120, "Enter between 0 and 120 days"),
  interestRate: z
    .string()
    .trim()
    .refine((v) => /^\d{1,2}(\.\d{1,2})?$/.test(v) && Number(v) <= 50, "Enter a yearly rate between 0 and 50, like 10"),
  damageReportDays: wholeText(1, 60, "Enter between 1 and 60 business days"),
  storageDays: wholeText(0, 365, "Enter between 0 and 365 days"),
  noticeDays: wholeText(1, 90, "Enter between 1 and 90 days"),
};

const clause = z.object({
  key: text(80),
  heading: z.string().trim().min(2, "Give the clause a heading").max(120, "Keep the heading under 120 characters"),
  body: wording(8000).refine((v) => v.trim().length > 0, "Write the clause, or switch it off"),
  enabled: z.boolean(),
});

const scopeSection = z.object({
  heading: z.string().trim().min(2, "Give the section a heading").max(120, "Keep the heading under 120 characters"),
  body: wording(6000),
});

export const agreementFormSchema = z.object({
  type: z.enum(proposalTypes, "Choose the kind of proposal"),
  title: z.string().trim().min(3, "Enter a title").max(160, "Keep the title under 160 characters"),
  client: z.object({
    name: z.string().trim().min(2, "Enter the client's name").max(160, "Keep the name under 160 characters"),
    attention: text(160),
    address: text(300),
    phone: optionalPhone,
    email: optionalEmail,
  }),
  siteAddress: text(300),
  rooms: text(1500),
  serviceName: text(200),
  projectText: wording(6000),
  feeExGst: moneyText,
  depositPercent: percentText,
  balanceBusinessDays: wholeText(0, 60, "Enter business days between 0 and 60"),
  feeText: wording(4000),
  scopeIntro: wording(3000),
  scope: z.array(scopeSection).max(12, "Keep to 12 scope sections or fewer"),
  deliverables: wording(3000),
  budgetLabel: text(60),
  budgetAmount: moneyText,
  budgetText: wording(1000),
  hourlyRate: moneyText.refine((v) => v !== "", "Enter your hourly rate"),
  revisionRounds: wholeText(0, 10, "Enter between 0 and 10 rounds"),
  ...termFields,
  clauses: z.array(clause).max(80, "Keep to 80 clauses or fewer"),
  depositInvoice: z.boolean(),
});
export type AgreementFormInput = z.infer<typeof agreementFormSchema>;

export const startAgreementSchema = z.object({
  type: z.enum(proposalTypes, "Choose the kind of proposal"),
  notes: text(4000),
});
export type StartAgreementInput = z.infer<typeof startAgreementSchema>;

export const sendAgreementSchema = z.object({
  name: z.string().trim().min(2, "Enter who is signing").max(120, "Keep the name under 120 characters"),
  email: emailField,
  days: z
    .string()
    .refine((v) => /^\d{1,2}$/.test(v) && Number(v) >= 1 && Number(v) <= 60, "Choose how long they have to sign"),
});
export type SendAgreementInput = z.infer<typeof sendAgreementSchema>;

// ----- Proposal Settings -----

export const studioDetailsSchema = z.object({
  legalName: z.string().trim().min(2, "Enter the studio's legal name").max(200, "Keep the name under 200 characters"),
  abn: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{11}$/.test(v.replace(/\s+/g, "")), "An ABN is 11 digits, like 12 345 678 901"),
  address: text(300),
  phone: text(40),
  email: optionalEmail,
  website: text(200),
  contactLines: text(1200),
  signatories: text(600),
});
export type StudioDetailsInput = z.infer<typeof studioDetailsSchema>;

export const feeDefaultsSchema = z.object({
  hourlyRate: moneyText.refine((v) => v !== "", "Enter your hourly rate"),
  revisionRounds: wholeText(0, 10, "Enter between 0 and 10 rounds"),
  expiryDays: wholeText(1, 60, "Enter between 1 and 60 days"),
  feeMethod: z.enum(["per_room", "percent_of_budget"], "Choose how fees are suggested"),
  perRoomFurniture: moneyText,
  perRoomInteriors: moneyText,
  perRoomFull: moneyText,
  percent: percentText,
  minimum: moneyText,
  ...termFields,
});
export type FeeDefaultsInput = z.infer<typeof feeDefaultsSchema>;

const typeWording = z.object({
  serviceName: z.string().trim().min(3, "Describe the service").max(200, "Keep this under 200 characters"),
  scopeIntro: wording(3000),
  scope: z.array(scopeSection).max(12, "Keep to 12 sections or fewer"),
  deliverables: wording(3000),
  budgetLabel: z.string().trim().min(2, "Name the budget line").max(60, "Keep this under 60 characters"),
  budgetText: wording(1000),
});

export const wordingSchema = z.object({
  projectText: wording(6000).refine((v) => v.trim().length > 0, "Write the project paragraph"),
  feeText: wording(4000),
  types: z.object({ furniture_styling: typeWording, interiors_finishes: typeWording, full_interior_design: typeWording }),
});
export type WordingInput = z.infer<typeof wordingSchema>;

export const clauseLibrarySchema = z.object({
  clauses: z
    .array(
      z.object({
        key: text(80),
        heading: z.string().trim().min(2, "Give the clause a heading").max(120, "Keep the heading under 120 characters"),
        summary: text(240),
        body: wording(8000).refine((v) => v.trim().length > 0, "Write the clause"),
        group: z.enum(clauseGroups, "Choose a group"),
        enabledByDefault: z.boolean(),
        types: z.array(z.enum(proposalTypes)).max(3),
        recommended: z.boolean(),
        baseVersion: z.number().int().min(1).max(1000),
      }),
    )
    .max(80, "Keep to 80 clauses or fewer"),
});
export type ClauseLibraryInput = z.infer<typeof clauseLibrarySchema>;
