import { parseMoney } from "@/lib/pricing/money";
import type { ScrapedProduct } from "@/lib/scraping/types";

// Reads a product price list saved as CSV. Pure functions.

export const csvColumns = ["name", "sku", "variant", "brand", "category", "retail_price", "trade_price", "description", "url", "image_url", "width_mm", "depth_mm", "height_mm", "materials", "colour"] as const;
export const MAX_CSV_ROWS = 5000;

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^﻿/, "");
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && source[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((value) => value.trim() !== ""));
}

export type CsvResult = { products: ScrapedProduct[]; rowCount: number; errors: { line: number; message: string }[] };

const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 200);
const optional = (value: string | undefined, max: number) => (value?.trim() ? value.trim().slice(0, max) : null);

export function productsFromCsv(text: string): CsvResult {
  const rows = parseCsv(text);
  const errors: CsvResult["errors"] = [];
  if (rows.length < 2) return { products: [], rowCount: 0, errors: [{ line: 1, message: "The file needs a heading row and at least one product row." }] };

  const headings = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  if (!headings.includes("name")) return { products: [], rowCount: 0, errors: [{ line: 1, message: 'The heading row must include a "name" column.' }] };
  const unknown = headings.filter((h) => h && !(csvColumns as readonly string[]).includes(h));
  if (unknown.length) errors.push({ line: 1, message: `These columns are not recognised and were ignored: ${unknown.join(", ")}.` });
  if (rows.length - 1 > MAX_CSV_ROWS) return { products: [], rowCount: rows.length - 1, errors: [{ line: 1, message: `The file has more than ${MAX_CSV_ROWS.toLocaleString("en-AU")} rows. Split it into smaller files.` }] };

  const byProduct = new Map<string, ScrapedProduct>();
  rows.slice(1).forEach((cells, index) => {
    const line = index + 2;
    const get = (column: (typeof csvColumns)[number]) => cells[headings.indexOf(column)]?.trim() ?? "";
    const name = get("name");
    if (!name) return void errors.push({ line, message: "Missing product name. Row skipped." });

    const money = (column: "retail_price" | "trade_price") => {
      const raw = get(column);
      if (!raw) return null;
      const cents = parseMoney(raw);
      if (cents === null) errors.push({ line, message: `"${raw}" is not a valid ${column === "retail_price" ? "retail" : "trade"} price. Price left empty.` });
      return cents;
    };
    const mm = (column: "width_mm" | "depth_mm" | "height_mm") => {
      const raw = get(column);
      if (!raw) return null;
      const value = Number(raw);
      if (!Number.isInteger(value) || value < 1 || value > 20000) {
        errors.push({ line, message: `"${raw}" is not a valid size in millimetres for ${column}. Size left empty.` });
        return null;
      }
      return value;
    };
    const link = (column: "url" | "image_url") => {
      const raw = get(column);
      if (!raw) return null;
      try {
        const url = new URL(raw);
        if (url.protocol === "http:" || url.protocol === "https:") return url.toString().slice(0, 1000);
      } catch {
        // falls through to the error below
      }
      errors.push({ line, message: `"${raw.slice(0, 60)}" is not a valid web link. Link left empty.` });
      return null;
    };

    const sku = optional(get("sku"), 80);
    const variantName = optional(get("variant"), 160) ?? "Standard";
    const retailCents = money("retail_price");
    const tradeCents = money("trade_price");
    // Rows with the same name are options of one product.
    const key = slug(name);
    const product: ScrapedProduct = byProduct.get(key) ?? {
      externalId: key,
      name: name.slice(0, 200),
      brand: optional(get("brand"), 120),
      category: optional(get("category"), 120),
      description: optional(get("description"), 4000),
      url: link("url"),
      imageUrl: link("image_url"),
      variants: [],
      extras: { widthMm: mm("width_mm"), depthMm: mm("depth_mm"), heightMm: mm("height_mm"), materials: optional(get("materials"), 300), colour: optional(get("colour"), 120) },
    };
    const variantId = sku ?? slug(variantName);
    if (product.variants.some((v) => v.externalId === variantId)) return void errors.push({ line, message: `Duplicate of an earlier row for "${name}". Row skipped.` });
    product.variants.push({ externalId: variantId, sku, name: variantName, retailCents, tradeCents, available: true });
    byProduct.set(key, product);
  });

  return { products: [...byProduct.values()], rowCount: rows.length - 1, errors };
}

export const csvTemplate = `${csvColumns.join(",")}\nLinen Sofa,LS-3-OAT,3 Seater / Oatmeal,Maker & Co,Sofas,3499.00,2099.40,"Deep seat, feather wrapped cushions",https://example.com/linen-sofa,,2200,950,800,"Linen, oak",Oatmeal\n`;
