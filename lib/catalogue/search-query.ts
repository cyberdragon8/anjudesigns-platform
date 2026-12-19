// Reads a plain search like "oat boucle armchair under 2k" or "black steel dining chairs between 300 and 600"
// into price limits, product types and the words left over. Pure functions, so they are unit tested.

import { PRODUCT_TYPES, type ProductTypeKey } from "./product-types";

// ----- Shapes and sizes -----

export const SHAPES = [
  { value: "round", label: "Round", words: ["round", "circle", "circular"] },
  { value: "oval", label: "Oval", words: ["oval", "elliptical"] },
  { value: "square", label: "Square", words: ["square"] },
  { value: "rectangular", label: "Rectangular", words: ["rectangular", "rectangle", "oblong"] },
] as const;
export type Shape = (typeof SHAPES)[number]["value"];
export const isShape = (value: unknown): value is Shape => SHAPES.some((s) => s.value === value);
export const shapeLabel = (shape: Shape) => SHAPES.find((s) => s.value === shape)!.label;
/** The words that name a shape, for matching a product's name, look and style tags. */
export const shapeWords = (shape: Shape): readonly string[] => SHAPES.find((s) => s.value === shape)!.words;

/** A lowest and highest size in millimetres. Either may be null. */
export type Range = { min: number | null; max: number | null };
/** Size limits in millimetres. Width is also what designers call length. */
export type SizeLimits = { width: Range; depth: Range; height: Range };
export const SIZE_DIMS = ["width", "depth", "height"] as const;
export type SizeDim = (typeof SIZE_DIMS)[number];
export const noSize = (): SizeLimits => ({ width: { min: null, max: null }, depth: { min: null, max: null }, height: { min: null, max: null } });
export const hasSize = (size: SizeLimits) => SIZE_DIMS.some((d) => size[d].min != null || size[d].max != null);

/** A single size such as "120cm" matches 5 percent either side, since listed sizes are rounded. */
export const SIZE_TOLERANCE = 0.05;

export type ParsedQuery = {
  /** Lowest retail price in cents, or null. */
  minCents: number | null;
  /** Highest retail price in cents, or null. */
  maxCents: number | null;
  /** A shape named in the search, such as round for "round" or "circular". */
  shape: Shape | null;
  /** Sizes read from the search, such as "under 200cm wide" or "2.4m x 1m", in millimetres. */
  size: SizeLimits;
  /** Product types named in the search, matched by their name, plural or a common other word. */
  types: ProductTypeKey[];
  /** The words that are left for text matching, without the price or the type words. */
  words: string[];
  /** The search without its price, for matching by meaning. Type words are kept, since they help. */
  semantic: string;
  /** The search as typed, tidied, for matching product codes. */
  raw: string;
};

const SHAPE_WORDS = new Set<string>(SHAPES.flatMap((s) => s.words));

const STOP_WORDS = new Set(["a", "an", "and", "the", "with", "in", "for", "of", "to", "or", "some", "any", "me", "find", "show", "around", "about", "aud"]);

// "2k", "2.5k", "$2,000", "1500", "$450.50". Returns cents.
const AMOUNT = String.raw`\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?\s*(k|K)?(?![\w])`;

function toCents(whole: string, fraction: string | undefined, k: string | undefined): number | null {
  const dollars = Number(whole.replace(/,/g, "")) + (fraction ? Number(`0.${fraction}`) : 0);
  if (!Number.isFinite(dollars)) return null;
  const cents = Math.round(dollars * (k ? 1000 : 1) * 100);
  return cents > 0 && cents <= 2_000_000_000 ? cents : null;
}

