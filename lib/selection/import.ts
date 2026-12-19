import { z } from "zod";
import { parseMoney } from "@/lib/pricing/money";
import { normaliseCode } from "./codes";
import { MAX_QUANTITY } from "./locations";
import { isItemCategory, isScheduleType, itemCategories, categoryLabels, scheduleTypeLabels, scheduleTypes, type ItemCategory, type ScheduleType } from "./schedule-types";

// Reading a schedule from a spreadsheet: guessing which column is which, checking each row and saying what is wrong
// with it, and matching rows to products already in the catalogue. Pure functions, so every step can be tested.

export const importFields = ["room", "item", "quantity", "code", "scheduleType", "category", "sku", "product", "supplier", "clientPrice", "revision", "notes"] as const;
export type ImportField = (typeof importFields)[number];
export const importFieldLabels: Record<ImportField, string> = {
  room: "Room",
  item: "Item",
  quantity: "Quantity",
  code: "Document Code",
  scheduleType: "Schedule",
  category: "Category",
  sku: "Supplier Code",
  product: "Product Name",
  supplier: "Supplier",
  clientPrice: "Client Price Each",
  revision: "Revision",
  notes: "Note",
};
export const requiredImportFields: ImportField[] = ["item"];

export type Mapping = Record<ImportField, number | null>;
export const emptyMapping = (): Mapping => Object.fromEntries(importFields.map((f) => [f, null])) as Mapping;

// What a heading might say for each field, most telling first. Compared in lower case with punctuation removed.
const synonyms: Record<ImportField, string[]> = {
  room: ["room", "location", "area", "space", "zone"],
  item: ["item", "item name", "item description", "description", "what is needed", "element", "name"],
  quantity: ["quantity", "qty", "no", "number", "count", "units"],
  code: ["document code", "item code", "doc code", "code", "ref", "reference", "item no", "item number", "tag"],
  scheduleType: ["schedule", "schedule type", "type"],
  category: ["category", "group", "trade"],
  sku: ["supplier code", "sku", "product code", "part number", "part no", "model", "model number", "catalogue number"],
  product: ["product", "product name", "selection", "specification", "spec", "model name"],
  supplier: ["supplier", "manufacturer", "vendor", "brand", "make"],
  clientPrice: ["client price each", "client price", "sell price", "unit price", "price each", "rrp", "retail", "price"],
  revision: ["revision", "rev", "issue"],
  notes: ["note", "notes", "comment", "comments", "remarks"],
};

const tidy = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Guesses which column holds which field from the headings. An exact match beats a heading that merely contains
 * the word, more telling words beat vaguer ones, and no column is used twice.
 */
export function guessMapping(headers: string[]): Mapping {
  const names = headers.map(tidy);
  const candidates: { field: ImportField; column: number; score: number }[] = [];
  for (const field of importFields) {
    synonyms[field].forEach((word, rank) => {
      names.forEach((name, column) => {
        if (!name) return;
        if (name === word) candidates.push({ field, column, score: 100 - rank });
        else if (` ${name} `.includes(` ${word} `)) candidates.push({ field, column, score: 50 - rank });
      });
    });
  }
  candidates.sort((a, b) => b.score - a.score);
  const mapping = emptyMapping();
  const used = new Set<number>();
  for (const c of candidates) {
    if (mapping[c.field] != null || used.has(c.column)) continue;
    mapping[c.field] = c.column;
    used.add(c.column);
  }
  return mapping;
}

/** The first row that looks like headings: the first with at least two filled cells. Rows above it are skipped. */
export function findHeaderRow(rows: string[][]): number {
  const index = rows.findIndex((row) => row.filter((cell) => cell.trim()).length >= 2);
  return index < 0 ? 0 : index;
}

const byLabel = <T extends string>(labels: Record<T, string>, all: readonly T[], text: string): T | null => {
  const wanted = tidy(text);
  if (!wanted) return null;
  return all.find((key) => key === wanted || tidy(labels[key]) === wanted) ?? null;
};

