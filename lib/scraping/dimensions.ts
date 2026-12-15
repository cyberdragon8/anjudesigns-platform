// Reads a product's size from the way shops write it, such as "W160 x D90 x H76cm", "1950L x 750D",
// "Width 0.83m Depth 0.80m Height 0.76m" or "DIA70 x H41 cm". Pure, so it is covered by unit tests.
//
// It only trusts measurements that are labelled. A bare "220 x 95 x 80" is left alone, because there is no
// telling which number is which, and a wrong size is worse than none.

export type Sizes = { widthMm: number | null; depthMm: number | null; heightMm: number | null };

type Found = { label: "w" | "d" | "h" | "l" | "dia"; value: number; unit: string | null; at: number; end: number };

const LABEL = "(width|wide|depth|deep|height|high|length|long|diameter|diam|dia|w|d|h|l|ø)";
const NUMBER = "(\\d{1,4}(?:[.,]\\d{1,3})?)";
const UNIT = "(mm|cm|m)?";
// "W160", "Width: 160cm", "DIA70"
const LABEL_FIRST = new RegExp(`(?<![a-z])${LABEL}\\s*[:.=]?\\s*${NUMBER}\\s*${UNIT}(?![a-z0-9])`, "gi");
// "160W", "160cm W", "750D"
const NUMBER_FIRST = new RegExp(`(?<![a-z0-9.,])${NUMBER}\\s*${UNIT}\\s*${LABEL}(?![a-z])`, "gi");

function kind(label: string): Found["label"] {
  const l = label.toLowerCase();
  if (l === "w" || l.startsWith("wid")) return "w";
  if (l === "d" || l.startsWith("dep") || l === "deep") return "d";
  if (l === "h" || l.startsWith("hei") || l === "high") return "h";
  if (l === "l" || l.startsWith("len") || l === "long") return "l";
  return "dia";
}

const toMm = (value: number, unit: string) => Math.round(unit === "m" ? value * 1000 : unit === "cm" ? value * 10 : value);

export function parseDimensions(input: string | null | undefined): Sizes | null {
  const text = (input ?? "").replace(/×/g, "x").replace(/\s+/g, " ");
  if (text.length < 4) return null;

  const found: Found[] = [];
  for (const m of text.matchAll(LABEL_FIRST)) found.push({ label: kind(m[1]), value: Number(m[2].replace(",", ".")), unit: m[3]?.toLowerCase() ?? null, at: m.index, end: m.index + m[0].length });
  for (const m of text.matchAll(NUMBER_FIRST)) {
    // "160cm D" could also be read as a label first match ("D" then the next number). The earlier one wins.
    if (found.some((f) => m.index < f.end && f.at < m.index + m[0].length)) continue;
    found.push({ label: kind(m[3]), value: Number(m[1].replace(",", ".")), unit: m[2]?.toLowerCase() ?? null, at: m.index, end: m.index + m[0].length });
  }
  found.sort((a, b) => a.at - b.at);

  // Carton and shipping sizes are not the product's size.
  const usable = found.filter((f) => !/(shipping|carton|packag\w*|box(ed)?)\s*$/i.test(text.slice(Math.max(0, f.at - 14), f.at)));

  // Measurements written together belong together. Take the first group of two or more that sit close by.
  for (let i = 0; i < usable.length; i++) {
    const group = [usable[i]];
    for (let j = i + 1; j < usable.length && usable[j].at - group[group.length - 1].end <= 24; j++) {
      if (group.some((g) => g.label === usable[j].label)) break;
      group.push(usable[j]);
    }
    if (group.length < 2 && group[0].label !== "dia") continue;
    if (group.length < 2) continue;

    // A unit written once at the end applies to the whole group. With no unit at all, furniture sizes
    // over 400 can only be millimetres, and anything smaller is taken as centimetres.
    const stated = [...group].reverse().find((g) => g.unit)?.unit ?? null;
    const unit = (g: Found) => g.unit ?? stated ?? (Math.max(...group.map((x) => x.value)) > 400 ? "mm" : "cm");
    const mm = (label: Found["label"]) => {
      const g = group.find((x) => x.label === label);
      return g ? toMm(g.value, unit(g)) : null;
    };
    const dia = mm("dia");
    const length = mm("l");
    // "Length" is the long side. With a width given as well, the width is the short side.
    const sizes: Sizes = { widthMm: length ?? mm("w") ?? dia, depthMm: mm("d") ?? (length != null ? mm("w") : null) ?? dia, heightMm: mm("h") };
    const values = [sizes.widthMm, sizes.depthMm, sizes.heightMm].filter((v): v is number => v != null);
    // Anything outside 3 cm to 8 m is not a piece of furniture's size.
    if (values.length >= 2 && values.every((v) => v >= 30 && v <= 8000)) return sizes;
  }
  return null;
}
