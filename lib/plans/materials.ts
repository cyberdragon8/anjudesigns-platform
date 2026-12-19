import type { SceneFinish } from "./scene";

// What each surface in the 3D scene is made of. Pure: the scene model decides the kind and colour of every
// surface here, and the browser turns each kind into a material with a drawn texture (components/plans/scene-materials.ts).

export const surfaceKinds = ["plaster", "timber", "stone", "tile", "carpet", "concrete", "fabric", "leather", "rattan", "metal", "glass", "ceramic", "mirror", "paper", "plant", "shade"] as const;
export type SurfaceKind = (typeof surfaceKinds)[number];

export type SurfaceSpec = {
  kind: SurfaceKind;
  // #rrggbb. Textures are drawn in light greys and tinted by this colour.
  colour: string;
  // A picture served by our own routes, used to work out a colour when none is recorded. Never another site's address.
  image?: string | null;
};

export const surfaceKey = (s: SurfaceSpec) => `${s.kind}:${s.colour}${s.image ? `:${s.image}` : ""}`;

// The surfaces of one room.
export type RoomSurfaces = { floor: SurfaceSpec; walls: SurfaceSpec; ceiling: SurfaceSpec; skirting: SurfaceSpec; joinery: SurfaceSpec | null; benchtop: SurfaceSpec | null };
export type SurfaceTarget = keyof RoomSurfaces;

// Tasteful neutrals used where the project has not chosen a finish.
export const NEUTRALS = {
  oak: "#c29a6b",
  wallWhite: "#efebe4",
  ceilingWhite: "#f7f5f0",
  skirting: "#f3f1eb",
  carpet: "#cbc2b4",
  porcelain: "#d8d3ca",
  concrete: "#b9b5ae",
  paver: "#cfc8bb",
  exterior: "#e6e0d6",
  joinery: "#ece8e0",
  benchtop: "#e9e6e0",
} as const;

const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (value: string | null | undefined): value is string => typeof value === "string" && HEX.test(value);

// Colour words used for products and finishes, matched as whole words. Earlier in the text wins.
export const colourWords: [string, string][] = [
  ["warm white", "#f1ece2"],
  ["white", "#f2efe8"],
  ["ivory", "#eee6d3"],
  ["cream", "#ece2cc"],
  ["sea salt", "#e4e1d8"],
  ["oatmeal", "#d9ccb4"],
  ["oat", "#d9ccb4"],
  ["flax", "#d4c7ac"],
  ["linen", "#d8cfbf"],
  ["beige", "#d6c4a5"],
  ["greige", "#c9bfb1"],
  ["taupe", "#a89a8a"],
  ["mushroom", "#b3a593"],
  ["sand", "#d2bf9b"],
  ["natural", "#cdb894"],
  ["travertine", "#d8c8ad"],
  ["terrazzo", "#ddd6cb"],
  ["marble", "#e6e2da"],
  ["stone", "#bdb4a6"],
  ["concrete", "#b9b5ae"],
  ["clay", "#c08d6f"],
  ["smoke", "#8f8a84"],
  ["slate", "#5f6266"],
  ["grey", "#9a9a96"],
  ["gray", "#9a9a96"],
  ["charcoal", "#45464a"],
  ["black", "#2b2a28"],
  ["ebony", "#2e2722"],
  ["brown", "#6f5440"],
  ["walnut", "#5b4130"],
  ["teak", "#8a5a35"],
  ["ash", "#cdb48f"],
  ["oak", "#b8925f"],
  ["timber", "#a47b52"],
  ["wood", "#a47b52"],
  ["rattan", "#c4a06c"],
  ["cane", "#c4a06c"],
  ["tan", "#b48a5f"],
  ["caramel", "#a8723f"],
  ["cognac", "#8e5131"],
  ["rust", "#a2542f"],
  ["terracotta", "#b5603f"],
  ["sage", "#9aa58b"],
  ["olive", "#6f6d3f"],
  ["green", "#6d7d5c"],
  ["navy", "#2e3a52"],
  ["blue", "#4f6a85"],
  ["blush", "#e0b8ae"],
  ["pink", "#d7a7a0"],
  ["mustard", "#c39a3a"],
  ["yellow", "#d8b54a"],
  ["brass", "#b5964f"],
  ["gold", "#b9965a"],
  ["bronze", "#7d5f3d"],
  ["chrome", "#c9ccd0"],
  ["nickel", "#b8b7b2"],
  ["red", "#9b3b33"],
];