export function readScheduleType(text: string): ScheduleType | null {
  const wanted = tidy(text);
  if (isScheduleType(wanted)) return wanted;
  if (["ff e", "ffe", "furniture and fittings", "furniture", "fixtures"].includes(wanted)) return "ffe";
  return byLabel(scheduleTypeLabels, scheduleTypes, text);
}

export function readCategory(text: string): ItemCategory | null {
  const wanted = tidy(text);
  if (isItemCategory(wanted)) return wanted;
  if (wanted === "lights" || wanted === "light") return "lighting";
  if (wanted === "rugs") return "rug";
  if (wanted === "fabrics") return "fabric";
  return byLabel(categoryLabels, itemCategories, text);
}

export type ImportRow = {
  // The row's number in the file, counting the heading row, so it can be found again in the spreadsheet.
  line: number;
  room: string;
  item: string;
  quantity: number;
  code: string | null;
  scheduleType: ScheduleType;
  category: ItemCategory | null;
  sku: string;
  product: string;
  supplier: string;
  clientPriceCents: number | null;
  revision: string | null;
  notes: string;
  // Things that stop the row being imported.
  errors: string[];
  // Things that were put right or left out, which the row is imported without.
  warnings: string[];
};

/**
 * Reads the rows under the headings with a mapping. Empty rows are skipped. A row with no item cannot be imported.
 * A quantity or price that cannot be read is replaced with a safe value and flagged, so the row still comes in.
 */
export function readRows(rows: string[][], mapping: Mapping, options: { headerRow: number; defaultRoom: string; defaultType: ScheduleType }): ImportRow[] {
  const cell = (row: string[], field: ImportField) => (mapping[field] == null ? "" : (row[mapping[field]!] ?? "").trim());
  const out: ImportRow[] = [];
  rows.slice(options.headerRow + 1).forEach((row, i) => {
    if (!row.some((c) => c.trim())) return;
    const errors: string[] = [];
    const warnings: string[] = [];
    const item = cell(row, "item").slice(0, 80);
    if (item.length < 2) errors.push("No item name");
    if (cell(row, "item").length > 80) warnings.push("Item name shortened to 80 characters");

    const quantityText = cell(row, "quantity");
    let quantity = 1;
    if (quantityText) {
      const n = Number(quantityText.replace(/,/g, ""));
      if (Number.isInteger(n) && n >= 1 && n <= MAX_QUANTITY) quantity = n;
      else warnings.push(`Quantity "${quantityText}" is not a whole number from 1 to ${MAX_QUANTITY}, so 1 is used`);
    }

    const priceText = cell(row, "clientPrice");
    const clientPriceCents = priceText ? parseMoney(priceText) : null;
    if (priceText && clientPriceCents == null) warnings.push(`Price "${priceText}" could not be read and is left out`);

    const typeText = cell(row, "scheduleType");
    const scheduleType = typeText ? readScheduleType(typeText) : null;
    if (typeText && !scheduleType) warnings.push(`Schedule "${typeText}" is not one of ours, so ${scheduleTypeLabels[options.defaultType]} is used`);

    const categoryText = cell(row, "category");
    const category = categoryText ? readCategory(categoryText) : null;
    if (categoryText && !category) warnings.push(`Category "${categoryText}" is not one of ours and is left out`);

    const room = cell(row, "room").slice(0, 60) || options.defaultRoom;
    if (!room) errors.push("No room");

    out.push({
      line: options.headerRow + 2 + i,
      room,
      item,
      quantity,
      code: normaliseCode(cell(row, "code").slice(0, 20)),
      scheduleType: scheduleType ?? options.defaultType,
      category,
      sku: cell(row, "sku").slice(0, 80),
      product: cell(row, "product").slice(0, 160),
      supplier: cell(row, "supplier").slice(0, 80),
      clientPriceCents,
      revision: cell(row, "revision").slice(0, 10) || null,
      notes: cell(row, "notes").slice(0, 500),
      errors,
      warnings,
    });
  });
  return out;
}

