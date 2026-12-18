import { z } from "zod";
import { isDrawnSignature } from "@/lib/signatures/document";

export const signingDays = [
  { value: "7", label: "7 days" },
  { value: "14", label: "14 days" },
  { value: "30", label: "30 days" },
  { value: "60", label: "60 days" },
] as const;

// The studio sends a document to one person on the project.
export const sendForSignatureSchema = z.object({
  recipient: z.string().trim().min(1, "Choose who should sign").max(320),
  days: z.enum(["7", "14", "30", "60"], "Choose how long they have to sign"),
});
export type SendForSignatureInput = z.infer<typeof sendForSignatureSchema>;

export const signSchema = z.object({
  typedName: z.string().trim().min(2, "Type your full name").max(120, "Keep your name under 120 characters"),
  agreed: z.literal(true, "Tick the box to agree to the terms"),
  drawnSignature: z.string().refine((v) => v === "" || isDrawnSignature(v), "That drawing could not be used. Clear it and draw again, or leave it empty."),
});
export type SignInput = z.input<typeof signSchema>;

export const declineSchema = z.object({
  reason: z.string().trim().max(1000, "Keep this under 1,000 characters"),
});
export type DeclineInput = z.infer<typeof declineSchema>;
