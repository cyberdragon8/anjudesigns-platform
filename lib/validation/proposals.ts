import { z } from "zod";
import { parseMoney } from "@/lib/pricing/money";
import { clauseGroups, proposalTypes } from "@/lib/proposals/types";
import { abnField, auPhoneField, optionalEmailField, websiteField } from "./australian";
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

// The plain lists the Proposal Types section edits.
const listItem = z.object({ text: z.string().trim().max(400, "Keep each point under 400 characters") });
const wordingList = z.object({ lead: wording(1500), items: z.array(listItem).max(20, "Keep to 20 points or fewer"), after: wording(3000) });

export const studioSectionSchema = z.object({
  legalName: z.string().trim().min(2, "Enter your business name as it should appear on proposals").max(200, "Keep the name under 200 characters"),
  abn: abnField,
  address: z.string().trim().min(5, "Enter your studio address. It appears on every proposal").max(300, "Keep the address under 300 characters"),
  phone: auPhoneField,
  email: optionalEmailField,
  website: websiteField,
  signatories: z
    .string()
    .trim()
    .min(2, "Enter at least one name")
    .max(600, "Keep this under 600 characters"),
});
export type StudioSectionInput = z.infer<typeof studioSectionSchema>;

const percentOrBlank = z
  .string()
  .trim()
  .refine((v) => v === "" || (/^\d{1,3}(\.\d{1,2})?$/.test(v) && Number(v) <= 100), "Enter a percentage between 0 and 100");

export const feesSectionSchema = z
  .object({
    feeMethod: z.enum(["per_room", "percent_of_budget", "fixed"], "Choose how the fee is suggested"),
    perRoomFurniture: moneyText,
    perRoomInteriors: moneyText,
    perRoomFull: moneyText,
    percent: percentOrBlank,
    fixed: moneyText,
    minimum: moneyText,
    depositPercent: percentText,
    balanceDays: wholeText(0, 60, "Enter between 0 and 60 business days"),
    hourlyRate: moneyText.refine((v) => v !== "", "Enter your hourly rate"),
    revisionRounds: wholeText(0, 10, "Enter between 0 and 10 rounds"),
  })
  .refine((v) => v.feeMethod !== "per_room" || [v.perRoomFurniture, v.perRoomInteriors, v.perRoomFull].some((x) => x !== ""), { path: ["perRoomFurniture"], message: "Enter a fee per room for at least one kind of proposal" })
  .refine((v) => v.feeMethod !== "percent_of_budget" || v.percent !== "", { path: ["percent"], message: "Enter the share of the budget" })
  .refine((v) => v.feeMethod !== "fixed" || (v.fixed !== "" && parseMoney(v.fixed) !== 0), { path: ["fixed"], message: "Enter your set fee" });
export type FeesSectionInput = z.infer<typeof feesSectionSchema>;

export const paymentSectionSchema = z
  .object({
    paymentDays: termFields.paymentDays,
    chargeInterest: z.boolean(),
    interestRate: z.string().trim(),
    orderDeposit: percentText,
    damageReportDays: termFields.damageReportDays,
    storageDays: termFields.storageDays,
  })
  .refine((v) => !v.chargeInterest || (/^\d{1,2}(\.\d{1,2})?$/.test(v.interestRate) && Number(v.interestRate) > 0 && Number(v.interestRate) <= 50), {
    path: ["interestRate"],
    message: "Enter a yearly rate between 0 and 50, like 10",
  });
export type PaymentSectionInput = z.infer<typeof paymentSectionSchema>;

const typeSection = z.object({
  serviceName: z.string().trim().min(3, "Describe the service in a few words").max(200, "Keep this under 200 characters"),
  scope: z
    .array(z.object({ heading: z.string().trim().min(2, "Give the part a heading").max(120, "Keep the heading under 120 characters"), list: wordingList }))
    .max(12, "Keep to 12 parts or fewer"),
  deliverables: wordingList,
});
export const typesSectionSchema = z.object({ furniture_styling: typeSection, interiors_finishes: typeSection, full_interior_design: typeSection });
export type TypesSectionInput = z.infer<typeof typesSectionSchema>;

export const sendingSectionSchema = z.object({
  expiryDays: z.enum(["7", "14", "30", "60"], "Choose how long a link lasts"),
  message: z.string().trim().max(1500, "Keep the message under 1,500 characters"),
  reminders: z.boolean(),
  reminderDays: z.enum(["1", "2", "3", "5", "7"], "Choose when to remind"),
});
export type SendingSectionInput = z.infer<typeof sendingSectionSchema>;

export const choicesSchema = z.object({ photography: z.boolean(), interest: z.boolean(), cooling_off: z.boolean(), staff: z.boolean() });
export type ChoicesInput = z.infer<typeof choicesSchema>;

// The opening paragraph and payment wording, on the detailed terms page.
export const openingWordingSchema = z.object({
  projectText: wording(6000).refine((v) => v.trim().length > 0, "Write the opening paragraph"),
  feeText: wording(4000).refine((v) => v.trim().length > 0, "Write the payment wording"),
});
export type OpeningWordingInput = z.infer<typeof openingWordingSchema>;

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
