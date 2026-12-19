import { colourParts, colourWord, type SurfaceKind, type SurfaceSpec } from "./materials";

// True size furniture shapes for the 3D scene. Pure: each kind of piece is built from a few simple parts sized
// from the product's width, depth and height, so a 2.3 metre sofa reads as a sofa and not a box.
//
// Parts are in the piece's own space, in metres: x across its width, y up from the floor, z towards its front.

export const furnitureKinds = [
  "sofa",
  "armchair",
  "ottoman",
  "bed",
  "dining-table",
  "coffee-table",
  "side-table",
  "bedside",
  "desk",
  "dining-chair",
  "stool",
  "bench",
  "sideboard",
  "console",
  "shelving",
  "rug",
  "pendant",
  "ceiling-light",
  "floor-lamp",
  "table-lamp",
  "wall-light",
  "mirror",
  "artwork",
  "cushion",
  "throw",
  "bedding",
  "vase",
  "plant",
  "curtain",
  "joinery",
  "other",
] as const;
export type FurnitureKind = (typeof furnitureKinds)[number];

// Where a piece sits: on the floor, on the wall, hung from the ceiling, or on top of another piece.
export type Mount = "floor" | "wall" | "ceiling" | "surface";

const rules: [RegExp, FurnitureKind][] = [
  [/\brugs?\b|runner/, "rug"],
  [/pendant|chandelier|hanging light/, "pendant"],
  [/ceiling light|downlight|oyster|flush mount|batten light/, "ceiling-light"],
  [/floor lamp|standing lamp/, "floor-lamp"],
  [/wall light|sconce|wall lamp/, "wall-light"],
  [/table lamp|desk lamp|bedside lamp|\blamp\b/, "table-lamp"],
  [/mirror/, "mirror"],
  [/artwork|\bart\b|print|painting|canvas|framed|wall art/, "artwork"],
  [/cushion|pillow/, "cushion"],
  [/throw\b|blanket/, "throw"],
  [/quilt|duvet|bedding|bed linen|sheet set|coverlet/, "bedding"],
  [/vase|vessel|bowl|sculpture|object|candle|decor/, "vase"],
  [/plant|tree|\bfig\b|olive tree|planter|\bpot\b/, "plant"],
  [/curtain|drape|sheer|blind/, "curtain"],
  [/bedside|nightstand|night stand/, "bedside"],
  [/coffee table/, "coffee-table"],
  [/side table|end table|accent table|occasional table/, "side-table"],
  [/dining table|kitchen table/, "dining-table"],
  [/\bdesk\b/, "desk"],
  [/console/, "console"],
  [/sideboard|buffet|credenza|tv unit|entertainment unit|media unit|dresser|tallboy|chest of drawers|cabinet|drawers/, "sideboard"],
  [/bookcase|bookshelf|shelving|shelf|shelves|etagere/, "shelving"],
  [/kitchen|island|vanity|wardrobe|joinery|built in|built-in|cupboard|pantry/, "joinery"],
  [/\bbed\b|bed frame|bedhead|headboard/, "bed"],
  [/armchair|accent chair|occasional chair|lounge chair|tub chair|club chair|recliner/, "armchair"],
  [/sofa|couch|lounge|settee|modular|chaise/, "sofa"],
  [/stool/, "stool"],
  [/bench|banquette/, "bench"],
  [/chair|seat/, "dining-chair"],
  [/ottoman|pouf|footstool/, "ottoman"],
  [/table/, "dining-table"],
];

// What kind of piece something is, from its item name, product name and product type.
export function furnitureKind(hint: string): FurnitureKind {
  const text = hint.toLowerCase().replace(/_/g, " ");
  return rules.find(([pattern]) => pattern.test(text))?.[1] ?? "other";
}

