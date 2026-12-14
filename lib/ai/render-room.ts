import "server-only";
import { generateText } from "ai";
import { aiMocked, models } from "./models";

const mockPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

export type RenderImage = { data: Buffer; contentType: string };

// Sends the instruction and images to the image model, in the order the instruction refers to them, and returns the picture.
export async function renderRoom(prompt: string, images: RenderImage[]): Promise<Buffer> {
  if (aiMocked()) return mockPng;
  const result = await generateText({
    model: models.render,
    messages: [{ role: "user", content: [{ type: "text", text: prompt }, ...images.map((image) => ({ type: "file" as const, mediaType: image.contentType, data: image.data }))] }],
  });
  const image = result.files.find((file) => file.mediaType.startsWith("image/"));
  if (!image) throw new Error("The image model returned no image");
  return Buffer.from(image.uint8Array);
}