const WOODS = new Set(["oak", "walnut", "teak", "ash", "timber", "wood", "ebony"]);

// The first colour word in the text, or null.
export function colourWord(text: string | null | undefined): { word: string; hex: string } | null {
  if (!text) return null;
  const lower = text.toLowerCase();
  let best: { at: number; word: string; hex: string } | null = null;
  for (const [word, hex] of colourWords) {
    const at = lower.search(new RegExp(`\\b${word}\\b`));
    if (at >= 0 && (!best || at < best.at || (at === best.at && word.length > best.word.length))) best = { at, word, hex };
  }
  return best ? { word: best.word, hex: best.hex } : null;
}

// A colour description with more than one part, such as "Natural Oak and Flax", split into its parts.
export function colourParts(text: string | null | undefined): { hex: string; wood: boolean }[] {
  if (!text) return [];
  return text
    .split(/\s+and\s+|\s*[/,&+]\s*|\s+with\s+/i)
    .flatMap((part) => {
      const found = colourWord(part);
      if (!found) return [];
      return [{ hex: found.hex, wood: WOODS.has(found.word) || /\b(oak|walnut|teak|ash|timber|wood)\b/i.test(part) }];
    });
}

// Which surface of a room a finish belongs on, from where the studio said it goes and what kind it is.
export function finishTarget(location: string, kind: SceneFinish["kind"]): SurfaceTarget | null {
  const where = location.toLowerCase();
  if (/feature|splash|shower|niche|accent|wet ?wall|backsplash/.test(where)) return null;
  if (/ceiling/.test(where)) return "ceiling";
  if (/skirting|architrave|trim|door frame|doors?\b|window frame/.test(where)) return "skirting";
  if (/bench|counter|worktop/.test(where)) return "benchtop";
  if (/joinery|cabinet|cupboard|kitchen|vanity|wardrobe|robe|shelv|island|drawer/.test(where)) return "joinery";
  if (/floor|carpet|rug/.test(where)) return "floor";
  if (/wall|paint/.test(where)) return "walls";
  if (kind === "flooring") return "floor";
  if (kind === "paint" || kind === "wallpaper") return "walls";
  return null;
}

// The kind of surface a finish is, from its kind and the words in its name and sheen.
export function finishSurfaceKind(f: Pick<SceneFinish, "kind" | "name" | "finish">, target: SurfaceTarget): SurfaceKind {
  const words = `${f.name} ${f.finish ?? ""}`.toLowerCase();
  if (target === "walls" || target === "ceiling" || target === "skirting") return /tile|porcelain|ceramic|zellige|mosaic/.test(words) || f.kind === "tile" ? "tile" : /timber|oak|panel|batten|v ?groove/.test(words) && f.kind === "timber" ? "timber" : "plaster";
  if (/carpet|wool|loop|pile|twist|berber|sisal|seagrass/.test(words)) return "carpet";
  if (/concrete|microcement|polished cement/.test(words)) return "concrete";
  if (/marble|travertine|limestone|granite|quartz|stone|terrazzo|onyx|caesarstone|quartzite/.test(words) || f.kind === "stone") return "stone";
  if (/tile|porcelain|ceramic|zellige|mosaic|encaustic/.test(words) || f.kind === "tile") return "tile";
  if (/oak|timber|wood|walnut|ash|engineered|parquet|herringbone|chevron|hybrid|laminate|vinyl|plank|bamboo|spotted gum|blackbutt|jarrah/.test(words) || f.kind === "timber" || f.kind === "flooring") return "timber";
  if (f.kind === "fabric") return "fabric";
  if (target === "benchtop") return "stone";
  if (target === "joinery") return "plaster";
  return "plaster";
}

