import { z } from "zod";

// What the designer can ask for when proposing or re-picking, such as "warmer timber" or "keep it under $15,000".
export const steerSchema = z.object({ steer: z.string().trim().max(300, "Keep this under 300 characters") });
export type SteerInput = z.infer<typeof steerSchema>;
