// Reads a plain search like "oat boucle armchair under 2k" or "black steel dining chairs between 300 and 600"
// into price limits, product types and the words left over. Pure functions, so they are unit tested.

import { PRODUCT_TYPES, type ProductTypeKey } from "./product-types";

export type ParsedQuery = {
  /** Lowest retail price in cents, or null. */
  minCents: number | null;
  /** Highest retail price in cents, or null. */
  maxCents: number | null;
  /** Product types named in the search, matched by their name, plural or a common other word. */
  types: ProductTypeKey[];
  /** The words that are left for text matching, without the price or the type words. */
  words: string[];
  /** The search without its price, for matching by meaning. Type words are kept, since they help. */
  semantic: string;
  /** The search as typed, tidied, for matching product codes. */
  raw: string;
};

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

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function parseSearchQuery(input: string): ParsedQuery {
  const raw = input.replace(/\s+/g, " ").trim().slice(0, 200);
  let rest = ` ${raw} `;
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
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));

  return { minCents, maxCents, types: [...types], words: [...new Set(words)].slice(0, 8), semantic, raw };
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
  return scored.flat().sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

export const SORTS = [
  { value: "best", label: "Best Match" },
  { value: "price_asc", label: "Price Low to High" },
  { value: "price_desc", label: "Price High to Low" },
  { value: "newest", label: "Newest" },
] as const;
export type SortKey = (typeof SORTS)[number]["value"];
export const isSortKey = (value: unknown): value is SortKey => SORTS.some((s) => s.value === value);

/** Re-orders ranked results by price or age. Best Match keeps the ranking. Products with no price go last. */
export function sortResults<T extends { price: number | null; createdAt: Date | string }>(items: T[], sort: SortKey): T[] {
  if (sort === "best") return items;
  const copy = [...items];
  if (sort === "newest") return copy.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const dir = sort === "price_asc" ? 1 : -1;
  return copy.sort((a, b) => (a.price == null ? 1 : b.price == null ? -1 : dir * (a.price - b.price)));
}