const BETWEEN = [new RegExp(String.raw`\bbetween\s+${AMOUNT}\s*(?:and|to|-)\s*${AMOUNT}`, "i"), new RegExp(String.raw`(?:^|\s)${AMOUNT}\s*(?:-|to)\s*${AMOUNT}(?=\s|$)`, "i")];
const UNDER = new RegExp(String.raw`(?:\b(?:under|below|less\s+than|cheaper\s+than|up\s+to|max(?:imum)?|no\s+more\s+than|at\s+most)\s+|<\s*=?\s*)${AMOUNT}`, "i");
const OVER = new RegExp(String.raw`(?:\b(?:over|above|more\s+than|at\s+least|min(?:imum)?|from)\s+|>\s*=?\s*)${AMOUNT}`, "i");

// Extra words people use for a type, beyond its own name and plural.
const SYNONYMS: Record<string, ProductTypeKey[]> = {
  couch: ["sofa", "modular_sofa"],
  couches: ["sofa", "modular_sofa"],
  lounge: ["sofa", "modular_sofa"],
  lounges: ["sofa", "modular_sofa"],
  modular: ["modular_sofa"],
  "accent chair": ["armchair"],
  "accent chairs": ["armchair"],
  "occasional chair": ["armchair"],
  "occasional chairs": ["armchair"],
  "lounge chair": ["armchair"],
  "lounge chairs": ["armchair"],
  chair: ["armchair", "dining_chair", "office_chair", "outdoor_chair"],
  chairs: ["armchair", "dining_chair", "office_chair", "outdoor_chair"],
  footstool: ["ottoman"],
  pouf: ["ottoman"],
  pouffe: ["ottoman"],
  table: ["coffee_table", "side_table", "console_table", "dining_table", "bedside_table", "outdoor_table"],
  tables: ["coffee_table", "side_table", "console_table", "dining_table", "bedside_table", "outdoor_table"],
  "end table": ["side_table"],
  "end tables": ["side_table"],
  "tv unit": ["media_unit"],
  "tv units": ["media_unit"],
  "entertainment unit": ["media_unit"],
  bookcase: ["bookshelf"],
  bookcases: ["bookshelf"],
  shelf: ["bookshelf"],
  shelves: ["bookshelf"],
  buffet: ["sideboard"],
  buffets: ["sideboard"],
  credenza: ["sideboard"],
  stool: ["bar_stool"],
  stools: ["bar_stool"],
  "counter stool": ["bar_stool"],
  "counter stools": ["bar_stool"],
  headboard: ["bedhead"],
  headboards: ["bedhead"],
  nightstand: ["bedside_table"],
  nightstands: ["bedside_table"],
  bedside: ["bedside_table"],
  bedsides: ["bedside_table"],
  "chest of drawers": ["tallboy", "dresser"],
  lowboy: ["dresser"],
  pendant: ["pendant_light"],
  pendants: ["pendant_light"],
  lamp: ["table_lamp", "floor_lamp"],
  lamps: ["table_lamp", "floor_lamp"],
  sconce: ["wall_light"],
  sconces: ["wall_light"],
  "wall lamp": ["wall_light"],
  lights: ["pendant_light", "table_lamp", "floor_lamp", "wall_light"],
  lighting: ["pendant_light", "table_lamp", "floor_lamp", "wall_light"],
  art: ["artwork"],
  print: ["artwork"],
  prints: ["artwork"],
  pillow: ["cushion"],
  pillows: ["cushion"],
  blanket: ["throw"],
  blankets: ["throw"],
  pot: ["planter"],
  pots: ["planter"],
  drapes: ["curtain"],
  sheer: ["curtain"],
  sheers: ["curtain"],
  sunlounger: ["outdoor_lounger"],
  sunloungers: ["outdoor_lounger"],
  umbrella: ["outdoor_umbrella"],
  umbrellas: ["outdoor_umbrella"],
  tiles: ["tile"],
  tap: ["tapware"],
  taps: ["tapware"],
  handles: ["hardware"],
  knobs: ["hardware"],
  "door handles": ["hardware"],
  quilt: ["bedding"],
  "quilt cover": ["bedding"],
  duvet: ["bedding"],
};

