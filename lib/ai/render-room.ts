import "server-only";
import { generateText } from "ai";
import type { RenderPart } from "@/lib/renders/prompt";
import { aiMocked, models } from "./models";

const mockPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

export type RenderImage = { data: Buffer; contentType: string };

// Sends the instruction and images to the image model, each picture where the instruction places it, and returns the picture.
export async function renderRoom(parts: RenderPart[], images: RenderImage[]): Promise<Buffer> {
  if (aiMocked()) return mockPng;
  const content = parts.map((part) =>
    "text" in part ? { type: "text" as const, text: part.text } : { type: "file" as const, mediaType: images[part.image].contentType, data: images[part.image].data },
  );
  const result = await generateText({ model: models.render, messages: [{ role: "user", content }] });
  const image = result.files.find((file) => file.mediaType.startsWith("image/"));
  if (!image) throw new Error("The image model returned no image");
  return Buffer.from(image.uint8Array);
}
