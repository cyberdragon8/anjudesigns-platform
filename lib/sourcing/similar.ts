// The pure parts of Find Similar: why two products match, and which candidates are close enough to stand in
// for a product that can no longer be bought. Nothing here touches the database or AI.

import { productTypeName } from "@/lib/catalogue/product-types";
import { SHAPES, type Range, type Shape, type SizeLimits } from "@/lib/catalogue/search-query";

/** What is stored about a product's look from import time. */
export type LookAttributes = {
  name: string;
  productType: string | null;
  colour: string | null;
  materials: string | null;
  styleTags: string[] | null;
  lookDescription: string | null;
  widthMm?: number | null;
  depthMm?: number | null;
};

const list = (value: string | null | undefined) =>
  (value ?? "")
    .toLowerCase()
    .split(/[,/;]|\band\b/)
    .map((t) => t.trim())
    .filter(Boolean);

// Two colour or material names match when they are the same or share a whole word, so "natural oak" matches "oak".
const filler = new Set(["natural", "light", "dark", "warm", "cool", "soft", "solid", "brushed", "matte", "matt", "gloss", "finish", "tone", "toned", "colour", "color"]);
const keyWords = (term: string) => term.split(/\s+/).filter((w) => w.length > 2 && !filler.has(w));

function shared(a: string[], b: string[]): string[] {
  const out: string[] = [];
  for (const term of a) {
    const words = keyWords(term);
    const hit = b.find((other) => other === term || keyWords(other).some((w) => words.includes(w)));
    if (!hit) continue;
    // Name the shorter wording, which is the part they have in common.
    const name = hit.length < term.length ? hit : term;
    if (!out.includes(name)) out.push(name);
  }
  return out;
}

/** The shape a product's stored words or sizes point to, if any. */
export function shapeOf(p: Pick<LookAttributes, "name" | "lookDescription" | "styleTags">): Shape | null {
  const text = [p.name, p.lookDescription, ...(p.styleTags ?? [])].filter(Boolean).join(" ").toLowerCase();
  for (const shape of SHAPES) if (shape.words.some((w) => new RegExp(`\\b${w}\\b`).test(text))) return shape.value;
  return null;
}

const join = (parts: string[]) => (parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`);

/**
 * One short line saying why a candidate matches, read from what is already stored about both products:
 * colour, material and shape. No AI call is made per result.
 */
export function whyItMatches(source: Pick<LookAttributes, "colour" | "materials" | "styleTags" | "productType" | "name" | "lookDescription">, candidate: LookAttributes): string {
  const parts: string[] = [];
  const colours = shared(list(source.colour), list(candidate.colour)).slice(0, 2);
  if (colours.length) parts.push(`colour (${colours.join(", ")})`);
  const materials = shared(list(source.materials), list(candidate.materials)).slice(0, 2);
  if (materials.length) parts.push(`material (${materials.join(", ")})`);
  const shape = shapeOf(candidate);
  if (shape && shape === shapeOf(source)) parts.push(`shape (${shape})`);
  if (!parts.length) {
    const styles = shared((source.styleTags ?? []).map((t) => t.toLowerCase()), (candidate.styleTags ?? []).map((t) => t.toLowerCase())).slice(0, 2);
    if (styles.length) parts.push(`style (${styles.join(", ")})`);
  }
  const sameType = Boolean(source.productType && candidate.productType === source.productType);
  if (!parts.length) return sameType ? `Same kind of piece (${productTypeName(candidate.productType)}) with a similar overall look.` : "Similar overall look.";
  return `Matches on ${join(parts)}${sameType ? "" : ", in a different kind of piece"}.`;
}

/** How a photo's read (from one look at the photo) is turned into the same attributes a product has. */
export function photoAttributes(read: { description: string; styleTags: string[]; palette: { name: string }[]; materials: string[] }): Pick<LookAttributes, "colour" | "materials" | "styleTags" | "productType" | "name" | "lookDescription"> {
  return { name: "", productType: null, colour: read.palette.map((c) => c.name).join(", "), materials: read.materials.join(", "), styleTags: read.styleTags, lookDescription: read.description };
}

// ----- Substitutes -----

/** A substitute has to be within this share of the original's price, either way. */
export const SUBSTITUTE_PRICE_BPS = 1500;
/** And within this share of each of its sizes that are on file. */
export const SUBSTITUTE_SIZE_BPS = 1500;
export const SUBSTITUTE_COUNT = 3;

const within = (value: number, target: number, bps: number) => Math.abs(value - target) * 10000 <= target * bps;

/** The price range a substitute may fall in, in cents. Null when the original has no price. */
export function substitutePriceRange(priceCents: number | null): { minCents: number; maxCents: number } | null {
  if (priceCents == null || priceCents <= 0) return null;
  return { minCents: Math.ceil((priceCents * (10000 - SUBSTITUTE_PRICE_BPS)) / 10000), maxCents: Math.floor((priceCents * (10000 + SUBSTITUTE_PRICE_BPS)) / 10000) };
}

/** Size limits for the search, 15 percent either side of each size on file. */
export function substituteSizeLimits(size: { widthMm: number | null; depthMm: number | null; heightMm: number | null }): SizeLimits {
  const range = (mm: number | null): Range => (mm ? { min: Math.ceil((mm * (10000 - SUBSTITUTE_SIZE_BPS)) / 10000), max: Math.floor((mm * (10000 + SUBSTITUTE_SIZE_BPS)) / 10000) } : { min: null, max: null });
  return { width: range(size.widthMm), depth: range(size.depthMm), height: range(size.heightMm) };
}

export type SubstituteTarget = { productId: string; priceCents: number | null; widthMm: number | null; depthMm: number | null; heightMm: number | null };
export type SubstituteCandidate = { productId: string; priceCents: number | null; widthMm: number | null; depthMm: number | null; heightMm: number | null; inStock: boolean; discontinued: boolean; distance: number | null };

/**
 * Whether a candidate can stand in for a product: it can be bought, costs within 15 percent, and each size that
 * both have on file is within 15 percent. A size missing on either side is not held against it.
 */
export function isSubstitute(target: SubstituteTarget, c: SubstituteCandidate): boolean {
  if (c.productId === target.productId || c.discontinued || !c.inStock || c.priceCents == null) return false;
  if (target.priceCents != null && target.priceCents > 0 && !within(c.priceCents, target.priceCents, SUBSTITUTE_PRICE_BPS)) return false;
  for (const dim of ["widthMm", "depthMm", "heightMm"] as const) {
    const want = target[dim];
    const have = c[dim];
    if (want && have && !within(have, want, SUBSTITUTE_SIZE_BPS)) return false;
  }
  return true;
}

/** The closest few candidates that pass, nearest look first, then nearest price. */
export function pickSubstitutes<T extends SubstituteCandidate>(target: SubstituteTarget, candidates: T[], count = SUBSTITUTE_COUNT): T[] {
  const gap = (c: T) => (target.priceCents == null || c.priceCents == null ? 0 : Math.abs(c.priceCents - target.priceCents));
  return candidates
    .filter((c) => isSubstitute(target, c))
    .sort((a, b) => (a.distance ?? 2) - (b.distance ?? 2) || gap(a) - gap(b) || a.productId.localeCompare(b.productId))
    .slice(0, count);
}
