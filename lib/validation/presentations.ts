import { z } from "zod";
import { email, optionalAuMobile } from "./common";

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max.toLocaleString("en-AU")} characters`);

export const presentationSchema = z.object({
  title: z.string().trim().min(3, "Give the presentation a title").max(120, "Keep the title under 120 characters"),
  intro: text(2000),
});
export type PresentationInput = z.infer<typeof presentationSchema>;

export const sectionKinds = [
  { value: "moodboard", label: "Moodboard and Style" },
  { value: "render", label: "A Render" },
  { value: "items", label: "Furniture and Finishes for a Room" },
  { value: "note", label: "A Note From You" },
  { value: "tour", label: "Photo Tour of the Home" },
] as const;
// Offered only once the database has the section kind for it. See lib/presentations/walkthrough.ts.
export const walkthroughSectionKind = { value: "walkthrough", label: "Walk the Home" } as const;

export const sectionSchema = z
  .object({
    kind: z.enum(["note", "moodboard", "render", "items", "tour", "walkthrough"], "Choose what to add"),
    title: z.string().trim().max(120, "Keep the heading under 120 characters"),
    body: text(3000),
    // "" means the whole project (moodboard only).
    roomId: z.string().refine((v) => v === "" || z.uuid().safeParse(v).success, "Choose a room"),
    renderId: z.string().refine((v) => v === "" || z.uuid().safeParse(v).success, "Choose a render"),
  })
  .refine((v) => v.kind !== "items" || v.roomId !== "", { path: ["roomId"], message: "Choose which room's items to show" })
  .refine((v) => v.kind !== "render" || v.renderId !== "", { path: ["renderId"], message: "Choose which render to show" })
  .refine((v) => v.kind !== "note" || v.title.length >= 2, { path: ["title"], message: "Give the note a heading" })
  .refine((v) => v.kind !== "note" || v.body.length >= 2, { path: ["body"], message: "Write the note" });
export type SectionInput = z.infer<typeof sectionSchema>;

export const inviteSchema = z.object({
  name: z.string().trim().min(2, "Enter the client's name").max(120, "Keep the name under 120 characters"),
  email,
  phone: optionalAuMobile,
});
export type InviteInput = z.infer<typeof inviteSchema>;

export const shareLinkSchema = z.object({
  recipient: z.string().trim().min(2, "Enter who this link is for").max(80, "Keep the name under 80 characters"),
  days: z.enum(["1", "3", "7", "14", "30"], "Choose how long the link lasts"),
});
export type ShareLinkInput = z.infer<typeof shareLinkSchema>;

export const commentSchema = z.object({ body: z.string().trim().min(1, "Write a comment first").max(2000, "Keep the comment under 2,000 characters") });
export const decisionSchema = z.object({ decision: z.enum(["approved", "declined"]), note: text(1000) });
