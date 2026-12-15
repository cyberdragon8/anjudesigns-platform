import type { StyleProfileContent } from "@/lib/db/schema";

// Builds the instruction sent to the image model for a room render. Pure, so it can be tested and shown to the designer.

export type RenderItem = { slot: string; quantity: number; productName: string; materials: string | null; colour: string | null; sizeText: string | null; hasImage: boolean };

export const RENDER_CAPTION = "Indicative visualisation only. Colours, proportions and products may differ from what is supplied.";
export const MAX_REFERENCE_IMAGES = 6;

export function buildRenderPrompt(input: { roomName: string; roomSize: string | null; baseKind: "photo" | "view" | "none"; profile: StyleProfileContent | null; items: RenderItem[]; notes: string | null }): { prompt: string; imageOrder: string[] } {
  const lines: string[] = [];
  const imageOrder: string[] = [];
  let n = 0;

  if (input.baseKind === "photo") {
    n++;
    imageOrder.push("The room as it is now");
    lines.push(
      `Image ${n} is a photograph of a client's ${input.roomName.toLowerCase()} as it is today.`,
      `Create a photorealistic interior design photograph of this same room after it has been restyled. Keep the room itself exactly as it is: the same walls, windows, doors, ceiling, fixed joinery, floor area and camera position. Replace the existing loose furniture, rugs, lighting and decoration with the scheme described below.`,
    );
  } else if (input.baseKind === "view") {
    n++;
    imageOrder.push("View from the 3D plan");
    lines.push(
      `Image ${n} is a plain view from a 3D model of a ${input.roomName.toLowerCase()}. It shows the true shape of the room: where the walls, doorways and windows are, and the camera position. Any plain boxes in it mark where furniture sits and how big it is.`,
      `Create a photorealistic interior design photograph of this same room, finished and furnished. Keep the walls, doorways, windows and camera position exactly as shown. Give the room realistic floors, wall finishes, ceiling, skirting, window frames and natural daylight. Replace any plain boxes with the real furniture described below.`,
    );
  } else {
    lines.push(`Create a photorealistic interior design photograph of a ${input.roomName.toLowerCase()}, furnished and styled as described below.`);
  }

  if (input.roomSize) lines.push(`The room measures ${input.roomSize}. Keep furniture in true proportion to it.`);

  if (input.profile) {
    lines.push(`Design direction: ${input.profile.summary}`);
    if (input.profile.palette.length) lines.push(`Colour palette: ${input.profile.palette.map((c) => c.name || c.hex).join(", ")}.`);
    if (input.profile.materials.length) lines.push(`Materials and finishes: ${input.profile.materials.join(", ")}.`);
    if (input.profile.avoid.length) lines.push(`Avoid: ${input.profile.avoid.join(", ")}.`);
  }

  if (input.items.length) {
    lines.push("The room contains these specific pieces. Show each one, and do not add other major furniture:");
    for (const item of input.items) {
      let reference = "";
      if (item.hasImage && n < MAX_REFERENCE_IMAGES + (input.baseKind === "none" ? 0 : 1)) {
        n++;
        imageOrder.push(`${item.slot}: ${item.productName}`);
        reference = ` Image ${n} shows this exact product. Match its shape, colour and material closely.`;
      }
      const details = [item.materials, item.colour, item.sizeText].filter(Boolean).join(", ");
      lines.push(`- ${item.quantity > 1 ? `${item.quantity} x ` : ""}${item.slot}: ${item.productName}${details ? ` (${details})` : ""}.${reference}`);
    }
  }

  if (input.notes?.trim()) lines.push(`Designer's notes: ${input.notes.trim()}`);
  lines.push("Style of image: editorial interiors photography, eye level, natural daylight, realistic materials and shadows, true to life proportions. No people, no text, no logos, no watermarks.");
  return { prompt: lines.join("\n"), imageOrder };
}

// The instruction for changing one piece in a finished render and leaving the rest alone.
export function buildEditPrompt(input: { roomName: string; item: RenderItem; notes: string | null }): string {
  const { item } = input;
  const details = [item.materials, item.colour, item.sizeText].filter(Boolean).join(", ");
  return [
    `Image 1 is a finished interior render of a ${input.roomName.toLowerCase()}.`,
    `Change one thing only: the ${item.slot.toLowerCase()}. Replace it with ${item.quantity > 1 ? `${item.quantity} of ` : ""}this product: ${item.productName}${details ? ` (${details})` : ""}.`,
    item.hasImage ? "Image 2 shows this exact product. Match its shape, colour and material closely." : "",
    "Keep everything else exactly as it is in image 1: the room, the camera position, the lighting, every other piece of furniture, the rug, the art and the styling. Put the new piece in the same place and at a true to life size, with matching light and shadow.",
    input.notes?.trim() ? `Designer's notes: ${input.notes.trim()}` : "",
    "No people, no text, no logos, no watermarks.",
  ]
    .filter(Boolean)
    .join("\n");
}