const plural = (word: string) => (/(s|x|ch|sh)$/.test(word) ? `${word}es` : /[^aeiou]y$/.test(word) ? `${word.slice(0, -1)}ies` : `${word}s`);

// Every phrase that names a type, longest first, so "dining chairs" wins over "chairs".
const TYPE_PHRASES: [string, ProductTypeKey[]][] = (() => {
  const map = new Map<string, Set<ProductTypeKey>>();
  const add = (phrase: string, keys: ProductTypeKey[]) => {
    if (!keys.length) return;
    const set = map.get(phrase) ?? new Set<ProductTypeKey>();
    for (const k of keys) set.add(k);
    map.set(phrase, set);
  };
  for (const t of PRODUCT_TYPES) {
    if (!t.placeable) continue;
    const name = t.name.toLowerCase();
    const parts = name.split(" ");
    add(name, [t.key]);
    add([...parts.slice(0, -1), plural(parts.at(-1)!)].join(" "), [t.key]);
  }
  for (const [phrase, keys] of Object.entries(SYNONYMS)) add(phrase, keys);
  return [...map.entries()].map(([p, s]) => [p, [...s]] as [string, ProductTypeKey[]]).sort((a, b) => b[0].length - a[0].length);
})();

/** Every phrase that names a product type, such as "armchairs" or "tv unit", for warming the saved search vectors. */
export const typePhrases = () => TYPE_PHRASES.map(([phrase]) => phrase);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Sizes. A number with a unit ("120cm", "1.2m", "1200mm") or with a size word ("120 wide", "depth 90") is a size.
// A number with neither stays a price or a plain word. A number with no unit is centimetres, or millimetres above 500.
const NUM = String.raw`(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)`;
const UNIT = String.raw`(millimet(?:re|er)s?|mm|centimet(?:re|er)s?|cms?|met(?:re|er)s?|m)(?![a-z])`;
const QTY = String.raw`${NUM}\s*(?:${UNIT})?`;
// A size word after the number: "120 wide", "90cm deep", "120 diameter".
const DIM_AFTER = String.raw`(wide|width|long|length|deep|depth|high|height|tall|across|diameter|dia)\b`;
// A size word before the number: "width 120", "diameter 120cm", "Ø120".
const DIM_BEFORE = String.raw`(width|length|depth|height|diameter|dia|ø|⌀)`;
const UNDER_WORDS = String.raw`under|below|less\s+than|smaller\s+than|narrower\s+than|shorter\s+than|lower\s+than|up\s+to|at\s+most|no\s+more\s+than|max(?:imum)?`;
const OVER_WORDS = String.raw`over|above|more\s+than|bigger\s+than|larger\s+than|wider\s+than|longer\s+than|deeper\s+than|taller\s+than|higher\s+than|at\s+least|min(?:imum)?|from`;
const START = String.raw`(?<=^|[\s,(])`;
const END = String.raw`(?=$|[\s,.;)])`;

const SIZE_X = new RegExp(String.raw`${START}${QTY}\s*(?:[x×*]|\s+by\s+)\s*${QTY}(?:\s*(?:[x×*]|\s+by\s+)\s*${QTY})?${END}`, "gi");
const SIZE_BETWEEN = new RegExp(String.raw`${START}(?:${DIM_BEFORE}\s+)?between\s+${QTY}\s+(?:and|to)\s+${QTY}(?:\s*${DIM_AFTER})?${END}`, "gi");
const SIZE_DASH = new RegExp(String.raw`${START}(?:${DIM_BEFORE}\s+)?${QTY}\s*(?:-|to)\s*${QTY}(?:\s*${DIM_AFTER})?${END}`, "gi");
const SIZE_LIMIT = new RegExp(String.raw`${START}(?:${DIM_BEFORE}\s+)?(${UNDER_WORDS}|${OVER_WORDS})\s+${QTY}(?:\s*${DIM_AFTER})?${END}`, "gi");
const SIZE_DIM_FIRST = new RegExp(String.raw`${START}${DIM_BEFORE}\s*(?:of\s+|:\s*)?${QTY}${END}`, "gi");
const SIZE_DIM_AFTER = new RegExp(String.raw`${START}${QTY}\s*${DIM_AFTER}${END}`, "gi");
const SIZE_BARE = new RegExp(String.raw`${START}${NUM}\s*${UNIT}${END}`, "gi");

