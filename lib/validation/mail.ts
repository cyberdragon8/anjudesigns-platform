import { z } from "zod";
import { isEmail } from "@/lib/mail/address";
import { tradeTypes } from "@/lib/mail/labels";

// Project mail forms. Shared by the browser forms and the server actions, which always check again.

const addressList = z.string().trim().max(4000, "That is too many addresses");
const optionalEmail = (message: string) =>
  z
    .string()
    .trim()
    .max(200, "That email address is too long")
    .refine((v) => v === "" || isEmail(v), message);

export const uploadedFileSchema = z.object({
  pathname: z.string().min(1).max(600),
  filename: z.string().trim().min(1).max(200),
  contentType: z.string().min(1).max(120),
  sizeBytes: z.number().int().positive(),
});

export const composeSchema = z.object({
  threadId: z.uuid().nullable(),
  draftId: z.uuid().nullable(),
  projectId: z.uuid().nullable(),
  kind: z.enum(["client", "supplier", "trade", "other"]).nullable(),
  to: addressList.min(3, "Add at least one address"),
  cc: addressList,
  bcc: addressList,
  subject: z.string().trim().min(2, "Enter a subject").max(250, "Keep the subject under 250 characters"),
  body: z.string().trim().min(2, "Write the message").max(30000, "Keep the message under 30,000 characters"),
  signature: z.string().max(60).nullable(),
  uploads: z.array(uploadedFileSchema).max(10, "Attach at most 10 files"),
  documentIds: z.array(z.uuid()).max(10, "Attach at most 10 files"),
  attachSchedule: z.boolean(),
  mode: z.enum(["send", "draft", "schedule"]),
  scheduledFor: z.string().max(40).nullable(),
});
export type ComposeInput = z.infer<typeof composeSchema>;

export const noteSchema = z.object({ text: z.string().trim().min(1, "Write the note").max(5000, "Keep the note under 5,000 characters") });

export const studioMailSchema = z.object({
  codePrefix: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{1,5}$/, "Use one to five letters, such as AD"),
  fromNameStyle: z.enum(["designer", "studio"]),
  fromAddress: optionalEmail("Enter a valid email address, such as projects@yourstudio.com.au"),
  replyDomain: z
    .string()
    .trim()
    .max(200)
    .regex(/^$|^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/, "Enter a domain such as reply.yourstudio.com.au"),
  aiDrafts: z.boolean(),
  voice: z.string().trim().max(500, "Keep it under 500 characters"),
});
export type StudioMailInput = z.infer<typeof studioMailSchema>;

export const signatureSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(120),
  title: z.string().trim().max(120),
  phone: z.string().trim().max(60),
  showLogo: z.boolean(),
  extra: z.string().trim().max(600, "Keep it under 600 characters"),
});
export type SignatureFormInput = z.infer<typeof signatureSchema>;

export const templateSchema = z.object({
  name: z.string().trim().min(2, "Name the template").max(120),
  category: z.enum(["client", "supplier", "trade", "internal"]),
  subject: z.string().trim().min(2, "Enter a subject").max(250),
  body: z.string().trim().min(2, "Write the message").max(20000),
});
export type TemplateInput = z.infer<typeof templateSchema>;

export const tradeSchema = z.object({
  name: z.string().trim().min(2, "Enter their name").max(120),
  company: z.string().trim().max(160),
  tradeType: z.enum(tradeTypes, "Choose a trade"),
  email: optionalEmail("Enter a valid email address"),
  phone: z.string().trim().max(60),
  notes: z.string().trim().max(2000),
});
export type TradeInput = z.infer<typeof tradeSchema>;