const kindNeutral: Record<SurfaceKind, string> = {
  plaster: NEUTRALS.wallWhite,
  timber: NEUTRALS.oak,
  stone: "#e3ded5",
  tile: NEUTRALS.porcelain,
  carpet: NEUTRALS.carpet,
  concrete: NEUTRALS.concrete,
  fabric: "#d8cfbf",
  leather: "#8e5131",
  rattan: "#c4a06c",
  metal: "#b5964f",
  glass: "#dfe8ea",
  ceramic: "#e4ddd0",
  mirror: "#e9eef0",
  paper: "#efe9dd",
  plant: "#5f7350",
  shade: "#efe6d6",
};

// A finish's colour: the recorded colour, or a colour word in its name, or a neutral for its kind.
export function finishColour(f: Pick<SceneFinish, "colourHex" | "name">, kind: SurfaceKind) {
  if (isHex(f.colourHex)) return f.colourHex.toLowerCase();
  return colourWord(f.name)?.hex ?? kindNeutral[kind];
}

export function finishSurface(f: SceneFinish, target: SurfaceTarget): SurfaceSpec {
  const kind = finishSurfaceKind(f, target);
  const recorded = isHex(f.colourHex) || colourWord(f.name) !== null;
  return { kind, colour: finishColour(f, kind), ...(recorded || !f.imageUrl?.startsWith("/") ? {} : { image: f.imageUrl }) };
}

type RoomKind = "wet" | "kitchen" | "sleep" | "garage" | "outdoor" | "living";
export function roomKind(name: string): RoomKind {
  const n = name.toLowerCase();
  if (/bath|ensuite|en suite|powder|laundry|\bwc\b|toilet|shower|wet/.test(n)) return "wet";
  if (/kitchen|butler|scullery|pantry/.test(n)) return "kitchen";
  if (/bed|nursery|guest|kids|robe/.test(n)) return "sleep";
  if (/garage|carport/.test(n)) return "garage";
  if (/outdoor|alfresco|deck|patio|balcony|terrace|courtyard|verandah|veranda|porch/.test(n)) return "outdoor";
  return "living";
}

// Neutral surfaces for a room the project has not chosen finishes for, suited to what the room is.
export function neutralSurfaces(name: string): RoomSurfaces {
  const kind = roomKind(name);
  const floor: SurfaceSpec =
    kind === "wet" ? { kind: "tile", colour: NEUTRALS.porcelain } : kind === "sleep" ? { kind: "carpet", colour: NEUTRALS.carpet } : kind === "garage" ? { kind: "concrete", colour: NEUTRALS.concrete } : kind === "outdoor" ? { kind: "stone", colour: NEUTRALS.paver } : { kind: "timber", colour: NEUTRALS.oak };
  return {
    floor,
    walls: { kind: "plaster", colour: NEUTRALS.wallWhite },
    ceiling: { kind: "plaster", colour: NEUTRALS.ceilingWhite },
    skirting: { kind: "plaster", colour: NEUTRALS.skirting },
    joinery: kind === "kitchen" || kind === "wet" ? { kind: "plaster", colour: NEUTRALS.joinery } : null,
    benchtop: kind === "kitchen" || kind === "wet" ? { kind: "stone", colour: NEUTRALS.benchtop } : null,
  };
}

// The surfaces of a room: its own finishes first, then the project wide ones, then the neutrals.
// An approved finish wins over a proposed one for the same surface.
export function roomSurfaces(room: { name: string; roomId: string | null }, finishes: SceneFinish[]): RoomSurfaces {
  const out = neutralSurfaces(room.name);
  const ranked = finishes
    .filter((f) => f.roomId === null || (room.roomId !== null && f.roomId === room.roomId))
    .map((f, i) => ({ f, i, score: (f.roomId ? 2 : 0) + (f.approved ? 1 : 0) }))
    .sort((a, b) => b.score - a.score || a.i - b.i);
  const done = new Set<SurfaceTarget>();
  for (const { f } of ranked) {
    const target = finishTarget(f.location, f.kind);
    if (!target || done.has(target)) continue;
    done.add(target);
    out[target] = finishSurface(f, target);
  }
  return out;
}
