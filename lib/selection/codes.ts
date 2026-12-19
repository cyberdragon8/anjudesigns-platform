import { codePrefix } from "./schedule-types";

// Document codes for schedule items, such as FF-01 and LT-03. Pure functions.
// A code is a prefix of letters, a dash and a number. Numbers run on from the highest already used for the prefix.

const CODE = /^([A-Za-z]{1,6})[-\s]?(\d{1,4})([A-Za-z]?)$/;

/** Tidies what was typed: capitals, a dash between the letters and the number, at least two digits. Null when empty. */
export function normaliseCode(input: string | null | undefined): string | null {
  const text = (input ?? "").trim();
  if (!text) return null;
  const match = CODE.exec(text);
  if (!match) return text.toUpperCase().replace(/\s+/g, " ");
  return `${match[1].toUpperCase()}-${match[2].padStart(2, "0")}${match[3].toUpperCase()}`;
}

/** Splits a code into its prefix and number, or null when it is not in that shape. */
export function parseCode(code: string | null | undefined): { prefix: string; number: number } | null {
  const match = CODE.exec((code ?? "").trim());
  return match ? { prefix: match[1].toUpperCase(), number: Number(match[2]) } : null;
}

export const formatCode = (prefix: string, number: number) => `${prefix.toUpperCase()}-${String(number).padStart(2, "0")}`;

/** The next unused code for a prefix: one more than the highest number already in use. */
export function nextCode(prefix: string, existing: Iterable<string | null | undefined>): string {
  const wanted = prefix.toUpperCase();
  let highest = 0;
  for (const code of existing) {
    const parsed = parseCode(code);
    if (parsed && parsed.prefix === wanted && parsed.number > highest) highest = parsed.number;
  }
  return formatCode(wanted, highest + 1);
}

/** Codes used by more than one item, compared without regard to capitals or spacing. */
export function duplicateCodes(codes: Iterable<string | null | undefined>): Set<string> {
  const seen = new Set<string>();
  const twice = new Set<string>();
  for (const raw of codes) {
    const code = normaliseCode(raw);
    if (!code) continue;
    if (seen.has(code)) twice.add(code);
    seen.add(code);
  }
  return twice;
}

/** Whether a code typed for one item is already on another. The item's own current code does not count. */
export function isDuplicateCode(code: string | null | undefined, others: Iterable<{ id: string; docCode: string | null }>, ownId: string | null): boolean {
  const wanted = normaliseCode(code);
  if (!wanted) return false;
  for (const other of others) if (other.id !== ownId && normaliseCode(other.docCode) === wanted) return true;
  return false;
}

type Codeable = { id: string; docCode: string | null; scheduleType: string | null; category: string | null };

/**
 * Gives a code to every item that has none, in the order given, each numbered on from the highest in use for its
 * prefix. Items that already have a code keep it. Returns only the items that were given one.
 */
export function assignMissingCodes(items: Codeable[]): { id: string; docCode: string }[] {
  const used = items.map((i) => i.docCode);
  const out: { id: string; docCode: string }[] = [];
  for (const item of items) {
    if (normaliseCode(item.docCode)) continue;
    const code = nextCode(codePrefix(item), used);
    used.push(code);
    out.push({ id: item.id, docCode: code });
  }
  return out;
}