export function mountFor(kind: FurnitureKind): Mount {
  if (kind === "pendant" || kind === "ceiling-light") return "ceiling";
  if (kind === "wall-light" || kind === "mirror" || kind === "artwork" || kind === "curtain") return "wall";
  if (kind === "table-lamp" || kind === "cushion" || kind === "throw" || kind === "vase" || kind === "bedding") return "surface";
  return "floor";
}

export const isLight = (kind: FurnitureKind) => kind === "pendant" || kind === "ceiling-light" || kind === "floor-lamp" || kind === "table-lamp" || kind === "wall-light";
// Pieces the viewer can walk over or under, which do not block walking.
export const blocksWalking = (kind: FurnitureKind, mount: Mount) => mount === "floor" && kind !== "rug";

export type PartShape = "box" | "soft" | "cylinder" | "sphere" | "cone" | "disc";
// Which of the piece's materials a part uses.
export type PartSlot = "main" | "accent" | "metal" | "glass" | "shade" | "mirror" | "picture" | "bedding" | "plant" | "soil" | "bulb" | "top";
export type Part = {
  shape: PartShape;
  // The centre of the part.
  at: [number, number, number];
  // Width, height and depth. For a cylinder, cone or sphere the width and depth are diameters.
  size: [number, number, number];
  slot: PartSlot;
  // A turn about the x axis, for discs that face forward such as a round mirror.
  tiltX?: number;
};

const box = (x: number, y0: number, z: number, w: number, h: number, d: number, slot: PartSlot = "main"): Part => ({ shape: "box", at: [x, y0 + h / 2, z], size: [w, h, d], slot });
const soft = (x: number, y0: number, z: number, w: number, h: number, d: number, slot: PartSlot = "main"): Part => ({ shape: "soft", at: [x, y0 + h / 2, z], size: [w, h, d], slot });
const cyl = (x: number, y0: number, z: number, dia: number, h: number, slot: PartSlot = "main", depth = dia): Part => ({ shape: "cylinder", at: [x, y0 + h / 2, z], size: [dia, h, depth], slot });
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function legs(w: number, d: number, h: number, inset: number, thickness: number, slot: PartSlot = "accent", round = true): Part[] {
  const x = w / 2 - inset;
  const z = d / 2 - inset;
  return [
    [-x, -z],
    [x, -z],
    [-x, z],
    [x, z],
  ].map(([lx, lz]) => (round ? cyl(lx, 0, lz, thickness, h, slot) : box(lx, 0, lz, thickness, h, thickness, slot)));
}

const isRound = (w: number, d: number, hint: string) => /round|circular|oval|drum|disc|orb|globe/i.test(hint) || Math.abs(w - d) / Math.max(w, d) < 0.04;