type DimWord = SizeDim | "diameter";

function dimWord(word: string | undefined): DimWord | null {
  if (!word) return null;
  const w = word.toLowerCase();
  if (/^(wide|width|long|length|across)$/.test(w)) return "width";
  if (/^(deep|depth)$/.test(w)) return "depth";
  if (/^(high|height|tall)$/.test(w)) return "height";
  if (/^(diameter|dia|ø|⌀)$/.test(w)) return "diameter";
  return null;
}

// "wider than" says which size it is about, even with no other size word.
function comparatorDim(word: string): DimWord | null {
  const w = word.toLowerCase();
  if (/^(wider|narrower|longer)/.test(w)) return "width";
  if (/^deeper/.test(w)) return "depth";
  if (/^(taller|higher|shorter|lower)/.test(w)) return "height";
  return null;
}

/** Turns a number and unit into millimetres. With no unit it is centimetres, or millimetres when above 500. */
export function toMm(value: string, unit: string | undefined, fallback?: "m" | "cm" | "mm"): number | null {
  const n = Number(value.replace(/,/g, ""));
  if (!Number.isFinite(n) || n <= 0) return null;
  const u = unit?.toLowerCase();
  const kind = u ? (u.startsWith("mm") || u.startsWith("milli") ? "mm" : u.startsWith("c") ? "cm" : "m") : (fallback ?? (n > 500 ? "mm" : "cm"));
  const mm = Math.round(kind === "mm" ? n : kind === "cm" ? n * 10 : n * 1000);
  return mm > 0 && mm <= 100_000 ? mm : null;
}

const narrow = (range: Range, min: number | null, max: number | null): Range => ({
  min: min == null ? range.min : range.min == null ? min : Math.max(range.min, min),
  max: max == null ? range.max : range.max == null ? max : Math.min(range.max, max),
});

const around = (mm: number): [number, number] => [Math.round(mm * (1 - SIZE_TOLERANCE)), Math.round(mm * (1 + SIZE_TOLERANCE))];

