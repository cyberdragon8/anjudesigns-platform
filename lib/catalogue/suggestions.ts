// Turns what the catalogue holds into suggestions for its search box. Pure, so it is unit tested.
// Each suggestion's id says what choosing it does: "type:", "supplier:", "brand:", "colour:", "material:" or "product:".

import { formatMoney } from "@/lib/pricing/money";
import { rankSuggestions, splitList, type Suggestion } from "@/lib/search/suggest";
import { PRODUCT_TYPES } from "./product-types";

export type SuggestionData = {
  types: { type: string; n: number }[];
  suppliers: { id: string; name: string; n: number }[];
  brands: { value: string; n: number }[];
  colours: { value: string; n: number }[];
  materials: { value: string; n: number }[];
  products: { id: string; name: string; image: string | null; supplierName: string; price: number | null }[];
};

const products = (n: number) => (n === 1 ? "1 product" : `${n.toLocaleString("en-AU")} products`);

// Colours and materials are free text such as "Oak, steel", so each part is suggested on its own with a total count.
function parts(rows: { value: string; n: number }[], query: string) {
  const totals = new Map<string, { label: string; n: number }>();
  for (const row of rows)
    for (const part of splitList(row.value)) {
      const key = part.toLowerCase();
      const hit = totals.get(key);
      totals.set(key, { label: hit?.label ?? part, n: (hit?.n ?? 0) + Number(row.n) });
    }
  return rankSuggestions([...totals.values()].sort((a, b) => b.n - a.n), query, (p) => p.label, 4, { keepOrder: true });
}

export type ParsedSuggestion = { kind: "type" | "supplier" | "brand" | "colour" | "material" | "product"; value: string };

/** What choosing a suggestion does, read from its id. */
export function readSuggestion(id: string): ParsedSuggestion | null {
  const at = id.indexOf(":");
  const kind = id.slice(0, at);
  const value = id.slice(at + 1);
  if (at < 1 || !value) return null;
  return ["type", "supplier", "brand", "colour", "material", "product"].includes(kind) ? { kind: kind as ParsedSuggestion["kind"], value } : null;
}

export function buildCatalogueSuggestions(data: SuggestionData, query: string): Suggestion[] {
  const counts = new Map(data.types.map((t) => [t.type, Number(t.n)]));
  // Equal matches list the type with the most products first.
  const types = rankSuggestions(
    PRODUCT_TYPES.filter((t) => counts.get(t.key)).sort((a, b) => counts.get(b.key)! - counts.get(a.key)!),
    query,
    (t) => t.name,
    4,
    { keepOrder: true },
  ).map((t): Suggestion => ({ id: `type:${t.key}`, label: t.name, group: "Product Types", meta: products(counts.get(t.key)!) }));
  const suppliers = rankSuggestions(data.suppliers, query, (s) => s.name, 3).map((s): Suggestion => ({ id: `supplier:${s.id}`, label: s.name, group: "Suppliers", meta: products(Number(s.n)) }));
  // A brand that is also a supplier's name is suggested once, as the supplier.
  const supplierNames = new Set(data.suppliers.map((s) => s.name.toLowerCase()));
  const brands = rankSuggestions(
    data.brands.filter((b) => !supplierNames.has(b.value.toLowerCase())),
    query,
    (b) => b.value,
    3,
  ).map((b): Suggestion => ({ id: `brand:${b.value}`, label: b.value, group: "Brands", meta: products(Number(b.n)) }));
  const colours = parts(data.colours, query).map((c): Suggestion => ({ id: `colour:${c.label}`, label: c.label, group: "Colours", meta: products(c.n) }));
  const materials = parts(data.materials, query).map((m): Suggestion => ({ id: `material:${m.label}`, label: m.label, group: "Materials", meta: products(m.n) }));
  const found = data.products.slice(0, 5).map(
    (p): Suggestion => ({ id: `product:${p.id}`, label: p.name, group: "Products", image: p.image, detail: [p.supplierName, p.price != null ? formatMoney(p.price) : null].filter(Boolean).join(", ") }),
  );
  return [...types, ...suppliers, ...brands, ...colours, ...materials, ...found];
}
