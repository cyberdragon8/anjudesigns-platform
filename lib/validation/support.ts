import { z } from "zod";

export const supportTopics = [
  { value: "question", label: "Question About How Something Works" },
  { value: "problem", label: "Something Is Not Working" },
  { value: "account", label: "Sign In or Account Access" },
  { value: "idea", label: "Suggestion or Feature Request" },
] as const;

export const supportRequestSchema = z.object({
  topic: z.enum(
    supportTopics.map((t) => t.value) as [string, ...string[]],
    "Choose the topic that fits best",
  ),
  subject: z
    .string()
    .trim()
    .min(5, "Add a short subject, at least 5 characters")
    .max(120, "Keep the subject under 120 characters"),
  message: z
    .string()
    .trim()
    .min(20, "Tell us a little more, at least 20 characters")
    .max(5000, "Keep the message under 5,000 characters"),
  pageUrl: z.string().trim().max(500).optional(),
});

export type SupportRequestInput = z.infer<typeof supportRequestSchema>;
