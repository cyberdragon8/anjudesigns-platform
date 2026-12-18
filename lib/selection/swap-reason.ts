// The one line beside a proposed budget swap, saying why the cheaper product keeps the look. Pure.
// A reason never contains a figure: prices and savings are shown beside it from the pricing functions.

export type SwapAttributes = { name: string; productType: string | null; colour: string | null; materials: string | null; styleTags: string[]; lookDescription: string | null };

const key = (value: string | null | undefined) => (value ?? "").trim().toLowerCase();
const words = (value: string | null) =>
  key(value)
    .split(/[,/;&]|\band\b/)
    .map((w) => w.trim())
    .filter(Boolean);

/** The reason written without AI, from what the two products share. Also the fallback for every AI reason. */
export function standardSwapReason(current: SwapAttributes, proposed: SwapAttributes): string {
  const sharedTags = proposed.styleTags.filter((t) => current.styleTags.some((c) => key(c) === key(t))).slice(0, 2);
  const sharedMaterials = words(proposed.materials).filter((m) => words(current.materials).includes(m)).slice(0, 2);
  const sameColour = key(current.colour) && key(current.colour) === key(proposed.colour);
  const parts: string[] = [];
  if (sharedTags.length) parts.push(`the same ${sharedTags.map(key).join(" and ")} feel`);
  if (sharedMaterials.length) parts.push(`${sharedMaterials.join(" and ")} like the current piece`);
  if (sameColour) parts.push(`the same ${key(proposed.colour)} colour`);
  if (!parts.length) return "A close match in style to the current piece, for less.";
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
  return `Keeps ${list}, for less.`;
}

/** Cleans a reason written by AI. Returns null when it is empty, too long to be one line, or carries any figure. */
export function cleanSwapReason(text: string | null | undefined): string | null {
  const reason = (text ?? "")
    .replace(/\s*[–—]\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
  if (!reason || reason.length > 180 || /[\d$%]/.test(reason)) return null;
  return reason;
}