// The parts of a piece of the given kind and size. Sizes are in metres. Nothing returned is outside the size given.
export function furnitureParts(kind: FurnitureKind, width: number, depth: number, height: number, hint = ""): Part[] {
  const w = Math.max(0.02, width);
  const d = Math.max(0.01, depth);
  const h = Math.max(0.005, height);
  switch (kind) {
    case "sofa":
    case "armchair": {
      const leg = clamp(h * 0.1, 0.03, 0.12);
      const arm = clamp(w * 0.09, 0.1, 0.22);
      const back = clamp(d * 0.24, 0.14, 0.28);
      const seat = clamp(h * 0.56, 0.36, 0.5);
      const cushion = 0.13;
      const inner = w - arm * 2;
      const count = kind === "armchair" ? 1 : inner > 2.1 ? 3 : inner > 1.2 ? 2 : 1;
      const each = inner / count;
      const seatDepth = d - back;
      const parts: Part[] = [
        ...legs(w, d, leg, 0.07, 0.035),
        soft(0, leg, 0, w, seat - cushion - leg, d),
        soft(0, leg, -d / 2 + back / 2, w, h - leg, back),
        soft(-w / 2 + arm / 2, leg, 0, arm, Math.min(h, seat + 0.2) - leg, d),
        soft(w / 2 - arm / 2, leg, 0, arm, Math.min(h, seat + 0.2) - leg, d),
      ];
      for (let i = 0; i < count; i++) {
        const x = -inner / 2 + each * (i + 0.5);
        parts.push(soft(x, seat - cushion, -d / 2 + back + seatDepth / 2, each - 0.01, cushion, seatDepth - 0.01));
        // Back cushions lean on the back, between the arms.
        parts.push(soft(x, seat, -d / 2 + back + 0.08, each - 0.02, Math.max(0.1, h - seat - 0.06), 0.16));
      }
      return parts;
    }
    case "ottoman":
      return isRound(w, d, hint) ? [cyl(0, 0, 0, w, h, "main", d)] : [soft(0, 0, 0, w, h, d)];
    case "bed": {
      const head = clamp(d * 0.04, 0.05, 0.1);
      const base = clamp(h * 0.3, 0.2, 0.36);
      const mattress = 0.24;
      const bedDepth = d - head;
      const z = -d / 2 + head + bedDepth / 2;
      return [
        ...legs(w, bedDepth, 0.06, 0.08, 0.05, "accent", false).map((p) => ({ ...p, at: [p.at[0], p.at[1], p.at[2] + head / 2] as [number, number, number] })),
        soft(0, 0.06, z, w, base - 0.06, bedDepth),
        soft(0, 0, -d / 2 + head / 2, w, h, head),
        soft(0, base, z + 0.02, w - 0.06, mattress, bedDepth - 0.08, "bedding"),
        // The quilt over the lower two thirds, and two pillows at the head.
        soft(0, base + mattress - 0.01, z + bedDepth * 0.16, w - 0.02, 0.05, bedDepth * 0.66, "bedding"),
        soft(-w / 4 + 0.02, base + mattress, -d / 2 + head + 0.25, w / 2 - 0.12, 0.13, 0.4, "bedding"),
        soft(w / 4 - 0.02, base + mattress, -d / 2 + head + 0.25, w / 2 - 0.12, 0.13, 0.4, "bedding"),
      ];
    }
    case "dining-table":
    case "coffee-table":
    case "desk": {
      const top = kind === "coffee-table" ? 0.04 : 0.035;
      if (isRound(w, d, hint)) {
        if (kind === "coffee-table" && h < 0.5) return [cyl(0, h - top, 0, w, top, "main", d), cyl(0, 0, 0, w * 0.72, h - top, "main", d * 0.72)];
        return [cyl(0, h - top, 0, w, top, "main", d), cyl(0, 0.03, 0, Math.min(0.14, w * 0.15), h - top - 0.03, "main"), cyl(0, 0, 0, Math.min(0.6, w * 0.55), 0.03, "main")];
      }
      const parts = [box(0, h - top, 0, w, top, d), ...legs(w, d, h - top, 0.06, kind === "coffee-table" ? 0.05 : 0.055, "main", false)];
      if (kind === "desk") parts.push(box(w / 2 - 0.25, h - top - 0.14, 0, 0.42, 0.14, d - 0.1));
      if (kind === "coffee-table" && h > 0.3) parts.push(box(0, 0.08, 0, w - 0.14, 0.02, d - 0.14));
      return parts;
    }
    case "side-table":
      if (isRound(w, d, hint)) return [cyl(0, h - 0.03, 0, w, 0.03, "main", d), cyl(0, 0, 0, Math.min(0.08, w * 0.2), h - 0.03, "accent"), cyl(0, 0, 0, w * 0.6, 0.02, "accent", d * 0.6)];
      return [box(0, h - 0.03, 0, w, 0.03, d), ...legs(w, d, h - 0.03, 0.03, 0.03, "accent", false)];
    case "bedside":
    case "sideboard": {
      const leg = clamp(h * 0.14, 0.06, 0.16);
      const doors = kind === "bedside" ? 1 : Math.max(2, Math.round(w / 0.5));
      const parts = [...legs(w, d, leg, 0.05, 0.035, "accent", false), box(0, leg, 0, w, h - leg, d)];
      // A shallow groove between each door or drawer front.
      for (let i = 1; i < doors; i++) parts.push(box(-w / 2 + (w / doors) * i, leg + 0.02, d / 2, 0.006, h - leg - 0.04, 0.004, "accent"));
      if (kind === "bedside") parts.push(box(0, leg + (h - leg) * 0.55, d / 2, w - 0.04, 0.006, 0.004, "accent"));
      return parts;
    }
    case "console":
      return [box(0, h - 0.03, 0, w, 0.03, d), ...legs(w, d, h - 0.03, 0.03, 0.035, "main", false), box(0, 0.14, 0, w - 0.06, 0.025, d - 0.04)];
    case "shelving": {
      const shelves = Math.max(2, Math.round(h / 0.36));
      const parts = [box(-w / 2 + 0.01, 0, 0, 0.02, h, d), box(w / 2 - 0.01, 0, 0, 0.02, h, d), box(0, 0, -d / 2 + 0.005, w, h, 0.01)];
      for (let i = 0; i <= shelves; i++) parts.push(box(0, Math.min(h - 0.02, (h / shelves) * i), 0, w - 0.04, 0.02, d));
      return parts;
    }
    case "joinery":
      return [box(0, 0, 0.02, w - 0.02, 0.1, d - 0.06, "accent"), box(0, 0.1, 0, w, h - 0.14, d), box(0, h - 0.04, 0.01, w + 0.01, 0.04, d + 0.02, "top")];
    case "dining-chair": {
      const seat = clamp(h * 0.57, 0.4, 0.48);
      const back = 0.04;
      return [...legs(w, d, seat - 0.04, 0.04, 0.032, "accent"), box(0, seat - 0.04, 0.01, w, 0.05, d - 0.02), box(0, seat + 0.06, -d / 2 + back / 2 + 0.02, w - 0.04, h - seat - 0.08, back, "accent"), ...[-1, 1].map((s) => cyl((s * (w - 0.08)) / 2, seat - 0.04, -d / 2 + 0.04, 0.032, h - seat + 0.04, "accent"))];
    }
    case "stool":
      return isRound(w, d, hint) ? [cyl(0, h - 0.05, 0, w, 0.05, "main", d), ...legs(w * 0.8, d * 0.8, h - 0.05, 0.03, 0.03, "accent"), box(0, h * 0.3, 0, w * 0.7, 0.02, 0.02, "accent")] : [box(0, h - 0.05, 0, w, 0.05, d), ...legs(w, d, h - 0.05, 0.03, 0.03, "accent")];
    case "bench":
      return [soft(0, h - 0.08, 0, w, 0.08, d), ...legs(w, d, h - 0.08, 0.05, 0.04, "accent", false)];
    case "rug":
      return [box(0, 0, 0, w, Math.min(0.02, h), d)];
    case "pendant": {
      // Hung from the ceiling: the scene drops the piece so its top meets the ceiling. The cord is added there.
      const glass = /glass|orb|globe/i.test(hint);
      if (glass) return [{ shape: "sphere", at: [0, h / 2, 0], size: [w, h, d], slot: "glass" }, { shape: "sphere", at: [0, h / 2, 0], size: [0.07, 0.07, 0.07], slot: "bulb" }, cyl(0, h - 0.03, 0, 0.08, 0.03, "metal")];
      return [{ shape: "cone", at: [0, h / 2, 0], size: [w, h, d], slot: "shade" }, { shape: "sphere", at: [0, h * 0.25, 0], size: [0.08, 0.08, 0.08], slot: "bulb" }];
    }
    case "ceiling-light":
      return [{ shape: "disc", at: [0, h / 2, 0], size: [w, h, d], slot: "shade" }];
    case "floor-lamp": {
      const shade = clamp(h * 0.22, 0.2, 0.45);
      return [cyl(0, 0, 0, Math.min(w, 0.3), 0.025, "metal"), cyl(0, 0.025, 0, 0.025, h - shade - 0.025, "metal"), { shape: "cone", at: [0, h - shade / 2, 0], size: [w, shade, d], slot: "shade" }, { shape: "sphere", at: [0, h - shade * 0.6, 0], size: [0.07, 0.07, 0.07], slot: "bulb" }];
    }
    case "table-lamp": {
      const shade = h * 0.42;
      return [cyl(0, 0, 0, w * 0.55, h - shade, "main", d * 0.55), { shape: "cone", at: [0, h - shade / 2, 0], size: [w, shade, d], slot: "shade" }, { shape: "sphere", at: [0, h - shade * 0.6, 0], size: [0.06, 0.06, 0.06], slot: "bulb" }];
    }
    case "wall-light":
      return [box(0, h * 0.35, -d / 2 + 0.01, Math.min(w, 0.12), Math.min(h, 0.12), 0.02, "metal"), cyl(0, h * 0.4, -d / 2 + 0.08, 0.015, 0.015, "metal", d * 0.6), { shape: "cone", at: [0, h * 0.55, d * 0.1], size: [w, h * 0.5, Math.min(w, d)], slot: "shade" }];
    case "mirror":
      if (isRound(w, h, hint)) return [{ shape: "disc", at: [0, h / 2, 0], size: [w, d, h], slot: "accent", tiltX: Math.PI / 2 }, { shape: "disc", at: [0, h / 2, 0.004], size: [w - 0.06, d, h - 0.06], slot: "mirror", tiltX: Math.PI / 2 }];
      return [box(0, 0, 0, w, h, d * 0.8, "accent"), box(0, 0.03, 0.004, w - 0.06, h - 0.06, d * 0.8, "mirror")];
    case "artwork":
      return [box(0, 0, 0, w, h, Math.min(d, 0.04), "accent"), box(0, 0.035, 0.004, w - 0.07, h - 0.07, Math.min(d, 0.04), "picture")];
    case "cushion":
      // Stood up against the back of a sofa or bed, so the largest side faces forward.
      return [soft(0, 0, 0, w * 0.92, Math.min(w, d) * 0.85, Math.min(h, 0.18))];
    case "throw":
    case "bedding":
      return [soft(0, 0, 0, w, Math.min(0.03, h), d)];
    case "vase":
      return [{ shape: "cylinder", at: [0, h / 2, 0], size: [w, h, d], slot: "main" }];
    case "plant": {
      const pot = clamp(h * 0.3, 0.15, 0.4);
      return [cyl(0, 0, 0, Math.min(w, 0.45), pot, "main", Math.min(d, 0.45)), cyl(0, pot - 0.02, 0, Math.min(w, 0.45) * 0.9, 0.02, "soil"), { shape: "sphere", at: [0, pot + (h - pot) * 0.55, 0], size: [w, (h - pot) * 0.9, d], slot: "plant" }];
    }
    case "curtain":
      return [soft(0, 0, 0, w, h, Math.min(d, 0.12))];
    default:
      return [soft(0, 0, 0, w, h, d)];
  }
}