/** Codes that appear on more than one row of the file, or that are already used on the project. */
export function clashingCodes(rows: ImportRow[], existing: Iterable<string | null>): Set<string> {
  const taken = new Set<string>();
  for (const code of existing) {
    const tidyCode = normaliseCode(code);
    if (tidyCode) taken.add(tidyCode);
  }
  const clash = new Set<string>();
  for (const row of rows) {
    if (!row.code || row.errors.length) continue;
    if (taken.has(row.code)) clash.add(row.code);
    taken.add(row.code);
  }
  return clash;
}

const sameName = (a: string, b: string) => tidy(a) === tidy(b);

/** The rooms named in the file, each marked as already on the project or new, with how many rows it has. */
export function roomsInFile(rows: ImportRow[], existingRooms: { id: string; name: string }[]): { name: string; existingId: string | null; rows: number }[] {
  const found: { name: string; existingId: string | null; rows: number }[] = [];
  for (const row of rows) {
    if (row.errors.length || !row.room) continue;
    const entry = found.find((r) => sameName(r.name, row.room));
    if (entry) entry.rows += 1;
    else found.push({ name: row.room, existingId: existingRooms.find((r) => sameName(r.name, row.room))?.id ?? null, rows: 1 });
  }
  return found;
}

export type CatalogueEntry = { variantId: string; sku: string | null; name: string; supplier: string };
export type ProductMatch = { variantId: string; by: "sku" | "name" };

/**
 * Finds the catalogue product a row means. A supplier code that matches exactly wins. Failing that, a product name
 * that matches exactly, narrowed by supplier when the row names one. A name shared by several products is not matched.
 */
export function matchProduct(row: Pick<ImportRow, "sku" | "product" | "supplier">, catalogue: CatalogueEntry[]): ProductMatch | null {
  const sku = row.sku.trim().toLowerCase();
  if (sku) {
    const hits = catalogue.filter((c) => (c.sku ?? "").trim().toLowerCase() === sku);
    if (hits.length === 1) return { variantId: hits[0].variantId, by: "sku" };
    const narrowed = row.supplier ? hits.filter((c) => sameName(c.supplier, row.supplier)) : [];
    if (narrowed.length === 1) return { variantId: narrowed[0].variantId, by: "sku" };
  }
  if (row.product.trim()) {
    const hits = catalogue.filter((c) => sameName(c.name, row.product));
    const narrowed = row.supplier && hits.length > 1 ? hits.filter((c) => sameName(c.supplier, row.supplier)) : hits;
    if (narrowed.length === 1) return { variantId: narrowed[0].variantId, by: "name" };
  }
  return null;
}

export const MAX_IMPORT_ROWS = 1000;

/** A short count of what an import will do, for the preview. */
export function importSummary(rows: ImportRow[]) {
  const ready = rows.filter((r) => r.errors.length === 0);
  return { rows: rows.length, ready: ready.length, skipped: rows.length - ready.length, flagged: ready.filter((r) => r.warnings.length > 0).length };
}

const column = z.number().int().min(0).max(59).nullable();

// What the import screen sends to be saved: the file's rows as text and the choices made on the way.
export const importRequestSchema = z.object({
  rows: z.array(z.array(z.string().max(500)).max(60)).min(2).max(MAX_IMPORT_ROWS + 20),
  headerRow: z.number().int().min(0).max(19),
  mapping: z.object(Object.fromEntries(importFields.map((f) => [f, column])) as Record<ImportField, typeof column>),
  defaultRoom: z.string().trim().max(60),
  defaultType: z.enum(scheduleTypes),
  createRooms: z.array(z.string().trim().min(1).max(60)).max(200),
  matchProducts: z.boolean(),
  selectMatched: z.boolean(),
});
export type ImportRequest = z.infer<typeof importRequestSchema>;
