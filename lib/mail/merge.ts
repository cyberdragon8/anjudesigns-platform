// Merge fields such as {client.firstName} in templates. Known fields are filled from the project; anything left
// in braces is shown to the designer before sending, and sending waits until it is filled in or removed.
// Pure functions, unit tested.

export const mergeFields = {
  "client.firstName": "The client's first name",
  "client.name": "The client's full name",
  "recipient.firstName": "The first name of the person it is going to",
  "recipient.name": "The full name of the person it is going to",
  "project.name": "The project name",
  "project.code": "The project code, such as AD-0042",
  "project.address": "The site address",
  "designer.name": "Your name",
  "designer.firstName": "Your first name",
  "designer.email": "Your email address",
  "studio.name": "The studio's name",
  "presentation.title": "The latest presentation's title",
  "presentation.link": "Where the client opens the latest presentation",
  "invoice.number": "The latest invoice's number",
  "invoice.amount": "The amount still to pay on the latest invoice",
  "invoice.dueDate": "When the latest invoice is due",
  "invoice.link": "Where the client pays the latest invoice",
  "order.number": "The latest purchase order number",
  "supplier.name": "The supplier's name",
  "trade.company": "The tradesperson's company",
  "today": "Today's date",
} as const;

export type MergeField = keyof typeof mergeFields;
export type MergeValues = Partial<Record<MergeField, string | null | undefined>>;

const FIELD = /\{\s*([A-Za-z][\w]*(?:\.[A-Za-z][\w]*)?)\s*\}/g;

export function isKnownField(name: string): name is MergeField {
  return Object.prototype.hasOwnProperty.call(mergeFields, name);
}

/** Every {field} in the text, in order, once each. */
export function findFields(text: string): string[] {
  return [...new Set([...text.matchAll(FIELD)].map((m) => m[1]))];
}

export type MergeResult = { text: string; unknown: string[]; missing: string[] };

/**
 * Fills known fields that have a value. A field the platform does not know is left in place and listed as
 * unknown. A known field with no value on this project (no invoice yet, say) is left in place and listed as missing.
 */
export function fillFields(text: string, values: MergeValues): MergeResult {
  const unknown = new Set<string>();
  const missing = new Set<string>();
  const filled = text.replace(FIELD, (whole, name: string) => {
    if (!isKnownField(name)) {
      unknown.add(name);
      return whole;
    }
    const value = values[name];
    if (value == null || value === "") {
      missing.add(name);
      return `{${name}}`;
    }
    return value;
  });
  return { text: filled, unknown: [...unknown], missing: [...missing] };
}

/** Fields still in the text, which stop it being sent. */
export function unfilledFields(...texts: string[]): string[] {
  return [...new Set(texts.flatMap(findFields))];
}

/** Splits text into plain parts and field parts, so the compose screen can highlight what is left to fill. */
export function fieldParts(text: string): { text: string; field: boolean }[] {
  const parts: { text: string; field: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(FIELD)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index), field: false });
    parts.push({ text: m[0], field: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), field: false });
  return parts;
}

export const firstName = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] ?? "";
