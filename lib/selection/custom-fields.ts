import { z } from "zod";
import { isItemCategory, type ItemCategory } from "./schedule-types";

// Extra fields on schedule items: specification fields that come with a category (lighting, fabric, rugs) and
// fields a studio adds for itself. Pure functions, shared by the forms, the server, the PDF and the exports.

export const fieldKinds = ["text", "number", "choice", "yes_no", "link"] as const;
export type FieldKind = (typeof fieldKinds)[number];
export const fieldKindLabels: Record<FieldKind, string> = { text: "Text", number: "Number", choice: "Choice", yes_no: "Yes or No", link: "Link" };

// Who a field is shown to besides the studio, which always sees everything.
export const audiences = ["client", "supplier", "trade"] as const;
export type Audience = (typeof audiences)[number];
export const audienceLabels: Record<Audience, string> = { client: "Client", supplier: "Supplier", trade: "Trade" };

export type FieldDef = {
  key: string;
  label: string;
  kind: FieldKind;
  choices: string[];
  audiences: Audience[];
  // Only for items of this category. Null means every item.
  category: string | null;
  // Comes with the product rather than being added by the studio.
  builtIn: boolean;
  unit?: string;
};

export type FieldValue = string | number | boolean;
export type FieldValues = Record<string, FieldValue>;

const spec = (category: ItemCategory, key: string, label: string, kind: FieldKind = "text", extra: Partial<FieldDef> = {}): FieldDef => ({ key: `spec.${category}.${key}`, label, kind, choices: [], audiences: ["client", "supplier", "trade"], category, builtIn: true, ...extra });

/** The specification fields that come with each category. */
export const builtInFields: FieldDef[] = [
  spec("lighting", "lamp_type", "Lamp Type", "choice", { choices: ["LED Integrated", "LED Replaceable", "Halogen", "Fluorescent", "Other"] }),
  spec("lighting", "wattage", "Wattage", "number", { unit: "W" }),
  spec("lighting", "colour_temperature", "Colour Temperature", "choice", { choices: ["2700K", "3000K", "3500K", "4000K", "Tunable"] }),
  spec("lighting", "ip_rating", "IP Rating", "choice", { choices: ["IP20", "IP44", "IP54", "IP65", "IP67"] }),
  spec("lighting", "voltage", "Voltage", "choice", { choices: ["240V", "24V", "12V"] }),
  spec("fabric", "composition", "Composition"),
  spec("fabric", "width", "Width", "number", { unit: "cm" }),
  spec("fabric", "repeat", "Pattern Repeat", "text"),
  spec("fabric", "rub_count", "Rub Count", "number", { unit: "rubs" }),
  spec("rug", "size", "Size"),
  spec("rug", "pile", "Pile"),
  spec("rug", "material", "Material"),
  spec("finish", "finish", "Finish"),
  spec("finish", "colour", "Colour"),
  spec("joinery", "material", "Material"),
  spec("joinery", "hardware", "Hardware"),
];

export type StoredField = { key: string; label: string; kind: string; choices: string[]; audiences: string[]; category: string | null };

export const isFieldKind = (value: unknown): value is FieldKind => typeof value === "string" && (fieldKinds as readonly string[]).includes(value);
export const isAudience = (value: unknown): value is Audience => typeof value === "string" && (audiences as readonly string[]).includes(value);

/** Every field there is: the built in ones, then the studio's own. */
export function allFields(studioFields: StoredField[]): FieldDef[] {
  const own = studioFields.map((f): FieldDef => ({ key: f.key, label: f.label, kind: isFieldKind(f.kind) ? f.kind : "text", choices: f.choices ?? [], audiences: (f.audiences ?? []).filter(isAudience), category: isItemCategory(f.category) ? f.category : null, builtIn: false }));
  return [...builtInFields, ...own];
}

/** The fields that apply to an item of this category. Fields with no category apply to every item. */
export const fieldsForCategory = (fields: FieldDef[], category: string | null | undefined): FieldDef[] => fields.filter((f) => f.category == null || f.category === category);

/** Whether someone may see a field. The studio sees everything. */
export const visibleTo = (field: FieldDef, audience: Audience | "studio"): boolean => audience === "studio" || field.audiences.includes(audience);

/** A key for a studio field made from its label: lower case, letters and numbers, joined by underscores. */
export function fieldKey(label: string, taken: Iterable<string> = []): string {
  const base =
    label
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 40) || "field";
  const used = new Set(taken);
  let key = `custom.${base}`;
  for (let n = 2; used.has(key); n++) key = `custom.${base}_${n}`;
  return key;
}

