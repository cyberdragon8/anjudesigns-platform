// Will It Fit: can a product be carried through the openings on the way to its room?
// Pure functions in whole millimetres, so the server, the pages and the tests agree.
//
// A box is carried long end first, so what has to pass an opening is its two smaller sides. That smaller face
// may be tilted inside the opening, which is the mover's diagonal trick: a wide, thin piece that is taller
// than a door is high can still pass on the slant. The result is a guide, not a guarantee.

export const accessKinds = ["door", "hallway", "stair", "lift", "ceiling"] as const;
export type AccessKind = (typeof accessKinds)[number];
export const accessKindLabels: Record<AccessKind, string> = { door: "Door", hallway: "Hallway", stair: "Stairs", lift: "Lift", ceiling: "Ceiling" };

export type Opening = {
  id: string;
  kind: AccessKind;
  label: string;
  /** Null for the way into the home. Otherwise the room this opening belongs to. */
  roomId: string | null;
  widthMm: number | null;
  heightMm: number | null;
  depthMm: number | null;
  diagonalMm: number | null;
  turnMm: number | null;
};

export type Size = { widthMm: number | null; depthMm: number | null; heightMm: number | null };

export type FitStatus = "fits" | "tight" | "will_not_fit" | "no_size";
export const fitLabels: Record<FitStatus, string> = { fits: "Fits", tight: "Tight", will_not_fit: "Will Not Fit", no_size: "No Size on File" };
/** A fit within this many millimetres of an opening is called Tight. */
export const TIGHT_MM = 30;

export type FitResult = {
  status: FitStatus;
  /** The opening that decides the result: the one that stops it, or the tightest one it passes. */
  limiting: { id: string; label: string; kind: AccessKind } | null;
  /** Room to spare at the limiting opening, in millimetres. Negative when it does not fit. */
  spareMm: number | null;
  /** How many openings were checked. Zero means no access sizes are recorded yet. */
  checked: number;
};

/**
 * Whether a rectangle p by q passes through an opening w by h, turning it on the slant if that helps.
 * This is the exact test for one rectangle inside another.
 */
export function faceFits(p: number, q: number, w: number, h: number): boolean {
  if (w <= 0 || h <= 0) return false;
  const [long, short] = p >= q ? [p, q] : [q, p];
  const [big, small] = w >= h ? [w, h] : [h, w];
  if (long <= big && short <= small) return true;
  // Thicker than the opening's narrow side can never pass, however it is turned.
  if (short > small) return false;
  // Longer than the opening's long side, so it has to go through on the slant.
  const reach = Math.sqrt(long * long + short * short - big * big);
  return small >= (2 * long * short * big + (long * long - short * short) * reach) / (long * long + short * short);
}

const sides = (size: Size): [number, number, number] | null => {
  const { widthMm: w, depthMm: d, heightMm: h } = size;
  if (!w || !d || !h || w <= 0 || d <= 0 || h <= 0) return null;
  return [w, d, h].sort((a, b) => a - b) as [number, number, number];
};

/** Whether a product has the three sizes a fit check needs. */
export const hasFullSize = (size: Size) => sides(size) !== null;

const less = (value: number | null, by: number) => (value == null ? null : value - by);

/**
 * Whether the product passes one opening when every measurement of the opening is `shrink` millimetres smaller.
 * Shrinking by zero is the plain test. Null means the opening has no measurement to test against.
 */
function passes(size: Size, opening: Opening, shrink: number, ceilingMm: number | null): boolean | null {
  const s = sides(size);
  if (!s) return null;
  const [small, mid, long] = s;
  const width = less(opening.widthMm, shrink);
  const height = less(opening.heightMm, shrink);

  if (opening.kind === "ceiling") {
    if (height == null) return null;
    // The piece stands as designed, so its own height is what has to clear the ceiling.
    return size.heightMm! <= height;
  }

  if (opening.kind === "door") {
    if (width == null) return null;
    // With no height recorded, only the width can be judged.
    return height == null ? small <= width : faceFits(mid, small, width, height);
  }

  if (opening.kind === "hallway" || opening.kind === "stair") {
    if (width == null) return null;
    const headroom = height ?? less(ceilingMm, shrink);
    const along = headroom == null ? small <= width : faceFits(mid, small, width, headroom);
    if (!along) return false;
    const turn = opening.kind === "stair" ? less(opening.turnMm, shrink) : null;
    if (turn == null) return true;
    // At a turn the piece is stood on end if there is headroom, or swung across the landing's diagonal.
    const upended = headroom != null && long <= headroom && mid <= Math.max(width, turn) && small <= Math.min(width, turn);
    return upended || long <= Math.hypot(width, turn);
  }

  // A lift: through its door, then the longest side has to lie inside the car.
  if (width == null) return null;
  const throughDoor = height == null ? small <= width : faceFits(mid, small, width, height);
  if (!throughDoor) return false;
  const depth = less(opening.depthMm, shrink);
  const diagonal = less(opening.diagonalMm, shrink);
  if (depth == null && diagonal == null) return true;
  return long <= Math.max(depth ?? 0, diagonal ?? 0);
}

