import type { StyleProfileContent } from "@/lib/db/schema";

// Builds the instruction sent to the image model for a room render. Pure, so it can be tested and shown to the designer.

export type RenderItem = { slot: string; quantity: number; productName: string; materials: string | null; colour: string | null; sizeText: string | null; hasImage: boolean };

export const RENDER_CAPTION = "Indicative visualisation only. Colours, proportions and products may differ from what is supplied.";
// Product pictures sent with a render. The image model accepts up to 14 images, and one is kept for the starting picture.
export const MAX_REFERENCE_IMAGES = 12;

// The message sent to the image model, in order. A number stands for that image in the list of pictures sent.
// Each product's picture follows straight after its name, which keeps the model from mixing products up.
export type RenderPart = { text: string } | { image: number };

// finishes: the paints, tiles, floors and fabrics chosen for the room, one line each, such as
// "Feature wall: Dulux Natural White (paint, low sheen, #ece6da)".
export function buildRenderPrompt(input: { roomName: string; roomSize: string | null; baseKind: "photo" | "view" | "none"; profile: StyleProfileContent | null; items: RenderItem[]; notes: string | null; finishes?: string[] }): { prompt: string; imageOrder: string[]; parts: RenderPart[] } {
  const lines: string[] = [];
  const imageOrder: string[] = [];
  const parts: RenderPart[] = [];
  let pending: string[] = [];
  const say = (...text: string[]) => {
    lines.push(...text);
    pending.push(...text);
  };
  const show = (label: string) => {
    if (pending.length) parts.push({ text: pending.join("\n") });
    pending = [];
    parts.push({ image: imageOrder.length });
    imageOrder.push(label);
  };
  const next = () => imageOrder.length + 1;

  if (input.baseKind === "photo") {
    say(`Image ${next()} is a photograph of a client's ${input.roomName.toLowerCase()} as it is today:`);
    show("The room as it is now");
    say(`Create a photorealistic interior design photograph of this same room after it has been restyled. Keep the room itself exactly as it is: the same walls, windows, doors, ceiling, fixed joinery, floor area and camera position. Remove all of the existing loose furniture, rugs, lighting and decoration, and furnish it with only the pieces listed below.`);
  } else if (input.baseKind === "view") {
    say(`Image ${next()} is a view from a 3D model of a ${input.roomName.toLowerCase()}. It shows the true shape of the room: where the walls, doorways and windows are, and the camera position. Its floors, walls and lighting are a rough guide to the chosen finishes. The simple furniture shapes in it mark where each piece sits and how big it is:`);
    show("View from the 3D plan");
    say(`Create a photorealistic interior design photograph of this same room, finished and furnished. Keep the walls, doorways, windows and camera position exactly as shown. Give the room realistic floors, wall finishes, ceiling, skirting, window frames and natural daylight. Replace the simple furniture shapes with the real pieces listed below, at the same size and in the same places.`);
  } else {
    say(`Create a photorealistic interior design photograph of a ${input.roomName.toLowerCase()}, furnished with only the pieces listed below.`);
  }

  if (input.roomSize) say(`The room measures ${input.roomSize}. Keep furniture in true proportion to it.`);

  if (input.profile) {
    say(`Design direction: ${input.profile.summary}`);
    if (input.profile.palette.length) say(`Colour palette: ${input.profile.palette.map((c) => c.name || c.hex).join(", ")}.`);
    if (input.profile.avoid.length) say(`Avoid: ${input.profile.avoid.join(", ")}.`);
  }

  if (input.items.length) {
    say(
      "The room contains exactly these pieces. Each is a real product the studio will supply. Show every one of them, and nothing else.",
      "Reproduce each product faithfully from its photo: the same shape, proportions, legs or base, materials, colours and details. Do not restyle, simplify or substitute any of them.",
    );
    const limit = MAX_REFERENCE_IMAGES + (input.baseKind === "none" ? 0 : 1);
    for (const item of input.items) {
      const details = [item.materials, item.colour, item.sizeText].filter(Boolean).join(", ");
      const line = `- ${item.quantity > 1 ? `${item.quantity} x ` : ""}${item.slot}: ${item.productName}${details ? ` (${details})` : ""}.`;
      if (item.hasImage && imageOrder.length < limit) {
        say(`${line} Image ${next()} is this exact product:`);
        show(`${item.slot}: ${item.productName}`);
      } else {
        say(line);
      }
    }
  }

  const finishes = (input.finishes ?? []).map((f) => f.trim()).filter(Boolean).slice(0, 12);
  if (finishes.length) say(`Finishes: ${finishes.join("; ")}.`);
  say(
    "Do not add any furniture, lighting, rugs, cushions, throws, bedding, curtains, art, mirrors, plants, flowers, vases, books, bowls or other objects that are not in the list. If something is not listed, leave that space empty. A sparse room is correct.",
    finishes.length
      ? "Apply the finishes listed above to the surfaces they name. Any surface without a listed finish stays as it is now, or plain and neutral."
      : input.baseKind === "photo"
        ? "Keep the walls, floor and ceiling as they are in the photograph."
        : "Keep the walls, floor and ceiling plain and neutral: white walls, a light timber floor and a white ceiling.",
  );
  if (input.notes?.trim()) say(`Designer's notes: ${input.notes.trim()}`);
  say("Style of image: editorial interiors photography, eye level, natural daylight, realistic materials and shadows, true to life proportions. No people, no text, no logos, no watermarks.");
  parts.push({ text: pending.join("\n") });
  return { prompt: lines.join("\n"), imageOrder, parts };
}

// For a message where the text comes first and the pictures follow, in order.
export const textThenImages = (text: string, count: number): RenderPart[] => [{ text }, ...Array.from({ length: count }, (_, image) => ({ image }))];

// The instruction for changing one piece in a finished render and leaving the rest alone.
export function buildEditPrompt(input: { roomName: string; item: RenderItem; notes: string | null }): string {
  const { item } = input;
  const details = [item.materials, item.colour, item.sizeText].filter(Boolean).join(", ");
  return [
    `Image 1 is a finished interior render of a ${input.roomName.toLowerCase()}.`,
    `Change one thing only: the ${item.slot.toLowerCase()}. Replace it with ${item.quantity > 1 ? `${item.quantity} of ` : ""}this product: ${item.productName}${details ? ` (${details})` : ""}.`,
    item.hasImage ? "Image 2 shows this exact product. Reproduce it faithfully: the same shape, proportions, legs or base, materials, colours and details." : "",
    "Keep everything else exactly as it is in image 1: the room, the camera position, the lighting, every other piece of furniture, the rug, the art and the styling. Put the new piece in the same place and at a true to life size, with matching light and shadow.",
    input.notes?.trim() ? `Designer's notes: ${input.notes.trim()}` : "",
    "No people, no text, no logos, no watermarks.",
  ]
    .filter(Boolean)
    .join("\n");
}