const linkPattern = /^https?:\/\/[^\s]+$/i;

/**
 * Checks one typed value against its field and returns what to store. An empty value clears the field.
 * Yes or No fields take "yes", "no" or nothing.
 */
export function parseFieldValue(field: FieldDef, raw: unknown): { ok: true; value: FieldValue | null } | { ok: false; error: string } {
  if (raw == null || raw === "") return { ok: true, value: null };
  if (field.kind === "yes_no") {
    if (raw === true || raw === "yes") return { ok: true, value: true };
    if (raw === false || raw === "no") return { ok: true, value: false };
    return { ok: false, error: `Choose Yes or No for ${field.label}` };
  }
  const text = String(raw).trim();
  if (!text) return { ok: true, value: null };
  if (text.length > 200) return { ok: false, error: `Keep ${field.label} under 200 characters` };
  if (field.kind === "number") {
    const n = Number(text.replace(/,/g, ""));
    return Number.isFinite(n) && /^-?[\d,]+(\.\d+)?$/.test(text) ? { ok: true, value: n } : { ok: false, error: `Enter a number for ${field.label}` };
  }
  if (field.kind === "choice") return field.choices.includes(text) ? { ok: true, value: text } : { ok: false, error: `Choose one of the listed values for ${field.label}` };
  if (field.kind === "link") return linkPattern.test(text) ? { ok: true, value: text } : { ok: false, error: `Enter a full web address for ${field.label}, starting with https://` };
  return { ok: true, value: text };
}

/** Checks every typed value for an item's category. Values for fields that do not apply are dropped. */
export function parseFieldValues(fields: FieldDef[], category: string | null | undefined, raw: Record<string, unknown>): { ok: true; values: FieldValues } | { ok: false; errors: Record<string, string> } {
  const values: FieldValues = {};
  const errors: Record<string, string> = {};
  for (const field of fieldsForCategory(fields, category)) {
    const result = parseFieldValue(field, raw[field.key]);
    if (!result.ok) errors[field.key] = result.error;
    else if (result.value != null) values[field.key] = result.value;
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, values };
}

/** A stored value as words, with its unit. Empty when there is none. */
export function formatFieldValue(field: FieldDef, value: FieldValue | null | undefined): string {
  if (value == null || value === "") return "";
  if (field.kind === "yes_no") return value === true ? "Yes" : "No";
  if (field.kind === "number" && field.unit) return `${value} ${field.unit}`;
  return String(value);
}

/** The value of a field as form text: "yes" or "no" for Yes or No fields. */
export function fieldInputValue(field: FieldDef, value: FieldValue | null | undefined): string {
  if (value == null) return "";
  if (field.kind === "yes_no") return value === true ? "yes" : "no";
  return String(value);
}

/** The filled in fields of an item that an audience may see, as label and value pairs, in field order. */
export function visibleValues(fields: FieldDef[], category: string | null | undefined, values: FieldValues, audience: Audience | "studio"): { key: string; label: string; value: string }[] {
  return fieldsForCategory(fields, category)
    .filter((f) => visibleTo(f, audience))
    .map((f) => ({ key: f.key, label: f.label, value: formatFieldValue(f, values[f.key]) }))
    .filter((v) => v.value !== "");
}

// What the studio types to add or change one of its own fields.
export const customFieldSchema = z
  .object({
    label: z.string().trim().min(2, "Name the field, like Fire Rating").max(40, "Keep the name under 40 characters"),
    kind: z.enum(fieldKinds, "Choose what kind of field this is"),
    // One choice per line.
    choices: z.string().trim().max(600, "Keep the choices under 600 characters"),
    category: z.string().trim(),
    client: z.boolean(),
    supplier: z.boolean(),
    trade: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.kind === "choice" && splitChoices(value.choices).length < 2) ctx.addIssue({ code: "custom", path: ["choices"], message: "List at least two choices, one per line" });
    if (value.category && !isItemCategory(value.category)) ctx.addIssue({ code: "custom", path: ["category"], message: "Choose a category from the list" });
  });
export type CustomFieldInput = z.infer<typeof customFieldSchema>;

export const splitChoices = (text: string): string[] => [...new Set(text.split(/\r?\n|,/).map((c) => c.trim()).filter(Boolean))].slice(0, 30);
