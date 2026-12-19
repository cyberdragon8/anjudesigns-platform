// A field that shows its unit inside the box, such as $ before an amount or % after a number, never says the unit
// again in its visible label. The label in the code may still carry the unit in brackets, such as
// "Width (mm)": the brackets are then read to screen readers only, since the unit inside the box is hidden from them.

type Unit = { before?: string; after?: string };

// The words that mean the same unit as each mark shown in a field.
const unitWords: Record<string, RegExp> = {
  "$": /^(\$|aud|dollars?)$/i,
  "%": /^(%|percent|per ?cent)$/i,
  days: /^days?$/i,
  weeks: /^weeks?$/i,
  months: /^months?$/i,
  mm: /^(mm|millimet(re|er)s?)$/i,
  cm: /^(cm|centimet(re|er)s?)$/i,
  m: /^(m|met(re|er)s?)$/i,
  hours: /^(hours?|hrs?)$/i,
};

function sameUnit(word: string, mark: string | undefined) {
  if (!mark) return false;
  const rule = unitWords[mark.trim().toLowerCase()];
  return rule ? rule.test(word.trim()) : word.trim().toLowerCase() === mark.trim().toLowerCase();
}

/**
 * Splits a label into the words shown and a part read to screen readers only. "Trade Discount (%)" with a %
 * after the field shows "Trade Discount" and reads "Trade Discount (%)". A label with no repeated unit is unchanged.
 */
export function splitLabelUnit(label: string, unit: Unit): { visible: string; hidden: string } {
  const match = label.match(/^(.*\S)\s*(\(([^()]+)\))$/);
  if (!match || !(sameUnit(match[3], unit.after) || sameUnit(match[3], unit.before))) return { visible: label, hidden: "" };
  return { visible: match[1], hidden: ` ${match[2]}` };
}

/** Whether a visible label still names the unit its field shows. Used by the unit test that checks every form. */
export function repeatsUnit(visibleLabel: string, unit: Unit) {
  const words = visibleLabel.split(/[\s(),]+/).filter(Boolean);
  return words.some((word) => sameUnit(word, unit.after) || sameUnit(word, unit.before)) || (unit.after === "%" && visibleLabel.includes("%")) || (unit.before === "$" && visibleLabel.includes("$"));
}

/** Labels compared the way a person reads them: case, spacing and a trailing unit in brackets ignored. */
export function sameLabel(a: string, b: string) {
  const plain = (s: string) => s.replace(/\s*\([^()]*\)$/, "").trim().replace(/\s+/g, " ").toLowerCase();
  return plain(a) === plain(b);
}
