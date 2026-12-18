import { z } from "zod";
import { BOARD_WIDTH, MAX_ITEMS } from "@/lib/moodboards/layout";

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Choose a colour");
const position = z.number().finite().min(-BOARD_WIDTH).max(BOARD_WIDTH * 2);
const size = z.number().finite().min(1).max(BOARD_WIDTH * 2);

export const moodboardItemSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(["inspiration", "product", "swatch", "text"]),
  refId: z.uuid().nullable(),
  x: position,
  y: position,
  w: size,
  h: size,
  rotation: z.number().finite().min(-360).max(360),
  z: z.number().int().min(0).max(10_000),
  text: z.string().max(400).optional(),
  colour: hex.optional(),
});

export const moodboardSchema = z
  .object({
    aspect: z.enum(["landscape", "portrait", "square"]),
    background: hex,
    items: z.array(moodboardItemSchema).max(MAX_ITEMS, `A board can hold up to ${MAX_ITEMS} things`),
  })
  .refine((b) => b.items.every((i) => (i.kind === "inspiration" || i.kind === "product" ? i.refId != null : true)), "A picture on the board has lost its source");

export type MoodboardInput = z.infer<typeof moodboardSchema>;