/** Reads sizes and a shape out of a search. Returns them with the size words blanked out of the text. */
export function parseSizes(text: string): { size: SizeLimits; shape: Shape | null; rest: string } {
  let rest = text;
  let size = noSize();
  const lower = text.toLowerCase();
  let shape: Shape | null = SHAPES.find((s) => s.words.some((w) => new RegExp(String.raw`\b${w}\b`).test(lower)))?.value ?? null;
  // A size with no size word is the width (length). For a round or square piece it is also the depth.
  const plain = (): SizeDim[] => (shape === "round" || shape === "square" ? ["width", "depth"] : ["width"]);
  const dims = (dim: DimWord | null): SizeDim[] => (dim === "diameter" ? ["width", "depth"] : dim ? [dim] : plain());
  const set = (dim: DimWord | null, min: number | null, max: number | null) => {
    if (dim === "diameter" && !shape) shape = "round";
    for (const d of dims(dim)) size = { ...size, [d]: narrow(size[d], min, max) };
  };
  const blank = (m: RegExpMatchArray) => {
    rest = rest.slice(0, m.index!) + " ".repeat(m[0].length) + rest.slice(m.index! + m[0].length);
  };
  const each = (re: RegExp, handle: (m: RegExpMatchArray) => boolean) => {
    for (const m of [...rest.matchAll(re)]) if (handle(m)) blank(m);
  };

  // "2.4m x 1m", "200 x 95 x 75 cm": width, depth and height in that order.
  each(SIZE_X, (m) => {
    const parts = [[m[1], m[2]], [m[3], m[4]], [m[5], m[6]]].filter(([n]) => n) as [string, string | undefined][];
    const unit = parts.map(([, u]) => u).findLast(Boolean);
    const small = !unit && parts.every(([n]) => Number(n.replace(/,/g, "")) <= 10);
    const values = parts.map(([n, u]) => toMm(n, u ?? unit, small ? "m" : undefined));
    if (values.some((v) => v == null)) return false;
    values.forEach((v, i) => set(SIZE_DIMS[i], ...around(v!)));
    return true;
  });

  // "between 160 and 200 long", "width between 80 and 100cm", "160-200cm".
  const range = (m: RegExpMatchArray) => {
    const dim = dimWord(m[1]) ?? dimWord(m[6]);
    if (!dim && !m[3] && !m[5]) return false;
    const a = toMm(m[2], m[3] ?? m[5]);
    const b = toMm(m[4], m[5] ?? m[3]);
    if (a == null || b == null) return false;
    set(dim, Math.min(a, b), Math.max(a, b));
    return true;
  };
  each(SIZE_BETWEEN, range);
  each(SIZE_DASH, range);

  // "under 200cm wide", "at least 90 deep", "wider than 1.2m", "height under 80".
  each(SIZE_LIMIT, (m) => {
    const dim = dimWord(m[1]) ?? dimWord(m[5]) ?? comparatorDim(m[2]);
    if (!dim && !m[4]) return false;
    const mm = toMm(m[3], m[4]);
    if (mm == null) return false;
    const under = new RegExp(String.raw`^(?:${UNDER_WORDS})$`, "i").test(m[2].replace(/\s+/g, " "));
    set(dim, under ? null : mm, under ? mm : null);
    return true;
  });

  // "diameter 120", "width 90cm", "120 wide", "120cm diameter".
  const exact = (dim: DimWord | null, n: string, unit: string | undefined) => {
    const mm = toMm(n, unit);
    if (mm == null) return false;
    set(dim, ...around(mm));
    return true;
  };
  each(SIZE_DIM_FIRST, (m) => exact(dimWord(m[1]), m[2], m[3]));
  each(SIZE_DIM_AFTER, (m) => exact(dimWord(m[3]), m[1], m[2]));
  // "120cm round table", "3m rug".
  each(SIZE_BARE, (m) => exact(null, m[1], m[2]));

  return { size, shape, rest };
}

/** Combines sizes typed in the search with the size fields. The narrower range wins for each size. */
export function combineSizeLimits(a: SizeLimits, b: SizeLimits): SizeLimits {
  const out = noSize();
  for (const d of SIZE_DIMS) out[d] = narrow(narrow(out[d], a[d].min, a[d].max), b[d].min, b[d].max);
  return out;
}

/** Millimetres as centimetres for showing: 2000 is "200", 955 is "95.5". */
export const cm = (mm: number) => (Math.round(mm) / 10).toLocaleString("en-AU", { maximumFractionDigits: 1 });

/** "W 200 x D 95 x H 75 cm", with only the sizes on file. Null with none. */
export function formatDimensions(widthMm: number | null, depthMm: number | null, heightMm: number | null): string | null {
  const parts = [widthMm ? `W ${cm(widthMm)}` : null, depthMm ? `D ${cm(depthMm)}` : null, heightMm ? `H ${cm(heightMm)}` : null].filter(Boolean);
  return parts.length ? `${parts.join(" x ")} cm` : null;
}

const DIM_LABELS: Record<SizeDim, string> = { width: "width", depth: "depth", height: "height" };

/** "width 114 to 126 cm, depth up to 90 cm", for the line that says what a search was read as. */
export function describeSize(size: SizeLimits): string | null {
  const parts = SIZE_DIMS.flatMap((d) => {
    const r = size[d];
    if (r.min != null && r.max != null) return [`${DIM_LABELS[d]} ${cm(r.min)} to ${cm(r.max)} cm`];
    if (r.max != null) return [`${DIM_LABELS[d]} up to ${cm(r.max)} cm`];
    if (r.min != null) return [`${DIM_LABELS[d]} from ${cm(r.min)} cm`];
    return [];
  });
  return parts.length ? parts.join(", ") : null;
}

