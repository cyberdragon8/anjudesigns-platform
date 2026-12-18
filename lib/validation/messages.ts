import { z } from "zod";

export const MESSAGE_MAX = 4000;

export const messageSchema = z.object({
  body: z
    .string("Write a message first")
    .trim()
    .min(1, "Write a message first")
    .max(MESSAGE_MAX, `Keep your message under ${MESSAGE_MAX.toLocaleString("en-AU")} characters`),
});
export type MessageInput = z.infer<typeof messageSchema>;
