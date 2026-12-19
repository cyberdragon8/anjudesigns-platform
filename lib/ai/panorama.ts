import "server-only";
import { generateText } from "ai";
import type { RenderPart } from "@/lib/renders/prompt";
import { aiMocked, models } from "./models";
import type { RenderImage } from "./render-room";

// Sends the photo tour instruction and pictures to the image model and returns the 360 degree picture, with what the
// call cost as the gateway reports it (in US dollars), so each room's cost can be recorded.
export async function generatePanoramaImage(parts: RenderPart[], images: RenderImage[]): Promise<{ image: Buffer; costUsd: number | null }> {
  if (aiMocked()) return { image: images[0].data, costUsd: 0 };
  const content = parts.map((part) =>
    "text" in part ? { type: "text" as const, text: part.text } : { type: "file" as const, mediaType: images[part.image].contentType, data: images[part.image].data },
  );
  const result = await generateText({
    model: models.panorama,
    messages: [{ role: "user", content }],
    // The picture keeps the 2:1 shape of the 360 degree view it is given. 4K is the model's largest size.
    providerOptions: { google: { imageConfig: { imageSize: "4K" } } },
  });
  const image = result.files.find((file) => file.mediaType.startsWith("image/"));
  if (!image) throw new Error("The image model returned no picture");
  const cost = Number((result.providerMetadata?.gateway as { cost?: string } | undefined)?.cost);
  return { image: Buffer.from(image.uint8Array), costUsd: Number.isFinite(cost) ? cost : null };
}