/** Reads a size field in centimetres, such as "120" or "95.5", into millimetres. */
export function parseCmField(input: string | null | undefined): number | null {
  const cleaned = input?.trim().replace(/\s*cm$/i, "");
  if (!cleaned || !/^\d{1,5}(\.\d)?$/.test(cleaned)) return null;
  const mm = Math.round(Number(cleaned) * 10);
  return mm > 0 && mm <= 100_000 ? mm : null;
}

/** Search words as they are kept with their vector: lower case, single spaced and trimmed. */
export const normaliseQuery = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 200);

export function parseSearchQuery(input: string): ParsedQuery {
  const raw = input.replace(/\s+/g, " ").trim().slice(0, 200);
  // Sizes come out first, so "under 200cm wide" is not read as a price.
  const sizes = parseSizes(` ${raw} `);
  let rest = sizes.rest;
  let minCents: number | null = null;
  let maxCents: number | null = null;

  for (const [i, pattern] of BETWEEN.entries()) {
    const m = rest.match(pattern);
    if (!m) continue;
    // "between 2 and 3k" means 2,000 to 3,000, but "between 300 and 1k" does not mean 300,000.
    const inherit = !m[3] && m[6] && Number(m[1].replace(/,/g, "")) < Number(m[4].replace(/,/g, ""));
    const a = toCents(m[1], m[2], m[3] ?? (inherit ? m[6] : undefined));
    const b = toCents(m[4], m[5], m[6]);
    // A bare "2-3" is more likely "2 to 3 seater" than a price, so a range without a keyword needs a $ or k, or real amounts.
    const pricey = i === 0 || /[$k]/i.test(m[0]) || (a != null && b != null && Math.min(a, b) >= 5000);
    if (a != null && b != null && pricey) {
      minCents = Math.min(a, b);
      maxCents = Math.max(a, b);
      rest = rest.replace(m[0], " ");
      break;
    }
  }
  if (maxCents == null) {
    const m = rest.match(UNDER);
    const cents = m ? toCents(m[1], m[2], m[3]) : null;
    if (m && cents != null) {
      maxCents = cents;
      rest = rest.replace(m[0], " ");
    }
  }
  if (minCents == null) {
    const m = rest.match(OVER);
    const cents = m ? toCents(m[1], m[2], m[3]) : null;
    if (m && cents != null) {
      minCents = cents;
      rest = rest.replace(m[0], " ");
    }
  }
  if (minCents != null && maxCents != null && minCents > maxCents) [minCents, maxCents] = [maxCents, minCents];

  const semantic = rest.replace(/\s+/g, " ").trim();

  // Type words come out of the text match, so "armchair" also finds a "Lounge Chair" described as an armchair.
  const types = new Set<ProductTypeKey>();
  let text = ` ${semantic.toLowerCase()} `;
  for (const [phrase, keys] of TYPE_PHRASES) {
    const re = new RegExp(String.raw`(?<=[\s,])${escape(phrase)}(?=[\s,])`, "g");
    if (!re.test(text)) continue;
    for (const k of keys) types.add(k);
    text = text.replace(re, " ");
  }

  const words = text
    .split(/[^\p{L}\p{N}'-]+/u)
    .map((w) => w.replace(/^['-]+|['-]+$/g, ""))
    // Shape words are matched by the shape filter instead, which also knows a round piece by its sizes.
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w) && !SHAPE_WORDS.has(w));

  return { minCents, maxCents, shape: sizes.shape, size: sizes.size, types: [...types], words: [...new Set(words)].slice(0, 8), semantic, raw };
}

