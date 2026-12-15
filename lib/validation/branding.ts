import { z } from "zod";

const hexColor = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a 6 digit hex colour, like #1a1714");

export const brandingSchema = z.object({
  primaryColor: hexColor,
  accentColor: hexColor,
});

export type BrandingInput = z.infer<typeof brandingSchema>;