const SEARCH_MM = 4000;

/** Room to spare at one opening: the most every measurement could shrink and still pass. Negative when it fails. */
function spare(size: Size, opening: Opening, ceilingMm: number | null): number | null {
  if (passes(size, opening, 0, ceilingMm) == null) return null;
  // Passing is monotonic in the shrink, so a binary search finds the edge.
  let low = -SEARCH_MM;
  let high = SEARCH_MM;
  if (!passes(size, opening, low, ceilingMm)) return low;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (passes(size, opening, mid, ceilingMm)) low = mid;
    else high = mid;
  }
  return low;
}

/** The openings a delivery to a room passes: the way into the home, then the room's own. */
export function openingsFor(openings: Opening[], roomId: string | null): Opening[] {
  return openings.filter((o) => o.roomId === null || o.roomId === roomId);
}

/**
 * Decides whether a product can be brought in through a list of openings.
 * Fits, Tight (within 30 mm at the tightest opening) or Will Not Fit, naming the opening that decides it.
 */
export function checkFit(size: Size, openings: Opening[]): FitResult {
  if (!hasFullSize(size)) return { status: "no_size", limiting: null, spareMm: null, checked: 0 };
  // A hallway or stair with no headroom of its own uses the lowest ceiling recorded on the way in.
  const ceilings = openings.filter((o) => o.kind === "ceiling" && o.roomId === null && o.heightMm != null).map((o) => o.heightMm!);
  const ceilingMm = ceilings.length ? Math.min(...ceilings) : null;

  let worst: { opening: Opening; spareMm: number } | null = null;
  let checked = 0;
  for (const opening of openings) {
    const spareMm = spare(size, opening, ceilingMm);
    if (spareMm == null) continue;
    checked++;
    if (!worst || spareMm < worst.spareMm) worst = { opening, spareMm };
  }
  if (!worst) return { status: "fits", limiting: null, spareMm: null, checked: 0 };
  const status: FitStatus = worst.spareMm < 0 ? "will_not_fit" : worst.spareMm < TIGHT_MM ? "tight" : "fits";
  return { status, limiting: { id: worst.opening.id, label: worst.opening.label, kind: worst.opening.kind }, spareMm: worst.spareMm, checked };
}

/** One plain line for a result, such as "Tight at Front Door, 12 mm to spare". */
export function fitSentence(result: FitResult): string {
  if (result.status === "no_size") return "No size on file, so it cannot be checked.";
  if (!result.limiting || result.spareMm == null) return "No access sizes recorded yet.";
  const mm = (n: number) => `${Math.abs(n).toLocaleString("en-AU")} mm`;
  if (result.status === "will_not_fit") return `Will not fit through ${result.limiting.label}, ${mm(result.spareMm)} too big.`;
  if (result.status === "tight") return `Tight at ${result.limiting.label}, ${mm(result.spareMm)} to spare.`;
  return `Fits. The tightest point is ${result.limiting.label}, with ${mm(result.spareMm)} to spare.`;
}

/** Whether a result deserves a warning beside the product. Fits and unchecked results stay quiet. */
export const fitWarns = (result: FitResult) => result.status === "tight" || result.status === "will_not_fit";

export type FitSummary = { fits: number; tight: number; willNotFit: number; noSize: number; unchecked: number };

/** Counts for a room's Fit Check summary. */
export function summariseFit(results: FitResult[]): FitSummary {
  const out: FitSummary = { fits: 0, tight: 0, willNotFit: 0, noSize: 0, unchecked: 0 };
  for (const r of results) {
    if (r.status === "no_size") out.noSize++;
    else if (!r.checked) out.unchecked++;
    else if (r.status === "fits") out.fits++;
    else if (r.status === "tight") out.tight++;
    else out.willNotFit++;
  }
  return out;
}