/**
 * Whether these words are worth matching by meaning. A product code ("AB-1234", "SKU 99812"), a bare number, or a
 * single word of three letters or fewer ("oak", "bed") is matched well by text alone, so no vector is fetched.
 */
export function wantsLookMatch(parsed: Pick<ParsedQuery, "semantic">): boolean {
  const text = parsed.semantic.trim();
  if (!/\p{L}/u.test(text)) return false;
  const words = text.split(/\s+/);
  // A word with a digit in it, such as "AB-1234" or "99812", in a search of one or two words reads as a code.
  const code = (w: string) => /\d/.test(w) && /^[\p{L}\d._/#-]+$/u.test(w);
  if (words.length <= 2 && words.some(code)) return false;
  if (words.length === 1 && text.replace(/[^\p{L}]/gu, "").length <= 3) return false;
  return true;
}

/** Combines limits typed in the search with the price filter fields. The narrower range wins. */
export function combinePriceLimits(parsed: { minCents: number | null; maxCents: number | null }, filter: { minCents: number | null; maxCents: number | null }) {
  const minCents = [parsed.minCents, filter.minCents].filter((v): v is number => v != null).reduce<number | null>((a, b) => (a == null ? b : Math.max(a, b)), null);
  const maxCents = [parsed.maxCents, filter.maxCents].filter((v): v is number => v != null).reduce<number | null>((a, b) => (a == null ? b : Math.min(a, b)), null);
  return { minCents, maxCents };
}

// ----- Ranking -----

export type RankInput = {
  id: string;
  name: string;
  brand: string | null;
  lookDescription: string | null;
  colour: string | null;
  materials: string | null;
  category: string | null;
  /** True when a product code on one of its options contains the whole search. */
  skuMatch: boolean;
  /** Cosine distance between the search and the product's look, or null when either has no vector. */
  distance: number | null;
  /** True when the product's described type is one the search named, such as a bed for "bed". */
  typeMatch?: boolean;
};

/** How well the words match the product's own text, from 0 to 1. The name counts most. */
export function textScore(item: Omit<RankInput, "id" | "distance" | "typeMatch">, words: string[], phrase: string): number {
  if (item.skuMatch) return 1;
  if (!words.length) return 0;
  const fields: [string, number][] = [
    [item.name, 1],
    [item.brand ?? "", 0.7],
    [[item.colour, item.materials].filter(Boolean).join(" "), 0.6],
    [item.category ?? "", 0.5],
    [item.lookDescription ?? "", 0.4],
  ];
  let total = 0;
  for (const word of words) {
    const w = word.toLowerCase();
    let best = 0;
    for (const [text, weight] of fields) if (weight > best && text.toLowerCase().includes(w)) best = weight;
    total += best;
  }
  let score = total / words.length;
  // The whole phrase in the name is a strong signal.
  if (phrase.length >= 3 && item.name.toLowerCase().includes(phrase.toLowerCase())) score = Math.min(1, score + 0.25);
  return score;
}

const TEXT_WEIGHT = 0.4;
const LOOK_WEIGHT = 0.6;

// A product of the type the search named comes before one that only mentions it, such as a bedside table for "bed".
const TYPE_BOOST = 1;

/**
 * Orders products by type match first, then a blend of how close their look is to the search and how well their words match.
 * With no vectors (AI switched off, or products not yet described) it is a plain text ranking.
 * Products matching neither are left out.
 */
export function rankResults<T extends RankInput>(items: T[], words: string[], phrase: string, opts: { maxDistance?: number } = {}): (T & { score: number })[] {
  const maxDistance = opts.maxDistance ?? 0.75;
  const scored = items.map((item) => {
    const text = textScore(item, words, phrase);
    const similarity = item.distance == null ? null : Math.max(0, Math.min(1, 1 - item.distance));
    const close = item.distance != null && item.distance <= maxDistance;
    const blend = similarity == null ? text : close ? LOOK_WEIGHT * similarity + TEXT_WEIGHT * text : TEXT_WEIGHT * text;
    const score = blend + (item.typeMatch ? TYPE_BOOST : 0);
    const keep = text > 0 || close || (!words.length && !phrase);
    return keep ? [{ ...item, score }] : [];
  });
  // Products with the same score and name keep one order, so paging never repeats or skips one.
  return scored.flat().sort((a, b) => b.score - a.score || a.name.localeCompare(b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export const SORTS = [
  { value: "best", label: "Best Match" },
  { value: "newest", label: "Newest Added" },
  { value: "updated", label: "Recently Updated" },
  { value: "price_asc", label: "Price Low to High" },
  { value: "price_desc", label: "Price High to Low" },
  { value: "name", label: "Name A to Z" },
  { value: "margin", label: "Margin High to Low" },
  { value: "supplier", label: "Supplier" },
] as const;
export type SortKey = (typeof SORTS)[number]["value"];
export const isSortKey = (value: unknown): value is SortKey => SORTS.some((s) => s.value === value);
/** Sorts that show what the studio keeps, for people allowed to see costs. */
export const COST_SORTS: readonly SortKey[] = ["margin"];

/** How many cards a catalogue page can hold. */
export const PAGE_SIZES = [24, 48, 96] as const;
export const DEFAULT_PAGE_SIZE = 48;
export const isPageSize = (value: number): value is (typeof PAGE_SIZES)[number] => (PAGE_SIZES as readonly number[]).includes(value);

/** When a product was added, for the Added filter. "import" means in its supplier's latest import. */
export const ADDED = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "import", label: "Since Last Import" },
] as const;
export type AddedKey = (typeof ADDED)[number]["value"];
export const isAddedKey = (value: unknown): value is AddedKey => ADDED.some((a) => a.value === value);
export const addedLabel = (value: AddedKey) => ADDED.find((a) => a.value === value)!.label;

// How a person last had the catalogue set out, kept in a cookie so it reopens the same way: "sort.perPage".
export const VIEW_COOKIE = "sa-catalogue-view";
export function parseView(value: string | null | undefined): { sort: SortKey | null; per: number | null } {
  const [sort, per] = decodeURIComponent(value ?? "").split(".");
  return { sort: isSortKey(sort) && sort !== "best" ? sort : null, per: isPageSize(Number(per)) ? Number(per) : null };
}
export const formatView = (view: { sort: SortKey | null; per: number | null }) => `${view.sort ?? ""}.${view.per ?? ""}`;

type Sortable = { price: number | null; createdAt: Date | string; updatedAt?: Date | string | null; name?: string; supplierName?: string; marginBps?: number | null };
const time = (value: Date | string | null | undefined) => (value ? new Date(value).getTime() : 0);

/** Re-orders ranked results. Best Match keeps the ranking. Products with no price or no margin go last. */
export function sortResults<T extends Sortable>(items: T[], sort: SortKey): T[] {
  if (sort === "best") return items;
  const copy = [...items];
  if (sort === "newest") return copy.sort((a, b) => time(b.createdAt) - time(a.createdAt));
  if (sort === "updated") return copy.sort((a, b) => time(b.updatedAt ?? b.createdAt) - time(a.updatedAt ?? a.createdAt));
  if (sort === "name") return copy.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "", "en-AU", { sensitivity: "base" }));
  if (sort === "supplier") return copy.sort((a, b) => (a.supplierName ?? "").localeCompare(b.supplierName ?? "", "en-AU", { sensitivity: "base" }) || (a.name ?? "").localeCompare(b.name ?? "", "en-AU", { sensitivity: "base" }));
  if (sort === "margin") return copy.sort((a, b) => (a.marginBps == null ? 1 : b.marginBps == null ? -1 : b.marginBps - a.marginBps));
  const dir = sort === "price_asc" ? 1 : -1;
  return copy.sort((a, b) => (a.price == null ? 1 : b.price == null ? -1 : dir * (a.price - b.price)));
}
