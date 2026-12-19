import { z } from "zod";
import { email } from "./common";

export const signInEmailSchema = z.object({ email });

export const signInCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6 digit code from your email"),
});

export type SignInEmailInput = z.infer<typeof signInEmailSchema>;
export type SignInCodeInput = z.infer<typeof signInCodeSchema>;
