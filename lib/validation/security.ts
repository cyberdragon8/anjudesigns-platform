import { z } from "zod";

export const passkeyNameSchema = z.object({
  name: z.string().trim().min(1, "Give the passkey a name, such as the device it is on").max(60, "Keep the name under 60 characters"),
});
export type PasskeyNameInput = z.infer<typeof passkeyNameSchema>;