// What a piece is made of: its main material and the colour of its frame, legs and trim.
export type PieceMaterials = { main: SurfaceSpec; accent: SurfaceSpec; metal: SurfaceSpec; bedding: SurfaceSpec; shade: SurfaceSpec };

const upholstered = new Set<FurnitureKind>(["sofa", "armchair", "ottoman", "bed", "cushion", "throw", "bedding", "bench", "curtain", "rug"]);

function materialKind(kind: FurnitureKind, text: string): SurfaceKind {
  if (kind === "rug") return /jute|sisal|seagrass/.test(text) ? "rattan" : "carpet";
  if (kind === "plant") return /terracotta|clay/.test(text) ? "ceramic" : "ceramic";
  if (kind === "vase" || kind === "table-lamp") return /glass/.test(text) ? "glass" : /metal|brass|steel|iron/.test(text) ? "metal" : "ceramic";
  if (/leather/.test(text) && upholstered.has(kind)) return "leather";
  if (upholstered.has(kind)) return "fabric";
  if (/marble|travertine|stone|granite|terrazzo|limestone|quartz/.test(text)) return "stone";
  if (/rattan|cane|wicker|paper cord|seagrass/.test(text) && kind !== "dining-chair") return "rattan";
  if (/\bglass\b/.test(text) && (kind === "coffee-table" || kind === "side-table")) return "glass";
  if (/lacquer|painted|two pack|2 pac|polyurethane|laminate|melamine/.test(text)) return "plaster";
  if (/steel|iron|aluminium|aluminum|metal|brass/.test(text) && !/oak|walnut|timber|wood|ash/.test(text)) return "metal";
  return "timber";
}

