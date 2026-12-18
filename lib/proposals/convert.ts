import { createHash } from "node:crypto";
import type { AgreementDocument, Block } from "./types";

// The pure parts of turning a signed lead into a client and a project: the ids the new records get, and what
// goes into the project. Unit tested. The database work is in conversion.ts.

// An id worked out from another id and a label. A conversion always gives its records the same ids, so if it
// runs twice (a retried request, or a second click) the second run finds them already there and adds nothing.
// Shaped like a version 4 UUID so it fits the uuid columns.
export function derivedId(base: string, label: string): string {
  const hex = createHash("sha256").update(`${base}:${label}`).digest("hex");
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function conversionIds(base: string, roomCount: number) {
  return {
    client: derivedId(base, "client"),
    project: derivedId(base, "project"),
    document: derivedId(base, "document"),
    invoice: derivedId(base, "invoice"),
    invoiceLine: derivedId(base, "invoice-line"),
    rooms: Array.from({ length: Math.max(0, roomCount) }, (_, i) => derivedId(base, `room-${i}`)),
  };
}

// A room's type from its name, so the new rooms sort and filter like ones added by hand.
export function roomTypeFor(name: string): string | null {
  const n = name.toLowerCase();
  if (/bed|nursery|kids/.test(n)) return "Bedroom";
  if (/living|lounge|family|rumpus|media|sitting/.test(n)) return "Living";
  if (/dining/.test(n)) return "Dining";
  if (/kitchen|pantry/.test(n)) return "Kitchen";
  if (/bath|ensuite|powder|wc/.test(n)) return "Bathroom";
  if (/laundry|mud/.test(n)) return "Laundry";
  if (/study|office|library/.test(n)) return "Study";
  if (/outdoor|alfresco|balcony|deck|patio|terrace|pool/.test(n)) return "Outdoor";
  if (/entry|hall|foyer|stair/.test(n)) return "Entry";
  return null;
}

// The street part of the address, such as "12 Sample Street", or the client's name when there is no address.
export function projectNameFor(input: { clientName: string; siteAddress: string | null | undefined }): string {
  const street = (input.siteAddress ?? "").split(",")[0].trim();
  const name = street || (input.clientName.trim() ? `${input.clientName.trim()} Project` : "New Project");
  return name.slice(0, 120);
}

const formal = /^(this agreement is made|this proposal outlines)/i;

const asText = (blocks: Block[]) =>
  blocks
    .map((b) => (b.type === "ul" ? b.items.map((i) => `- ${i}`).join("\n") : b.text))
    .join("\n\n")
    .trim();

export type ProjectPlan = {
  name: string;
  siteAddress: string | null;
  budgetCents: number | null;
  gstInclusive: boolean;
  brief: string | null;
  scope: string | null;
  rooms: { name: string; type: string | null }[];
};

// What the new project starts with: the address, budget and rooms from the lead or agreement, the agreement's
// own words about the project as the brief, and its scope of services as the scope.
export function projectFromAgreement(input: { clientName: string; siteAddress: string | null; rooms: string[]; budgetCents: number | null; notes?: string | null; doc?: AgreementDocument | null }): ProjectPlan {
  const doc = input.doc ?? null;
  const projectSection = doc?.sections.find((s) => s.heading === "Project");
  const summary = projectSection ? asText(projectSection.blocks.filter((b) => !(b.type === "p" && formal.test(b.text)))) : "";
  const scopeSection = doc?.sections.find((s) => s.heading === "Scope of Services");
  const scope = scopeSection ? asText(scopeSection.blocks.filter((b) => b.type !== "p" || !/^The Designer will:?$/i.test(b.text))) : "";
  const brief = [summary, doc ? `${doc.typeLabel}, as set out in the signed Interior Design Agreement.` : "", !summary ? (input.notes ?? "").trim() : ""].filter(Boolean).join("\n\n");
  const seen = new Set<string>();
  const rooms = input.rooms
    .map((r) => r.trim().slice(0, 80))
    .filter((r) => r.length >= 2 && !seen.has(r.toLowerCase()) && seen.add(r.toLowerCase()))
    .slice(0, 60)
    .map((name) => ({ name, type: roomTypeFor(name) }));
  return {
    name: projectNameFor({ clientName: input.clientName, siteAddress: input.siteAddress }),
    siteAddress: input.siteAddress?.trim() || null,
    budgetCents: input.budgetCents,
    gstInclusive: true,
    brief: brief.slice(0, 10000) || null,
    scope: scope.slice(0, 10000) || null,
    rooms,
  };
}
