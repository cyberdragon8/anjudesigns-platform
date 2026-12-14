import { z } from "zod";
import type { StyleProfileContent } from "@/lib/db/schema";
import { parseBoardUrl } from "@/lib/inspiration/pinterest";

const webUrl = z
  .string()
  .trim()
  .min(1, "Paste a link")
  .max(2000, "That link is too long")
  .refine((v) => {
    try {
      return ["http:", "https:"].includes(new URL(v).protocol);
    } catch {
      return false;
    }
  }, "Enter a full web link starting with https://");

// "" means the whole project, otherwise a room id.
const roomId = z.string().refine((v) => v === "" || z.uuid().safeParse(v).success, "Choose a room from the list");

export const linkSchema = z.object({ url: webUrl });
export type LinkInput = z.infer<typeof linkSchema>;

export const saveLinkSchema = z.object({
  pageUrl: webUrl,
  title: z.string().trim().max(200),
  roomId,
  images: z.array(webUrl).min(1, "Choose at least one image to save").max(8, "Save up to 8 images at a time"),
});

export const boardSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, "Paste the link to a Pinterest board")
    .refine((v) => parseBoardUrl(v) !== null, "That is not a Pinterest board link. It should look like pinterest.com/name/board-name"),
  roomId,
});
export type BoardInput = z.infer<typeof boardSchema>;

export const conceptSchema = z.object({
  prompt: z.string().trim().min(10, "Describe the look you want in a sentence or two").max(1000, "Keep the description under 1,000 characters"),
  roomId,
  count: z.enum(["1", "2", "3"], "Choose how many images to make"),
});
export type ConceptInput = z.infer<typeof conceptSchema>;

export const itemSchema = z.object({
  note: z.string().trim().max(2000, "Keep the note under 2,000 characters"),
  roomId,
  onMoodboard: z.boolean(),
});
export type ItemInput = z.infer<typeof itemSchema>;

export const registerImageSchema = z.object({
  projectId: z.uuid(),
  pathname: z.string().min(1).max(600),
  kind: z.enum(["upload", "photo"]),
  roomId,
  title: z.string().trim().max(200),
});

const paletteLine = /^#[0-9a-fA-F]{6}(\s+.{1,40})?$/;
const lines = (value: string) =>
  value
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
const listText = (max: number, what: string) =>
  z
    .string()
    .trim()
    .max(1500, "Keep this under 1,500 characters")
    .refine((v) => lines(v).length <= max, `List ${max} ${what} or fewer, one per line`)
    .refine((v) => lines(v).every((l) => l.length <= 80), "Keep each line under 80 characters");

export const profileSchema = z.object({
  summary: z.string().trim().min(20, "Describe the direction in at least a sentence").max(2000, "Keep the summary under 2,000 characters"),
  keywords: listText(10, "keywords"),
  palette: z
    .string()
    .trim()
    .refine((v) => lines(v).length <= 8, "List 8 colours or fewer, one per line")
    .refine((v) => lines(v).every((l) => paletteLine.test(l)), "Write each colour on its own line as a hex code then a name, like #e8dfd0 Warm Sand"),
  materials: listText(14, "materials"),
  avoid: listText(10, "items"),
});
export type ProfileInput = z.infer<typeof profileSchema>;

export function profileToForm(content: StyleProfileContent | null): ProfileInput {
  return {
    summary: content?.summary ?? "",
    keywords: content?.keywords.join("\n") ?? "",
    palette: content?.palette.map((c) => `${c.hex} ${c.name}`.trim()).join("\n") ?? "",
    materials: content?.materials.join("\n") ?? "",
    avoid: content?.avoid.join("\n") ?? "",
  };
}

export function formToProfile(input: ProfileInput): StyleProfileContent {
  return {
    summary: input.summary,
    keywords: lines(input.keywords),
    palette: lines(input.palette).map((l) => ({ hex: l.slice(0, 7).toLowerCase(), name: l.slice(7).trim() })),
    materials: lines(input.materials),
    avoid: lines(input.avoid),
  };
}

export const sourceLabels = { link: "From a Web Page", upload: "Uploaded", pinterest: "From Pinterest", generated: "AI Concept", photo: "Room Photo" } as const;
