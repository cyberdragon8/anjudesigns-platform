import { z } from "zod";
import { sampleStatuses } from "./samples";

export const finishKinds = ["paint", "tile", "flooring", "fabric", "stone", "timber", "wallpaper", "other"] as const;
export type FinishKind = (typeof finishKinds)[number];
export const finishKindLabels: Record<FinishKind, string> = { paint: "Paint", tile: "Tile", flooring: "Flooring", fabric: "Fabric", stone: "Stone", timber: "Timber", wallpaper: "Wallpaper", other: "Other" };
export const finishKindOptions = finishKinds.map((value) => ({ value, label: finishKindLabels[value] }));

const text = (max: number) => z.string().trim().max(max, `Keep this under ${max.toLocaleString("en-AU")} characters`);
const isWebUrl = (v: string) => {
  try {
    return ["http:", "https:"].includes(new URL(v).protocol);
  } catch {
    return false;
  }
};

// Studio upload paths for finish pictures. The server also checks the path belongs to the signed in studio.
export const finishImagePrefix = (studioId: string) => `studios/${studioId}/finishes/`;
export const MAX_FINISH_IMAGE_BYTES = 8 * 1024 * 1024;

export const finishSchema = z.object({
  kind: z.enum(finishKinds, "Choose what kind of finish this is"),
  name: z.string().trim().min(2, "Enter the finish name, like Natural White").max(120, "Keep the name under 120 characters"),
  brand: text(80),
  code: text(60),
  colourHex: z
    .string()
    .trim()
    .refine((v) => v === "" || /^#[0-9a-fA-F]{6}$/.test(v), "Enter a colour like #E8E2D6, or leave it empty"),
  imagePathname: z.string().max(600),
  imageUrl: z
    .string()
    .trim()
    .max(1000, "That link is too long")
    .refine((v) => v === "" || isWebUrl(v), "Enter a full web link starting with https://"),
  supplierId: z.string().refine((v) => v === "" || z.uuid().safeParse(v).success, "Choose a supplier from the list"),
  finish: text(60),
  priceNote: text(120),
  tags: text(300),
  notes: text(2000),
});
export type FinishInput = z.infer<typeof finishSchema>;

export const emptyFinish: FinishInput = { kind: "paint", name: "", brand: "", code: "", colourHex: "", imagePathname: "", imageUrl: "", supplierId: "", finish: "", priceNote: "", tags: "", notes: "" };

// Tags are typed as a comma separated list.
export const parseTags = (v: string) =>
  [...new Set(v.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 12).map((t) => t.slice(0, 30));

export const projectFinishSchema = z.object({
  finishId: z.uuid("Choose a finish from the library"),
  roomId: z.string().refine((v) => v === "" || z.uuid().safeParse(v).success, "Choose a room from the list"),
  location: z.string().trim().min(2, "Say where it goes, like Feature Wall or Floor").max(80, "Keep this under 80 characters"),
});
export type ProjectFinishInput = z.infer<typeof projectFinishSchema>;

export const sampleRequestSchema = z.object({
  description: z.string().trim().min(2, "Say what the sample is, like A4 Swatch").max(200, "Keep this under 200 characters"),
  quantity: z
    .string()
    .trim()
    .refine((v) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 50, "Enter a quantity between 1 and 50"),
  projectId: z.string().refine((v) => v === "" || z.uuid().safeParse(v).success, "Choose a project from the list"),
  dueBackOn: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Choose a date, or leave it empty"),
  notes: text(1000),
});
export type SampleRequestInput = z.infer<typeof sampleRequestSchema>;
export const emptySampleRequest: SampleRequestInput = { description: "", quantity: "1", projectId: "", dueBackOn: "", notes: "" };

export const sampleStatusSchema = z.enum(sampleStatuses);