const pick = <T,>(list: T[], test: (t: T) => boolean) => list.find(test) ?? null;

// Colours and materials for a piece, from its recorded colour words and materials.
export function pieceMaterials(kind: FurnitureKind, look: { colour: string | null; materials: string | null; hint: string }, fallbackColour: string): PieceMaterials {
  const text = `${look.materials ?? ""} ${look.hint}`.toLowerCase();
  const parts = colourParts(look.colour);
  const mainKind = materialKind(kind, text);
  const wantsWood = mainKind === "timber";
  const mainPart = (wantsWood ? pick(parts, (p) => p.wood) : pick(parts, (p) => !p.wood)) ?? parts[0] ?? null;
  const main: SurfaceSpec = { kind: mainKind, colour: mainPart?.hex ?? fallbackColour };
  // The frame: a second colour when there is one, or a wood or metal named in the materials, or a light oak.
  const other = parts.find((p) => p !== mainPart) ?? null;
  const materialWood = colourWord(look.materials?.match(/\b(oak|walnut|teak|ash|timber|wood|ebony|black|brass|chrome|nickel|bronze)\b/i)?.[0] ?? null);
  const frameIsMetal = /\b(brass|steel|iron|chrome|nickel|bronze|black metal|powder ?coat)/.test(text) && !/oak|walnut|teak|ash|timber|wood/.test(look.materials?.toLowerCase() ?? "");
  const accentColour = mainKind === "timber" || mainKind === "stone" ? (other?.hex ?? materialWood?.hex ?? main.colour) : (other?.hex ?? materialWood?.hex ?? "#b8925f");
  const accent: SurfaceSpec = { kind: frameIsMetal ? "metal" : mainKind === "stone" && !other ? "metal" : kind === "dining-chair" && /cord|rattan|cane/.test(text) ? "timber" : "timber", colour: accentColour };
  const brass = /brass|gold/.test(text);
  const metal: SurfaceSpec = { kind: "metal", colour: brass ? "#b5964f" : /chrome|nickel|steel/.test(text) ? "#c9ccd0" : /black/.test(text) ? "#2b2a28" : "#b5964f" };
  const bedding: SurfaceSpec = { kind: "fabric", colour: "#f1ede4" };
  const shade: SurfaceSpec = { kind: "shade", colour: kind === "pendant" || kind === "floor-lamp" || kind === "table-lamp" || kind === "wall-light" ? (/linen|fabric|paper|shade/.test(text) ? (colourWord(look.colour)?.hex ?? "#efe6d6") : main.colour) : main.colour };
  // A chair with a woven seat shows it on the seat, and its frame in the wood.
  if (kind === "dining-chair" && /cord|rattan|cane|rush|wicker/.test(text)) return { main: { kind: "rattan", colour: "#c9b48f" }, accent: { kind: "timber", colour: main.kind === "timber" ? main.colour : accentColour }, metal, bedding, shade };
  if (kind === "table-lamp") return { main, accent, metal, bedding, shade: { kind: "shade", colour: /linen|fabric|paper/.test(text) ? "#efe6d6" : main.colour } };
  return { main, accent, metal, bedding, shade };
}
