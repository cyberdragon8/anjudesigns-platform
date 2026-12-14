import { z } from "zod";
import { emailField } from "./auth";

export const startRequestSchema = z.object({
  supplierId: z.uuid("Choose a supplier"),
  kind: z.enum(["availability", "order"]),
  // Only include items that are locked, which includes everything a client has approved.
  lockedOnly: z.boolean(),
  notes: z.string().trim().max(1000, "Keep the notes under 1,000 characters"),
});

export const requestEmailSchema = z.object({
  toEmail: emailField,
  subject: z.string().trim().min(3, "Enter a subject").max(200, "Keep the subject under 200 characters"),
  body: z.string().trim().min(20, "Write the message, at least a sentence").max(8000, "Keep the message under 8,000 characters"),
});
export type RequestEmailInput = z.infer<typeof requestEmailSchema>;

export const lineStatusSchema = z.object({
  status: z.enum(["requested", "available", "backordered", "unavailable", "ordered", "delivered"], "Choose a status"),
  note: z.string().trim().max(300, "Keep the note under 300 characters"),
});

export const pastedReplySchema = z.object({ text: z.string().trim().min(2, "Paste the supplier's reply first").max(20000, "That is too long. Paste just the reply") });
