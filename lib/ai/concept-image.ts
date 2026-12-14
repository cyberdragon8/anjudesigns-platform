import "server-only";
import { gateway, generateImage } from "ai";
import type { StyleProfileContent } from "@/lib/db/schema";
import { aiMocked, models } from "./models";

// A valid 1 by 1 PNG, used when AI is mocked in tests.
const mockPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

export function buildConceptPrompt(description: string, roomName: string | null, profile: StyleProfileContent | null) {
  return [
    `Photorealistic interior design photograph${roomName ? ` of a ${roomName.toLowerCase()}` : ""}.`,
    description.trim(),
    profile ? `Design direction: ${profile.summary}` : "",
    profile?.palette.length ? `Colour palette: ${profile.palette.map((c) => c.name).join(", ")}.` : "",
    profile?.materials.length ? `Materials: ${profile.materials.join(", ")}.` : "",
    profile?.avoid.length ? `Avoid: ${profile.avoid.join(", ")}.` : "",
    "Natural daylight, eye level, editorial interiors magazine quality, realistic proportions, no people, no text, no logos.",
  ]
    .filter(Boolean)
    .join(" ");
}

export async function generateConceptImages(prompt: string, count: number): Promise<Buffer[]> {
  if (aiMocked()) return Array.from({ length: count }, () => mockPng);
  const { images } = await generateImage({ model: gateway.image(models.image), prompt, n: count, aspectRatio: "4:3" });
  return images.map((image) => Buffer.from(image.uint8Array));
}
