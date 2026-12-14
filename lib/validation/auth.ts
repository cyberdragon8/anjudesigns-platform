import { z } from "zod";

export const emailField = z
  .string()
  .trim()
  .min(1, "Enter your email address")
  .max(254, "That email address is too long")
  .pipe(z.email("Enter a valid email address, like name@example.com"));

export const signInEmailSchema = z.object({ email: emailField });

export const signInCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6 digit code from your email"),
});

export type SignInEmailInput = z.infer<typeof signInEmailSchema>;
export type SignInCodeInput = z.infer<typeof signInCodeSchema>;
